"""Provider formatting recovery must preserve the original question and uncertainty."""
import asyncio
import io
from unittest.mock import AsyncMock

from PIL import Image
import pytest
from pydantic import ValidationError

from app.tutoring import notebook, service


PROBLEM = (
    'Bài 3: Một nền nhà hình chữ nhật có chiều dài 8m, chiều rộng bằng (1)/(2) chiều dài.\n'
    'Người ta lát nền nhà đó bằng các viên gạch hình vuông cạnh 4dm.\n'
    'a) Hỏi cần mua bao nhiêu viên gạch để lát kín nền nhà đó?\n'
    'b) Biết rằng 2m² loại gạch đó giá 250 000 đồng, hỏi cần bao nhiêu tiền để lát nền nhà?'
)


def photo():
    buffer = io.BytesIO()
    Image.new('RGB', (1600, 400), 'white').save(buffer, 'PNG')
    return buffer.getvalue()


def repeated_question():
    return {'kind': 'PROBLEM', 'problemText': PROBLEM, 'lines': [],
            'questions': [{'label': 'Bài 3', 'problemText': PROBLEM, 'uncertain': False}]}


@pytest.mark.asyncio
async def test_single_original_question_with_duplicate_metadata_returns_without_another_cloud_call(monkeypatch):
    payload = service.ProviderResult(repeated_question(), 'groq')
    cloud = AsyncMock(return_value=payload)
    monkeypatch.setattr(notebook, '_generate', cloud)
    result = await notebook.inspect_notebook(photo())
    assert result.kind == 'PROBLEM' and result.problemText == PROBLEM
    assert not result.questions and not result.lines and not result.needsCrop
    assert cloud.await_count == 1
    assert len(payload['questions']) == 1  # Never mutate the provider receipt.
    with pytest.raises(ValidationError):
        notebook.NotebookRead.model_validate(payload)  # Public contract stays strict.


@pytest.mark.parametrize('change', ['digit', 'operator', 'missing_part', 'uncertain', 'unknown', 'extra', 'multiple', 'crop', 'work'])
def test_duplicate_recovery_never_discards_disagreement_or_work(change):
    payload = repeated_question()
    question = payload['questions'][0]
    if change == 'digit':
        question['problemText'] = PROBLEM.replace('8m', '9m')
    elif change == 'operator':
        question['problemText'] = PROBLEM.replace('(1)/(2)', '(1)-(2)')
    elif change == 'missing_part':
        question['problemText'] = PROBLEM.split('\nb)')[0]
    elif change == 'uncertain':
        question['uncertain'] = True
    elif change == 'unknown':
        payload['problemText'] = question['problemText'] = PROBLEM.replace('8m', '[?]m')
    elif change == 'extra':
        question['answer'] = '200'
    elif change == 'multiple':
        payload['questions'].append({'label': 'Bài 4', 'problemText': 'Tính 1+1=?'})
    elif change == 'crop':
        payload['needsCrop'] = True
    else:
        payload['lines'] = [{'text': '8 : 2 = 4', 'role': 'EQUATION'}]
    with pytest.raises(ValidationError):
        notebook._provider_reading(payload)


@pytest.mark.asyncio
@pytest.mark.parametrize('first', [{'kind': 'UNREADABLE'}, {'kind': 'INVALID'}])
async def test_independent_reader_can_recover_one_complete_problem(monkeypatch, first):
    monkeypatch.setattr(service.settings, 'gemini_enabled', True)
    monkeypatch.setattr(service.settings, 'gemini_api_keys', 'test-key')
    cloud = AsyncMock(side_effect=[service.ProviderResult(first, 'groq'),
                                  service.ProviderResult(repeated_question(), 'gemini')])
    monkeypatch.setattr(notebook, '_generate', cloud)
    result = await notebook.inspect_notebook(photo())
    assert result.kind == 'PROBLEM' and result.problemText == PROBLEM
    assert cloud.await_count == 2
    assert cloud.await_args_list[1].kwargs['only_provider'] == 'gemini'


