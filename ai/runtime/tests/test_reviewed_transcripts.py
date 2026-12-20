"""Reviewed input replaces only recognition. The pupil still controls the text."""
import hashlib
import io
import json
import re
from fractions import Fraction
from unittest.mock import AsyncMock
from uuid import uuid4
import wave

import pytest
from PIL import Image

from app.config import settings
from app.tutoring import catalog, lesson, media_preparation, narration, notebook, quiz_narration, quiz_variants, service, work_review


SOURCE = ('Một cửa hàng gạo trong 2 ngày bán được 10 kg gạo. '
          'Vậy hỏi trong 7 ngày thì cửa hàng đó bán được bao nhiêu kg gạo? '
          'Biết số kg gạo bán được mỗi ngày là như nhau.')


def image(color):
    buffer = io.BytesIO()
    Image.new('RGB', (200, 80), color).save(buffer, 'PNG')
    return buffer.getvalue()


@pytest.fixture
def reviewed(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, 'tutor_transcript_dir', tmp_path)
    monkeypatch.setattr(settings, 'lesson_catalog_enabled', False)
    for module in (service, notebook, work_review, quiz_variants):
        monkeypatch.setattr(module, '_generate', AsyncMock(side_effect=AssertionError('unexpected cloud call')))
    monkeypatch.setattr(lesson, 'generate_plan', AsyncMock(side_effect=AssertionError('unexpected cloud plan')))

    def register(raw, **fields):
        path = tmp_path / (hashlib.sha256(raw).hexdigest() + '.json')
        path.write_text(json.dumps({'problemText': SOURCE, **fields}), encoding='utf-8')
        return path

    return register


@pytest.mark.asyncio
async def test_reviewed_reading_is_opt_in_exact_and_validated(reviewed, monkeypatch):
    raw = image('white')
    path = reviewed(raw)
    reading = await notebook.inspect_notebook(raw)
    assert reading.problemText == SOURCE and reading.kind == 'PROBLEM' and reading.problemNeedsReview
    legacy = await service.read_problem(raw)
    assert legacy.problemText == SOURCE and legacy.needsReview
    assert notebook.reviewed_transcript(image('grey')) is None
    with monkeypatch.context() as disabled:
        disabled.setattr(settings, 'tutor_transcript_dir', None)
        assert notebook.reviewed_transcript(raw) is None
    reviewed(b'not an image')
    with pytest.raises(ValueError):
        await notebook.inspect_notebook(b'not an image')
    reviewed(raw, answer='untrusted')
    assert notebook.reviewed_transcript(raw) is None
    path.write_bytes(b'{')
    normal = AsyncMock(return_value={'problemText': '23 + 56', 'needsReview': True, 'notes': ''})
    monkeypatch.setattr(service, '_generate', normal)
    assert (await service.read_problem(raw)).problemText == '23 + 56'
    normal.assert_awaited_once()


@pytest.mark.asyncio
@pytest.mark.parametrize('amount,daily,total', [('10', '5', '35'), ('12', '6', '42')])
async def test_guided_lesson_uses_confirmed_values_and_generates_verified_practice(reviewed, amount, daily, total):
    raw = image('blue')
    reviewed(raw)
    text = (await notebook.inspect_notebook(raw)).problemText.replace('10 kg', amount + ' kg')
    request = lesson.LessonRequest(owner='reader', problemText=text, problemConfirmed=True, guidedUnderstanding=True)
    result = await lesson.start_lesson(request)
    assert result.understandingSteps == 3
    summary = lesson.source_summary(text)
    assert summary.givens[-1] == 'Biết số kg gạo bán được mỗi ngày là như nhau'
    assert summary.question.endswith('bao nhiêu kg gạo?')

    def submit(answer):
        return lesson.answer_lesson(lesson.TurnRequest(owner=request.owner, sessionId=result.sessionId,
                                                      revision=result.revision, answer=answer))

    for choice in (summary.givens[0], summary.question):
        result = submit(choice)
        assert result.status == 'CORRECT'
    result = submit('Sai' if summary.question in result.step.question else 'Đúng')
    assert result.step.kind == 'MATH' and 'Mỗi ngày' in result.step.question
    assert submit('0').status == 'TRY_AGAIN'
    result = submit(daily)
    assert result.status == 'CORRECT' and '7 ngày' in result.step.question
    result = submit(total)
    assert result.status == 'COMPLETE' and total + ' kg' in result.conclusion
    quiz = await quiz_variants.generate(quiz_variants.VariantRequest(owner=request.owner, problemText=text))
    assert quiz['questionText'] != text and quiz['unit'] == 'kg'
    days, mass, duration = map(Fraction, re.findall(r'\d+(?:\.\d+)?', quiz['questionText'].replace(',', '.')))
    assert Fraction(quiz['answer']) == mass / days * duration


