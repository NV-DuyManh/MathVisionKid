import asyncio
import time
from collections import OrderedDict
from uuid import uuid4

import pytest

from app.tutoring import lesson
from app.tutoring.lesson_followup import ResumeRequest, resume
from app.tutoring.service import TutorUnavailable


@pytest.mark.asyncio
async def test_initial_start_returns_before_review_and_retries_reuse_the_owned_session(monkeypatch):
    monkeypatch.setattr(lesson, '_sessions', OrderedDict())
    original = lesson.reviewed_plan
    entered = asyncio.Event()
    release = asyncio.Event()
    calls = 0

    async def delayed(request, comprehension):
        nonlocal calls
        calls += 1
        entered.set()
        await release.wait()
        return await original(request, comprehension)

    monkeypatch.setattr(lesson, 'reviewed_plan', delayed)
    request = lesson.LessonRequest(owner='student-a', problemText='Tính 17 + 23.',
                                   problemConfirmed=True, operationId=str(uuid4()))
    first, retry = await asyncio.wait_for(
        asyncio.gather(lesson.start_lesson(request), lesson.start_lesson(request)), timeout=1)
    assert first.sessionId == retry.sessionId
    assert first.status == 'PREPARING'
    assert first.preparingMath and first.understandingSteps == 0
    assert first.step is None and first.stepIndex == first.revision == 0 and not first.outline
    await asyncio.wait_for(entered.wait(), timeout=1)
    try:
        assert calls == 1
        with pytest.raises(ValueError, match='confirmed source'):
            await lesson.start_lesson(request.model_copy(update={'problemText': 'Tính 17 + 24.'}))
        with pytest.raises(TutorUnavailable) as failure:
            await lesson.start_lesson(request.model_copy(update={'operationId': str(uuid4())}))
        assert failure.value.reason == 'busy'
        with pytest.raises(lesson.LessonExpired):
            resume(ResumeRequest(owner='student-b', sessionId=first.sessionId, problemText=request.problemText))
        other = await lesson.start_lesson(request.model_copy(update={'owner': 'student-b'}))
        assert other.sessionId != first.sessionId
    finally:
        release.set()
        await asyncio.gather(*(row.preparation_task for row in lesson._sessions.values()))
    ready = await lesson.start_lesson(request)
    assert ready.sessionId == first.sessionId
    assert ready.status == 'READY' and ready.step is not None and not ready.preparingMath
    result = lesson.answer_lesson(lesson.TurnRequest(owner=request.owner, sessionId=ready.sessionId,
                                                    revision=ready.revision, answer='40'))
    assert result.status == 'COMPLETE'
    assert result.completed[-1].answer == '40'


@pytest.mark.asyncio
async def test_simulated_burst_is_bounded_and_existing_operations_remain_pollable(monkeypatch):
    monkeypatch.setattr(lesson, '_sessions', OrderedDict())
    original = lesson.reviewed_plan
    release = asyncio.Event()
    calls = 0

    async def delayed(request, comprehension):
        nonlocal calls
        calls += 1
        await release.wait()
        return await original(request, comprehension)

    monkeypatch.setattr(lesson, 'reviewed_plan', delayed)
    requests = [lesson.LessonRequest(owner=f'owner-{i}', problemText='Tính 17 + 23.',
                                    problemConfirmed=True, operationId=str(uuid4())) for i in range(20)]
    results = await asyncio.gather(*(lesson.start_lesson(request) for request in requests), return_exceptions=True)
    admitted = lesson.MAX_ACTIVE_PREPARATIONS
    try:
        assert [value.status for value in results[:admitted]] == ['PREPARING'] * admitted
        assert all(isinstance(value, TutorUnavailable) and value.reason == 'busy' for value in results[admitted:])
        first = results[0]
        repeated = await asyncio.gather(*(lesson.start_lesson(requests[0]) for _ in range(12)))
        assert all(value.sessionId == first.sessionId for value in repeated)
        assert len(lesson._sessions) == calls == admitted
    finally:
        release.set()
        await asyncio.gather(*(row.preparation_task for row in lesson._sessions.values()))
    assert all(row.preparation_task.done() and row.preparation_task.result() for row in lesson._sessions.values())
    recovered = await lesson.start_lesson(requests[-1])
    assert recovered.status == 'PREPARING'
    assert await lesson._sessions[recovered.sessionId].preparation_task


@pytest.mark.asyncio
async def test_full_session_store_protects_in_progress_lessons_until_expiry(monkeypatch):
    monkeypatch.setattr(lesson, '_sessions', OrderedDict())
    expires = time.monotonic() + lesson.TTL
    for index in range(lesson.MAX_SESSIONS):
        request = lesson.LessonRequest(owner=f'owner-{index}', problemText='Tính 17 + 23.',
                                       problemConfirmed=True, operationId=str(uuid4()))
        lesson._sessions[str(index)] = lesson.Session(request.owner, lesson.ReadingPlan(steps=[]), expires,
                                                      start_request=request)
    protected = lesson._sessions['1'].start_request
    next_request = protected.model_copy(update={'owner': 'another-owner', 'operationId': str(uuid4())})
    with pytest.raises(TutorUnavailable) as failure:
        await lesson.start_lesson(next_request)
    assert failure.value.reason == 'busy'
    assert len(lesson._sessions) == lesson.MAX_SESSIONS
    assert (await lesson.start_lesson(protected)).sessionId == '1'
    lesson._sessions['0'].expires = time.monotonic() - 1
    admitted = await lesson.start_lesson(next_request)
    assert '0' not in lesson._sessions
    assert len(lesson._sessions) == lesson.MAX_SESSIONS
    assert await lesson._sessions[admitted.sessionId].preparation_task


@pytest.mark.asyncio
async def test_session_pressure_reclaims_finished_work_only_after_replay_grace(monkeypatch):
    monkeypatch.setattr(lesson, '_sessions', OrderedDict())
    monkeypatch.setattr(lesson, 'MAX_SESSIONS', 1)
    request = lesson.LessonRequest(owner='student-a', problemText='Tính 17 + 23.',
                                   problemConfirmed=True, operationId=str(uuid4()))
    opened = await lesson.start_lesson(request)
    session = lesson._sessions[opened.sessionId]
    assert await session.preparation_task
    finished = lesson.answer_lesson(lesson.TurnRequest(owner=request.owner, sessionId=opened.sessionId,
                                                       revision=opened.revision, answer='40'))
    assert finished.status == 'COMPLETE'
    next_request = request.model_copy(update={'owner': 'student-b', 'operationId': str(uuid4())})
    with pytest.raises(TutorUnavailable):
        await lesson.start_lesson(next_request)
    assert (await lesson.start_lesson(request)).sessionId == opened.sessionId
    session.start_replay_until = time.monotonic() - 1
    admitted = await lesson.start_lesson(next_request)
    assert list(lesson._sessions) == [admitted.sessionId]
    assert await lesson._sessions[admitted.sessionId].preparation_task


@pytest.mark.parametrize(('source', 'expected'), [
    ('Tám năm trước tuổi mẹ gấp 7 lần tuổi con.', {'8', '7'}),
    ('Cách đây sáu năm em trồng cây. Hỏi sau ba năm cây cao bao nhiêu?', {'6', '3'}),
    ('Tính tuổi sau mười năm.', {'10'}),
    ('Mười hai năm trước, mẹ có một số cây. Hỏi sau bao nhiêu năm?', set()),
    ('Tám năm học vừa qua, mẹ đọc 7 cuốn sách.', {'7'}),
])
def test_source_numbers_only_read_explicit_relative_years(source, expected):
    assert lesson.source_numbers(source) == expected
