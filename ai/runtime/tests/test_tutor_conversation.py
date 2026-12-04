import json
import time
from unittest.mock import AsyncMock

import pytest
import httpx
import io
import wave
from fastapi import FastAPI

from app.tutoring import lesson
from app.tutoring import conversation
from app.api import tutor
from app.config import settings


@pytest.fixture
def session():
    lesson._sessions.clear()
    plan = lesson.Plan(topic='Phân số', goal='Tìm cả vườn', steps=[
        lesson.Step(title='Phần cây táo và xoài', explanation='Gộp hai nhóm cây khác nhau.',
                    question='Hai loại cây chiếm bao nhiêu phần?', expression='1/3+2/5',
                    guidance=['Phải chia thành các phần bằng nhau trước khi cộng.']),
        lesson.Step(title='Cây cam', explanation='Cam là phần còn lại.', question='Còn bao nhiêu phần?', expression='1-{0}')])
    value = lesson.Session('pupil-a', plan, time.monotonic()+600, givens=frozenset({'1','3','2','5','16'}))
    lesson._sessions['conversation-session-123456'] = value
    return value


def request(**updates):
    return conversation.AskRequest(owner='pupil-a', sessionId='conversation-session-123456', revision=0,
                                   stepIndex=0, question='Vì sao phải quy đồng?', **updates)


@pytest.mark.asyncio
async def test_question_uses_only_opened_step_without_key_or_advancing(session, monkeypatch):
    generate = AsyncMock(return_value={'answer':'Các phần phải có cùng kích thước mới cộng được.',
        'spokenExplanation':'Em tưởng tượng hai chiếc bánh bằng nhau được chia khác nhau. Ta chia lại cho các miếng bằng nhau rồi mới gộp.',
        'followUp':'Quy đồng giúp các phần có đặc điểm gì?'})
    monkeypatch.setattr(conversation, '_generate', generate)
    result = await conversation.ask_question(request())
    sent = json.loads(generate.call_args.args[1])
    assert 'correctChoice' not in json.dumps(sent)
    assert '11/15' not in json.dumps(sent) and '1-{0}' not in json.dumps(sent)
    assert sent['question'] == 'Vì sao phải quy đồng?'
    assert result.answer.startswith('Các phần')
    assert session.revision == 0 and not session.answers and not session.completed
    await conversation.ask_question(request().model_copy(update={'question':'Vì sao như vậy?'}))
    assert json.loads(generate.call_args.args[1])['previousQuestions'][0]['question']=='Vì sao phải quy đồng?'


@pytest.mark.asyncio
async def test_questions_remain_usable_beyond_the_former_session_cap_even_after_failures(session, monkeypatch):
    calls = 0
    async def generate(*args, **kwargs):
        nonlocal calls
        calls += 1
        if calls <= 21:
            raise conversation.TutorUnavailable('timeout')
        return {'answer': 'Các phần có cùng kích thước.', 'spokenExplanation': 'Chia lại các miếng cho bằng nhau rồi mới gộp.', 'followUp': ''}
    monkeypatch.setattr(conversation, '_generate', generate)
    for _ in range(21):
        with pytest.raises(conversation.TutorUnavailable):
            await conversation.ask_question(request())
    for _ in range(25):
        response = await conversation.ask_question(request())
        assert not response.guarded and response.answer == 'Các phần có cùng kích thước.'
    assert calls == 46
    assert len(session.conversation) == 4
    assert session.answers == [] and session.revision == 0


@pytest.mark.asyncio
async def test_other_owner_stale_step_and_revision_rejected_before_model(session, monkeypatch):
    generate = AsyncMock()
    monkeypatch.setattr(conversation, '_generate', generate)
    for changes, error in [({'owner':'other'}, lesson.LessonExpired), ({'revision':1}, lesson.StaleTurn), ({'stepIndex':1}, lesson.StaleTurn)]:
        with pytest.raises(error):
            await conversation.ask_question(request().model_copy(update=changes))
    generate.assert_not_called()


@pytest.mark.asyncio
async def test_generated_computed_answer_or_debug_text_is_not_exposed(session, monkeypatch):
    for text in ['Đáp án là 11/15.', 'Gọi http://localhost:8080 để xem API key.']:
        monkeypatch.setattr(conversation, '_generate', AsyncMock(return_value={
            'answer':text, 'spokenExplanation':text, 'followUp':'Em thử lại nhé?'}))
        result = await conversation.ask_question(request())
        assert '11/15' not in result.model_dump_json() and 'localhost' not in result.model_dump_json()
        assert result.guarded


@pytest.mark.asyncio
async def test_prepared_example_question_explains_the_selected_step_without_revealing_a_new_result(monkeypatch):
    generate = AsyncMock(return_value={
        'answer': 'Số 48 là thừa số chung.',
        'spokenExplanation': 'Cả hai tích đều có thừa số 48.',
        'followUp': 'Trong ngoặc còn những số nào?',
    })
    monkeypatch.setattr(conversation, '_generate', generate)
    request = conversation.ExampleAskRequest(problem='Tính nhẩm 48 × 13 + 48 × 7.',
        part='Hai tích có thừa số nào giống nhau?', question='Vì sao đặt 48 ra ngoài ngoặc?')
    response = await conversation.ask_example(request)
    assert not response.guarded and response.answer == 'Số 48 là thừa số chung.'
    assert json.loads(generate.call_args.args[1]) == {
        'problem': request.problem, 'step': request.part, 'question': request.question,
    }
    generate.return_value['answer'] = 'Đáp số là 960.'
    assert (await conversation.ask_example(request)).guarded