@pytest.mark.asyncio
async def test_review_uses_the_current_work_not_a_cached_verdict(reviewed):
    raw = image('yellow')
    work = ['Bài làm', 'Số kg gạo bán được trong 1 ngày?', '10 : 2 = 6 (kg)',
            'Số kg gạo bán được trong 7 ngày?', '6 × 7 = 42 (kg)']
    reviewed(raw, lines=[{'text': text} for text in work])
    reading = await notebook.inspect_notebook(raw)
    assert reading.kind == 'MIXED'
    assert [line.text for line in reading.lines] == work

    async def review(lines):
        return await work_review.review_work(work_review.WorkReviewRequest(
            sourceId='checked-work-page-01', problemText=reading.problemText, workText='\n'.join(lines),
            workConfirmed=True, problemConfirmed=True))

    result = await review(work)
    assert result.status == 'NEEDS_REVISION' and result.rows[2].errorKind == 'CALCULATION'
    assert result.rows[4].errorKind == 'DEPENDENT' and result.rows[4].arithmeticCorrect
    work[2] = '10 : 2 = 5 (kg)'
    partial = await review(work)
    assert partial.status == 'NEEDS_REVISION' and partial.rows[4].errorKind == 'OPERAND'
    work[4] = '5 × 7 = 35 (kg)'
    assert (await review(work)).status == 'CORRECT'


@pytest.mark.asyncio
async def test_prepared_questions_respect_exclusions_and_current_math(reviewed, tmp_path):
    directory = tmp_path / 'practice'
    directory.mkdir()
    path = directory / (hashlib.sha256(SOURCE.encode()).hexdigest() + '.json')
    valid = SOURCE.replace('7 ngày', '9 ngày')
    excluded = SOURCE.replace('7 ngày', '8 ngày')
    path.write_text(json.dumps([SOURCE, '23 + 4', excluded, valid]), encoding='utf-8')
    assert quiz_variants.prepared_questions(SOURCE) == [excluded, valid]
    assert not quiz_variants.prepared_questions(SOURCE.replace('10 kg', '12 kg'))
    request = quiz_variants.VariantRequest(owner='reader', problemText=SOURCE, excludedAnswers=['40'])
    result = await quiz_variants.generate(request)
    assert result['questionText'] == valid and result['answer'] == '45'
    path.write_text('broken', encoding='utf-8')
    assert not quiz_variants.prepared_questions(SOURCE)
    assert (await quiz_variants.generate(request))['answer'] not in {'35', '40'}


def test_missing_spaces_do_not_drop_the_rate_condition():
    text = SOURCE.replace('10 kg', '10kg').replace('7 ngày', '7ngày').replace('đó bán', 'đã bán').replace('?', ' ?')
    assert lesson.exact_plan_for_source(text)
    assert lesson.exact_plan_for_source(text.split('Biết')[0]) is None
    assert lesson.exact_plan_for_source(text.replace('như nhau', 'khác nhau')) is None


