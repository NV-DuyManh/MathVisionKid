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
async def test_new_problem_replaces_only_its_owners_pending_work(monkeypatch):
    from app.tutoring import plan_preparation

    monkeypatch.setattr(lesson, '_sessions', OrderedDict())
    monkeypatch.setattr(plan_preparation, '_jobs', OrderedDict())
    monkeypatch.setattr(lesson, 'MAX_ACTIVE_PREPARATIONS', 2)
    release = asyncio.Event()
    original = lesson.checked_plan

    async def delayed(request):
        await release.wait()
        return await original(request)

    monkeypatch.setattr(lesson, 'checked_plan', delayed)
    old_source = 'Tính 17 + 23.'
    draft = plan_preparation.SourceDraft(owner='a', problemText=old_source)
    await plan_preparation.prepare(draft)
    old_prefetch = plan_preparation._jobs[plan_preparation.source_key(draft)][1]
    old = lesson.LessonRequest(owner='a', problemText=old_source, problemConfirmed=True, operationId=str(uuid4()))
    first = await lesson.start_lesson(old)
    other = await lesson.start_lesson(old.model_copy(update={'owner': 'b'}))
    first_task = lesson._sessions[first.sessionId].preparation_task
    other_task = lesson._sessions[other.sessionId].preparation_task
    await asyncio.sleep(0)
    replacement = old.model_copy(update={'problemText': 'Tính 18 + 23.', 'operationId': str(uuid4())})
    try:
        opened = await lesson.start_lesson(replacement)
        assert opened.sessionId != first.sessionId
        assert (await lesson.start_lesson(old)).sessionId == first.sessionId
        await asyncio.sleep(0)
        assert first_task.cancelled()
        assert old_prefetch.cancelled()
        assert not other_task.done()
        assert lesson._sessions[first.sessionId].problem_text == old_source
        assert (await lesson.start_lesson(replacement)).sessionId == opened.sessionId
    finally:
        release.set()
        await asyncio.gather(old_prefetch, *(s.preparation_task for s in lesson._sessions.values()), return_exceptions=True)