@pytest.mark.asyncio
async def test_malformed_service_response_is_not_reported_as_an_unclear_photo(monkeypatch):
    monkeypatch.setattr(notebook, '_generate', AsyncMock(return_value={'kind': 'INVALID'}))
    with pytest.raises(service.TutorUnavailable) as caught:
        await notebook.inspect_notebook(photo())
    assert caught.value.reason == 'validation'


@pytest.mark.asyncio
async def test_actual_unreadable_response_still_requests_a_clear_photo(monkeypatch):
    monkeypatch.setattr(notebook, '_generate', AsyncMock(return_value={'kind': 'UNREADABLE', 'needsCrop': True}))
    result = await notebook.inspect_notebook(photo())
    assert result.kind == 'UNREADABLE' and result.needsCrop


@pytest.mark.asyncio
@pytest.mark.parametrize('text', [
    '2 + 2 =',
    'Hai nhân ba bằng mấy?',
    'Bài 2\n15,5 : [?] =',
    'Đáp số: 35 kg',
    'VƯỜN HOA',
])
async def test_visible_text_survives_unclassified_inspection(monkeypatch, text):
    provider = AsyncMock(return_value=service.ProviderResult({
        'kind': 'UNREADABLE', 'transcribedText': text,
    }, 'groq'))
    monkeypatch.setattr(notebook, '_generate', provider)
    result = await notebook.inspect_notebook(photo())
    assert result.kind == 'UNREADABLE'
    assert result.needsProblem
    assert result.transcribedText == text
    assert not result.problemText and not result.lines
    provider.assert_awaited_once()


@pytest.mark.asyncio
@pytest.mark.parametrize('metadata', [
    {'transcribedText': '2 nhân [?] bằng mấy?', 'needsProblem': 'true'},
    {'lines': [{'text': '2 nhân [?] bằng mấy?'}]},
])
async def test_unclassified_text_is_returned_without_waiting_for_another_provider(monkeypatch, metadata):
    monkeypatch.setattr(service.settings, 'gemini_enabled', True)
    monkeypatch.setattr(service.settings, 'gemini_api_keys', 'test-key')
    cloud = AsyncMock(return_value=service.ProviderResult({
        'kind': 'UNREADABLE', 'needsCrop': True, **metadata,
    }, 'groq'))
    monkeypatch.setattr(notebook, '_generate', cloud)
    result = await notebook.inspect_notebook(photo())
    assert result.transcribedText == '2 nhân [?] bằng mấy?'
    assert result.needsProblem and result.needsCrop
    assert not result.problemText and not result.lines
    cloud.assert_awaited_once()


@pytest.mark.asyncio
@pytest.mark.parametrize('reason', ['timeout', 'unavailable'])
async def test_failed_structured_reader_can_return_visible_text_before_lesson_creation(monkeypatch, reason):
    provider = AsyncMock(side_effect=[
        service.TutorUnavailable(reason),
        {'text': 'Hai nhân ba bằng [?]'},
    ])
    monkeypatch.setattr(notebook, '_generate', provider)
    result = await notebook.inspect_notebook(photo())
    assert result.kind == 'UNREADABLE'
    assert result.transcribedText == 'Hai nhân ba bằng [?]'
    first, second = provider.await_args_list
    assert first.args[2] == second.args[2]
    assert second.kwargs['timeout_seconds'] <= 8
    assert 'Never solve' in second.args[0]


@pytest.mark.asyncio
@pytest.mark.parametrize('remote_text', ['', 'Hai nhân ba bằng mấy?'])
async def test_local_transcription_runs_during_text_only_retry(monkeypatch, remote_text):
    local_started = asyncio.Event()
    local_draft = notebook.NotebookRead(kind='UNREADABLE', needsProblem=True, transcribedText='Hai nhân [?]')

    async def local(*_):
        local_started.set()
        return local_draft

    async def generate(system, *_args, **_kwargs):
        if system == notebook.READ_NOTEBOOK:
            raise service.TutorUnavailable('timeout')
        await asyncio.wait_for(local_started.wait(), timeout=1)
        return {'text': remote_text}

    monkeypatch.setattr(notebook, '_generate', generate)
    monkeypatch.setattr(notebook, '_read_local_visible_text', local)
    result = await notebook.inspect_notebook(photo())
    assert result.transcribedText == (remote_text or local_draft.transcribedText)
    assert result.needsProblem
    assert not result.problemText