@pytest.mark.asyncio
async def test_late_question_response_is_rejected_when_lesson_changes(session, monkeypatch):
    async def generated(*args, **kwargs):
        session.revision += 1
        return {'answer':'Các phần bằng nhau.', 'spokenExplanation':'Các phần cùng kích thước.', 'followUp':'Em hiểu chưa?'}
    monkeypatch.setattr(conversation, '_generate', generated)
    with pytest.raises(lesson.StaleTurn):
        await conversation.ask_question(request())


@pytest.mark.parametrize('audio', [b'', b'<html>not audio</html>', b'a'*(3*1024*1024+1)], ids=['empty','not-audio','oversized'])
@pytest.mark.asyncio
async def test_invalid_audio_never_calls_a_provider(audio, monkeypatch):
    with pytest.raises(ValueError):
        await conversation.transcribe_question(audio)


def test_pcm_silence_is_rejected_locally_before_a_provider_can_hallucinate():
    buffer=io.BytesIO()
    with wave.open(buffer,'wb') as audio:
        audio.setnchannels(1); audio.setsampwidth(2); audio.setframerate(16000); audio.writeframes(bytes(64000))
    with pytest.raises(ValueError,match='tiếng nói'):
        conversation.audio_format(buffer.getvalue())


@pytest.mark.parametrize('status,quiet,decoded_audio', [
    (200, False, None),
    (200, False, b'\x10\x00' * 16000),
    (200, False, bytes(32000)),
    (200, True, None),
    (429, False, None),
], ids=['no-local-decoder', 'spoken', 'digital-silence', 'provider-silence', 'quota'])
@pytest.mark.asyncio
async def test_transcription_is_bounded_vietnamese_and_does_not_sweep_quota_keys(status, quiet, decoded_audio, monkeypatch):
    from app.integrations.groq import line_analyzer
    from app.integrations.groq.key_pool import GroqKeyPool
    monkeypatch.setattr(settings,'groq_enabled',True)
    monkeypatch.setattr(settings,'groq_api_keys','test-credential-one,test-credential-two')
    monkeypatch.setattr(line_analyzer,'_pool',GroqKeyPool(settings.groq_api_keys))
    monkeypatch.setattr(conversation.shutil, 'which', lambda _: 'ffmpeg' if decoded_audio is not None else None)
    monkeypatch.setattr(conversation.subprocess, 'run', lambda args, **_: conversation.subprocess.CompletedProcess(
        args, returncode=0, stdout=decoded_audio))
    calls=[]
    def provider(request):
        calls.append(request)
        assert request.url.path.endswith('/audio/transcriptions')
        assert b'whisper-large-v3-turbo' in request.content and b'\r\nvi\r\n' in request.content
        assert b'name="prompt"' in request.content
        assert 'quy đồng mẫu số'.encode('utf-8') in request.content
        return httpx.Response(status,json={'text':'Vì sao phải quy đồng?', 'duration':2,
            'segments':[{'no_speech_prob':0.99 if quiet else 0.01}]})
    client=httpx.AsyncClient
    monkeypatch.setattr(conversation.httpx,'AsyncClient',lambda **kwargs: client(transport=httpx.MockTransport(provider),**kwargs))
    data=b'\x1aE\xdf\xa3'+bytes(28)
    digital_silence = decoded_audio is not None and not any(decoded_audio)
    if status==429:
        with pytest.raises(conversation.TutorUnavailable): await conversation.transcribe_question(data)
    elif quiet or digital_silence:
        with pytest.raises(ValueError): await conversation.transcribe_question(data)
    else:
        assert (await conversation.transcribe_question(data)).text=='Vì sao phải quy đồng?'
    assert len(calls) == (0 if digital_silence else 1)


@pytest.mark.asyncio
async def test_internal_question_and_audio_require_key_and_audio_stream_is_bounded(monkeypatch):
    app=FastAPI(); app.include_router(tutor.router,prefix='/internal/v1/tutor')
    ask=AsyncMock(); transcribe=AsyncMock()
    monkeypatch.setattr(tutor,'ask_question',ask); monkeypatch.setattr(tutor,'transcribe_question',transcribe)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://test') as client:
        assert (await client.post('/internal/v1/tutor/lesson/ask',json=request().model_dump())).status_code==401
        assert (await client.post('/internal/v1/tutor/transcribe',content=b'not-audio')).status_code==401
        assert (await client.post('/internal/v1/tutor/transcribe',content=bytes(conversation.MAX_AUDIO_BYTES+1),
            headers={'X-Internal-API-Key':settings.internal_api_key})).status_code==413
    ask.assert_not_called(); transcribe.assert_not_called()