@pytest.mark.asyncio
@pytest.mark.parametrize('count', [10, 100])
async def test_simulated_burst_is_bounded_and_existing_operations_remain_pollable(monkeypatch, count):
    monkeypatch.setattr(lesson, '_sessions', OrderedDict())
    original = lesson.reviewed_plan
    release = asyncio.Event()
    calls = 0
    active = 0
    peak = 0

    async def delayed(request, comprehension):
        nonlocal calls, active, peak
        calls += 1
        active += 1
        peak = max(peak, active)
        try:
            await release.wait()
            return await original(request.model_copy(update={'problemText': 'Tính 17 + 23.'}), comprehension)
        finally:
            active -= 1

    monkeypatch.setattr(lesson, 'reviewed_plan', delayed)
    source = 'Một trường theo dõi nhiệt độ trong mười ngày. Em hãy nêu cách so sánh các dãy số.'
    requests = [lesson.LessonRequest(owner=f'owner-{i}', problemText=source,
                                    problemConfirmed=True, operationId=str(uuid4())) for i in range(count)]
    results = await asyncio.gather(*(lesson.start_lesson(request) for request in requests), return_exceptions=True)
    admitted = lesson.MAX_ACTIVE_PREPARATIONS
    try:
        assert [value.status for value in results[:admitted]] == ['PREPARING'] * admitted
        assert [value.status for value in results[admitted:]] == ['RETRYABLE'] * (count - admitted)
        first = results[0]
        repeated = await asyncio.gather(*(lesson.start_lesson(requests[0]) for _ in range(12)))
        assert all(value.sessionId == first.sessionId for value in repeated)
        queued = results[-1]
        assert (await lesson.start_lesson(requests[-1])).sessionId == queued.sessionId
        assert resume(ResumeRequest(owner=requests[-1].owner, sessionId=queued.sessionId, problemText=source)).status == 'RETRYABLE'
        assert len(lesson._sessions) == count
        assert calls == admitted
    finally:
        release.set()
        for _ in range((count + admitted - 1) // admitted):
            await asyncio.gather(*(row.preparation_task for row in lesson._pending_preparations()))
            await asyncio.sleep(0)
    assert all(row.preparation_task and row.preparation_task.result() for row in lesson._sessions.values())
    assert calls == count
    assert peak == admitted
    assert (await lesson.start_lesson(requests[-1])).status == 'READY'


@pytest.mark.asyncio
async def test_expired_queue_lease_skips_unattended_job_and_can_resume(monkeypatch):
    monkeypatch.setattr(lesson, '_sessions', OrderedDict())
    monkeypatch.setattr(lesson, 'MAX_ACTIVE_PREPARATIONS', 1)
    release = asyncio.Event()
    original = lesson.reviewed_plan
    started = []

    async def delayed(request, comprehension):
        started.append(request.owner)
        await release.wait()
        return await original(request.model_copy(update={'problemText': 'Tính 17 + 23.'}), comprehension)

    monkeypatch.setattr(lesson, 'reviewed_plan', delayed)
    source = 'Một trường theo dõi nhiệt độ trong mười ngày. Em hãy nêu cách so sánh các dãy số.'
    first, abandoned, following = [await lesson.start_lesson(lesson.LessonRequest(
        owner=owner, problemText=source, problemConfirmed=True, operationId=str(uuid4()),
    )) for owner in ('active', 'abandoned', 'following')]
    parked = lesson._sessions[abandoned.sessionId]
    parked.preparation_queued_until = time.monotonic() - 1
    parked.preparation_retry_at = time.monotonic() - 1
    release.set()
    await lesson._sessions[first.sessionId].preparation_task
    await asyncio.sleep(0)
    await lesson._sessions[following.sessionId].preparation_task
    assert started == ['active', 'following']
    assert parked.preparation_task is None
    request = lesson.PreparationRequest(owner='abandoned', sessionId=abandoned.sessionId, revision=0, retry=True)
    assert lesson.lesson_preparation(request).status == 'PREPARING'
    assert await parked.preparation_task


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
async def test_session_pressure_reclaims_abandoned_queue_without_losing_answers(monkeypatch):
    monkeypatch.setattr(lesson, '_sessions', OrderedDict())
    monkeypatch.setattr(lesson, 'MAX_SESSIONS', 3)
    now = time.monotonic()
    for key, queued_until, answers, replay_until in (
        ('answered', now - 1, ['Đã kiểm tra'], now - 1),
        ('recent', now - 1, [], now + 10),
        ('abandoned', now - 1, [], now - 1),
    ):
        lesson._sessions[key] = lesson.Session(
            key, lesson.ReadingPlan(steps=[]), now + lesson.TTL, answers=answers,
            preparation_queued_until=queued_until, start_replay_until=replay_until,
        )
    request = lesson.LessonRequest(owner='new', problemText='Tính 17 + 23.',
                                   problemConfirmed=True, operationId=str(uuid4()))
    opened = await lesson.start_lesson(request)
    assert set(lesson._sessions) == {'answered', 'recent', opened.sessionId}
    assert await lesson._sessions[opened.sessionId].preparation_task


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


@pytest.mark.parametrize('bad_text', [
    'Tìm số cần bớt từ 十九/三十五 thành 二分之一.',
    'Tìm tổng số học sinh của lớp  ỗi của lớp  ỗi của lớp  ỗi của lớp  ỗi của lớp',
    'Lớp lớp lớp lớp 5A có bao nhiêu học sinh?',
])
def test_safe_public_rejects_foreign_scripts_and_degenerate_repetition(bad_text):
    with pytest.raises(ValueError, match='Corrupted or non-Vietnamese'):
        lesson.safe_public(bad_text)


@pytest.mark.parametrize('good_text', [
    'Cuối học kì I và học kì II, lớp 5A có 30 học sinh.',
    'Số 1000000 có bao nhiêu chữ số 0?',
    'Điền dấu thích hợp vào chỗ chấm ...',
])
def test_safe_public_allows_valid_vietnamese_math_prose(good_text):
    lesson.safe_public(good_text)


def test_answer_format_uses_integer_for_integer_part_counts_and_fraction_for_ratios():
    integer_parts = lesson.Step(
        title='Tìm tổng số phần bằng nhau',
        explanation='Cộng số phần của hai mẹ con.',
        question='Tổng số phần bằng nhau cách đây sáu năm là bao nhiêu?',
        expression='5 + 1',
        unit='phần',
    )
    ratio_step = lesson.Step(
        title='Tìm phân số chỉ số học sinh giỏi',
        explanation='So sánh với tổng số phần của cả lớp.',
        question='Số học sinh đạt điểm Giỏi ở học kì I chiếm bao nhiêu phần của cả lớp?',
        expression='3 / (3 + 7)',
        unit='phần',
        fractionNotation=True,
    )
    assert lesson.answer_format(integer_parts, []) == 'INTEGER'
    assert lesson.answer_format(ratio_step, []) == 'FRACTION'


@pytest.mark.parametrize(('row', 'expected'), [
    ('Nửa chu vi mảnh vườn là: 160 : 2 = 80 (m)', (True, 80)),
    ('Chiều dài là: (80 + 10) : 2 = 45 (m)', (True, 45)),
    ('Diện tích là: 50 x 30 = 1500 (m2)', (True, 1500)),
    ('160 : 2 = 80 (m)', (True, 80)),
    ('12 / 3 / 2 = 2', None),
])
def test_written_calculation_verifies_vietnamese_prose_prefixed_equations(row, expected):
    checked = lesson.checked_written_calculation(row)
    if expected is None:
        assert checked is None
    else:
        assert checked == expected


@pytest.mark.parametrize('cached', [False, True])
def test_multi_answer_plan_renders_combined_conclusion(cached):
    step1 = lesson.Step(title='Tính tuổi con', explanation='Tìm tuổi con hiện nay.',
                        question='Tuổi con hiện nay là bao nhiêu?', expression='7 + 6', unit='tuổi')
    step2 = lesson.Step(title='Tính tuổi mẹ', explanation='Tìm tuổi mẹ hiện nay.',
                        question='Tuổi mẹ hiện nay là bao nhiêu?', expression='54 - {s0}', unit='tuổi')
    plan = lesson.Plan(topic='Tính tuổi', goal='Tìm tuổi mỗi người hiện nay.',
                       steps=[step1, step2], finalAnswerStep=None, finalAnswerSteps=(0, 1))
    if cached:
        from app.tutoring import catalog
        plan = lesson.Plan.model_validate(catalog.plan_payload(plan))
    session = lesson.Session('student-a', plan, time.monotonic() + 60, problem_text='Tổng tuổi là 54.')
    lesson._sessions['multi-answer-conclusion-test'] = session
    try:
        r1 = lesson.answer_lesson(lesson.TurnRequest(owner='student-a', sessionId='multi-answer-conclusion-test', revision=0, answer='13'))
        assert r1.status == 'CORRECT' and r1.conclusion == ''
        r2 = lesson.answer_lesson(lesson.TurnRequest(owner='student-a', sessionId='multi-answer-conclusion-test', revision=r1.revision, answer='41'))
        assert r2.status == 'COMPLETE'
        assert r2.conclusion == 'Đáp số: 13 tuổi; 41 tuổi.'
    finally:
        lesson._sessions.pop('multi-answer-conclusion-test', None)


@pytest.mark.asyncio
@pytest.mark.parametrize('concurrent', [False, True])
async def test_gemini_model_backoff_short_circuits_after_consecutive_timeouts(monkeypatch, concurrent):
    import httpx
    from app.integrations.gemini.key_pool import GeminiKeyPool
    from app.tutoring import service

    pool = GeminiKeyPool('mock-k1,mock-k2,mock-k3', cooldown_seconds=300)
    monkeypatch.setattr(service, 'get_gemini_pool', lambda: pool)
    monkeypatch.setattr(service, '_gemini_model_backoff', {})
    both_started = asyncio.Event()
    calls = 0

    async def slow_transport(_request):
        nonlocal calls
        calls += 1
        if concurrent:
            if calls == 2:
                both_started.set()
            await both_started.wait()
        raise httpx.ReadTimeout('timed out')

    original_client = httpx.AsyncClient
    monkeypatch.setattr(service.httpx, 'AsyncClient',
                        lambda **kwargs: original_client(transport=httpx.MockTransport(slow_transport), **kwargs))
    async def miss():
        with pytest.raises(TutorUnavailable) as attempt:
            await service._call_gemini('policy', 'source', None, timeout_seconds=1.0)
        assert attempt.value.reason == 'timeout'

    if concurrent:
        await asyncio.gather(miss(), miss())
    else:
        await miss()
        await miss()
    assert calls == 2
    with pytest.raises(TutorUnavailable) as third:
        await service._call_gemini('policy', 'source', None, timeout_seconds=1.0)
    assert third.value.reason == 'unavailable'
    assert calls == 2  # Short-circuited without burning another network timeout on key 3.


@pytest.mark.asyncio
async def test_rate_limited_preparation_waits_for_provider_and_resumes_same_session(monkeypatch):
    monkeypatch.setattr(lesson, '_sessions', OrderedDict())
    original = lesson.reviewed_plan
    now = time.monotonic()
    calls = 0

    async def limited_once(request, comprehension):
        nonlocal calls
        calls += 1
        if calls == 1:
            raise TutorUnavailable('rate_limit', retry_after=27)
        return await original(request, comprehension)

    monkeypatch.setattr(lesson, 'reviewed_plan', limited_once)
    request = lesson.LessonRequest(owner='student-a', problemText='Tính 17 + 23.',
                                   problemConfirmed=True, operationId=str(uuid4()))
    receipt = await lesson.start_lesson(request)
    session = lesson._sessions[receipt.sessionId]
    assert await session.preparation_task is False
    status = lesson.PreparationRequest(owner=request.owner, sessionId=receipt.sessionId,
                                       revision=receipt.revision, retry=True)
    assert lesson.lesson_preparation(status).retryAfterSeconds == 27
    assert calls == 1
    assert session.preparation_retry_at >= now + 27
    session.preparation_retry_at = time.monotonic()
    assert lesson.lesson_preparation(status).status == 'PREPARING'
    assert await session.preparation_task
    ready = lesson.lesson_preparation(status)
    assert calls == 2 and ready.status == 'READY' and ready.sessionId == receipt.sessionId

@pytest.mark.asyncio
async def test_configuration_failure_exits_preparation_without_waiting_or_copying_progress(monkeypatch):
    from app.tutoring import plan_preparation

    monkeypatch.setattr(lesson, '_sessions', OrderedDict())
    monkeypatch.setattr(plan_preparation, '_jobs', OrderedDict())

    async def unavailable(request):
        raise TutorUnavailable('configuration')

    monkeypatch.setattr(lesson, 'checked_plan', unavailable)
    request = lesson.LessonRequest(owner='configuration-failed', problemText='Một số có hai chữ số. Tìm số đó.',
                                   problemConfirmed=True, operationId=str(uuid4()))
    opened = await lesson.start_lesson(request)
    assert await lesson._sessions[opened.sessionId].preparation_task is False
    result = lesson.lesson_preparation(lesson.PreparationRequest(owner=request.owner,
        sessionId=opened.sessionId, revision=opened.revision))
    assert result.status == 'UNAVAILABLE'
    assert result.revision == opened.revision and result.sessionId == opened.sessionId
    assert result.retryAfterSeconds == 0