@pytest.mark.asyncio
async def test_unknown_marks_from_text_only_reader_do_not_count_as_a_success(monkeypatch):
    provider = AsyncMock(side_effect=[service.TutorUnavailable('timeout'), {'text': '[?] = [?]'}, repeated_question()])
    monkeypatch.setattr(notebook, '_generate', provider)
    monkeypatch.setattr(notebook.asyncio, 'sleep', AsyncMock())
    result = await notebook.inspect_notebook(photo())
    assert result.kind == 'PROBLEM' and result.problemText == PROBLEM
    assert not result.transcribedText


def test_local_read_keeps_only_matching_characters_and_rejects_stock_credits():
    def observed(text, low=()):
        return text, {'charVisualEvidence': [
            {'char': char, 'prob': .95 if index not in low else .4, 'margin': .8}
            for index, char in enumerate(text)
        ]}

    assert notebook._agreed_local_text(observed('2 nhân 3'), observed('2 nhân 8')) == '2 nhân [?]'
    assert notebook._agreed_local_text(observed('12,5', low=(3,)), observed('12,5')) == '12,[?]'
    assert notebook._agreed_local_text(observed('Stockimage.com 12345678'), observed('Stockimage.com 12345678')) is None


@pytest.mark.asyncio
async def test_quota_failure_can_return_local_text_without_retrying_a_cloud_provider(monkeypatch):
    provider = AsyncMock(side_effect=service.TutorUnavailable('rate_limit', retry_after=90))
    monkeypatch.setattr(notebook, '_generate', provider)
    local = AsyncMock(return_value=notebook.NotebookRead(
        kind='UNREADABLE', needsProblem=True, transcribedText='2 + [?] =',
    ))
    monkeypatch.setattr(notebook, '_read_local_visible_text', local)
    result = await notebook.inspect_notebook(photo())
    assert result.transcribedText == '2 + [?] ='
    assert not result.problemText and not result.lines
    provider.assert_awaited_once()
    local.assert_awaited_once()


@pytest.mark.asyncio
async def test_multiple_photo_without_reliable_task_boundaries_can_show_text_as_a_draft(monkeypatch):
    monkeypatch.setattr(service.settings, 'gemini_enabled', False)
    provider = AsyncMock(side_effect=[
        service.ProviderResult({'kind': 'MULTIPLE'}, 'groq'),
        {'text': 'Câu 1. 2 + 2 =\nCâu 2. 3 × 4 ='},
    ])
    monkeypatch.setattr(notebook, '_generate', provider)
    result = await notebook.inspect_notebook(photo())
    assert result.kind == 'UNREADABLE' and result.needsCrop
    assert result.transcribedText == 'Câu 1. 2 + 2 =\nCâu 2. 3 × 4 ='
    assert not result.questions and not result.problemText


def test_internal_api_does_not_turn_a_service_format_failure_into_crop_advice(monkeypatch, caplog):
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from app.api.tutor import router
    from app.config import settings

    monkeypatch.setattr(notebook, '_generate', AsyncMock(return_value={
        'kind': 'INVALID', 'problemText': 'PRIVATE_SOURCE_TEXT'}))
    app = FastAPI()
    app.include_router(router)
    with caplog.at_level('INFO'), TestClient(app) as client:
        response = client.post('/inspect', content=photo(), headers={
            'content-type': 'image/png', 'X-Internal-API-Key': settings.internal_api_key})
    assert response.status_code == 503
    assert response.json() == {'detail': 'Chưa đọc được bài. Em hãy giữ ảnh và thử lại nhé.'}
    assert 'literal_error' in caplog.text
    assert 'PRIVATE_SOURCE_TEXT' not in caplog.text