@pytest.mark.asyncio
async def test_rice_steps_have_distinct_context_even_when_opening_an_old_plan(monkeypatch):
    old_plan = lesson.Plan.model_validate(lesson.exact_plan_for_source(SOURCE))
    for step in old_plan.steps:
        step.intro = ''
    monkeypatch.setattr(catalog, 'load_ready_plan', lambda request: old_plan)
    request = lesson.LessonRequest(owner='narration-audit', problemText=SOURCE, problemConfirmed=True, operationId=str(uuid4()))
    response = await lesson.start_lesson(request)
    session = lesson._sessions[response.sessionId]
    scripts, _ = media_preparation.project_scripts(session)
    assert 'Vì lượng gạo mỗi ngày bằng nhau' in scripts[0][0]
    assert 'Kết quả bước trước là lượng gạo bán mỗi ngày' in scripts[1][0]
    assert scripts[0][0] != scripts[1][0]
    assert response.step.expression == ''
    assert response.step.explanation in session.narration_texts
    assert all(not lesson.numeric_values(paragraph) for speech in scripts for paragraph in speech[:1])
    answer = lesson.answer_lesson(lesson.TurnRequest(owner=request.owner, sessionId=response.sessionId,
        revision=response.revision, answer='5'))
    assert answer.step.explanation in session.narration_texts
    assert scripts[1][0] == answer.step.explanation


def test_read_only_cache_keeps_voice_and_confirmed_source_boundaries(reviewed, tmp_path, monkeypatch):
    monkeypatch.setattr(settings, 'lesson_catalog_enabled', True)
    monkeypatch.setattr(settings, 'lesson_catalog_path', str(tmp_path / 'regular.sqlite3'))
    request = lesson.LessonRequest(owner='reader', problemText=SOURCE, problemConfirmed=True)
    plan = lesson.Plan.model_validate(lesson.exact_plan_for_source(SOURCE))
    assert catalog.load_ready_plan(request) is None

    def asset(directory, key, suffix, data):
        dest = tmp_path / directory
        dest.mkdir(exist_ok=True)
        (dest / (hashlib.sha256(key.encode()).hexdigest() + suffix)).write_bytes(data)

    asset('plans', SOURCE, '.json', json.dumps(catalog.plan_payload(plan)).encode())
    assert catalog.load_ready_plan(request).goal == plan.goal
    assert catalog.load_ready_plan(request.model_copy(update={'problemText': SOURCE.replace('10 kg', '12 kg')})) is None
    assert catalog.load_ready_plan(request.model_copy(update={'workText': '10 : 2 = 6 (kg)', 'workConfirmed': True})) is None
    pcm = io.BytesIO()
    with wave.open(pcm, 'wb') as output:
        output.setparams((1, 2, 16000, 0, 'NONE', 'not compressed'))
        output.writeframes(b'\xff\x00' * 16000)
    spoken = ['Mỗi ngày, cửa hàng bán được bao nhiêu ki-lô-gam gạo?']
    speech = narration.NarrationRequest(owner=request.owner, sessionId='reviewed-audio-check-id',
                                       revision=0, paragraphs=spoken, voice='vi-VN-NamMinhNeural')
    asset('lesson-audio', catalog.shared_audio_text(speech, SOURCE), '.wav', pcm.getvalue())
    assert catalog.load_shared_audio(speech, SOURCE) == pcm.getvalue()
    assert catalog.load_shared_audio(speech, SOURCE.replace('7 ngày', '9 ngày')) is None
    other_voice = speech.model_copy(update={'voice': 'vi-VN-HoaiMyNeural'})
    assert catalog.load_shared_audio(other_voice, SOURCE) is None
    asset('lesson-audio', catalog.shared_audio_text(other_voice, SOURCE), '.wav', b'invalid')
    assert catalog.load_shared_audio(other_voice, SOURCE) is None

    quiz = quiz_narration.QuizNarrationRequest(owner=request.owner, quizId=uuid4(),
                                             text=spoken[0], voice=speech.voice)
    asset('quiz-audio', catalog.audio_text(speech), '.wav', pcm.getvalue())
    monkeypatch.setattr(narration, 'render_audio', lambda *args, **kwargs: pytest.fail('unexpected live render'))
    from threading import Event
    monkeypatch.setattr(quiz_narration, '_active', {('rendering', 1): Event(), ('rendering', 2): Event()})
    assert quiz_narration.narrate(quiz) == pcm.getvalue()
    with pytest.raises(quiz_narration.SpeechBusy):
        quiz_narration.narrate(quiz.model_copy(update={'voice': other_voice.voice}))