@pytest.mark.asyncio
@pytest.mark.parametrize('primary_failure', ['slow', 'quota'])
async def test_compact_crop_recovers_via_fallback_on_first_request(monkeypatch, primary_failure):
    monkeypatch.setattr(service.settings, 'groq_enabled', True)
    monkeypatch.setattr(service.settings, 'groq_api_keys', 'groq-test')
    monkeypatch.setattr(service.settings, 'gemini_enabled', True)
    monkeypatch.setattr(service.settings, 'gemini_api_keys', 'gemini-test')
    monkeypatch.setattr(service, '_cloud_slots', asyncio.Semaphore(1))
    monkeypatch.setattr(notebook, '_COMPACT_PRIMARY_SECONDS', 0.02)
    delivered_calls = []

    async def primary(system, instructions, image, *, max_output_tokens, timeout_seconds):
        delivered_calls.append(('groq', timeout_seconds))
        if primary_failure == 'quota':
            raise service.TutorUnavailable('rate_limit', retry_after=30)
        await asyncio.Future()

    async def fallback(system, instructions, image, *, max_output_tokens, timeout_seconds):
        delivered_calls.append(('gemini', timeout_seconds))
        return repeated_question()

    monkeypatch.setattr(service, '_call_groq', primary)
    monkeypatch.setattr(service, '_call_gemini', fallback)
    result = await notebook.inspect_notebook(photo())

    assert result.kind == 'PROBLEM' and result.problemText == PROBLEM
    assert delivered_calls == [('groq', 0.02), ('gemini', notebook._COMPACT_PROVIDER_SECONDS)]
    assert not service._cloud_slots.locked()


@pytest.mark.asyncio
async def test_short_crop_budgets_transcription_without_using_the_dense_page_output_limit(monkeypatch):
    provider = AsyncMock(return_value={'kind': 'PROBLEM', 'problemText': '2 + 2 ='})
    monkeypatch.setattr(notebook, '_generate', provider)
    buffer = io.BytesIO()
    Image.new('RGB', (620, 260), 'white').save(buffer, 'PNG')
    result = await notebook.inspect_notebook(buffer.getvalue())
    assert result.problemText == '2 + 2 ='
    assert provider.await_args.kwargs['max_output_tokens'] == 2600


def test_total_ocr_deadline_returns_classified_timeout(monkeypatch):
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from app.api.tutor import router

    async def stalled_reader(*args, **kwargs):
        await asyncio.Future()

    monkeypatch.setattr(notebook, '_INSPECT_TIMEOUT_SECONDS', 0.05)
    monkeypatch.setattr(notebook, '_generate', stalled_reader)
    app = FastAPI()
    app.include_router(router)
    with TestClient(app) as client:
        response = client.post('/inspect', content=photo(), headers={
            'content-type': 'image/png', 'X-Internal-API-Key': service.settings.internal_api_key})

    assert response.status_code == 503
    assert response.headers['X-Tutor-Failure'] == 'timeout'
    assert response.json() == {'detail': 'Chưa đọc được bài. Em hãy giữ ảnh và thử lại nhé.'}


@pytest.mark.asyncio
@pytest.mark.parametrize('reason', ['rate_limit', 'timeout', 'unavailable'])
async def test_temporary_error_retries_same_image_before_whole_request_deadline(monkeypatch, reason):
    cloud = AsyncMock(side_effect=[service.TutorUnavailable(reason, retry_after=3), repeated_question()])
    pause = AsyncMock()
    monkeypatch.setattr(notebook, '_generate', cloud)
    monkeypatch.setattr(notebook.asyncio, 'sleep', pause)
    result = await notebook.inspect_notebook(photo())
    assert result.problemText == PROBLEM
    assert cloud.await_count == 2
    assert cloud.await_args_list[0] == cloud.await_args_list[1]
    pause.assert_awaited_once_with(3)


@pytest.mark.asyncio
async def test_long_provider_quota_delay_cannot_end_request_early_or_start_another_upload(monkeypatch):
    cloud = AsyncMock(side_effect=service.TutorUnavailable('rate_limit', retry_after=90))
    monkeypatch.setattr(notebook, '_generate', cloud)
    monkeypatch.setattr(notebook, '_INSPECT_TIMEOUT_SECONDS', 0.15)

    task = asyncio.create_task(notebook.inspect_notebook(photo()))
    await asyncio.sleep(0.04)
    assert not task.done()
    with pytest.raises(service.TutorUnavailable) as failure:
        await task
    assert failure.value.reason == 'timeout'
    cloud.assert_awaited_once()
