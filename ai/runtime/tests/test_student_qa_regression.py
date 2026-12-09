import asyncio
from collections import OrderedDict
from io import BytesIO
from unittest.mock import AsyncMock
from uuid import uuid4

import httpx
import pytest
from fastapi import FastAPI
from PIL import Image

from app.api.tutor import router
from app.tutoring import lesson, service, work_review
from app.tutoring.service import TutorUnavailable
from test_student_source_integrity import CROSSING_OCR, TRAVEL


@pytest.mark.asyncio
@pytest.mark.parametrize('work', ['', '126 : (36 + 48) = 1,5 (giờ)\nĐáp số: 9 giờ 30 phút; 84 km.'])
async def test_confirmed_travel_opens_without_a_cloud_slot(monkeypatch, work):
    monkeypatch.setattr(lesson, '_sessions', OrderedDict())
    monkeypatch.setattr(lesson, 'MAX_ACTIVE_PREPARATIONS', 0)
    provider = AsyncMock(side_effect=TutorUnavailable('busy', retry_after=20))
    monkeypatch.setattr(lesson, 'generate_plan', provider)
    schema = lesson.LessonRequest(owner='qa-staggered', problemText=TRAVEL, problemConfirmed=True,
        workText=work, workConfirmed=bool(work), operationId=str(uuid4()), startWithReading=True, guidedUnderstanding=True)
    result = await lesson.start_lesson(schema)
    assert result.understandingSteps == 3 and not result.preparingMath
    key = result.sessionId
    for reading_step in lesson._sessions[key].plan.steps[:3]:
        result = lesson.answer_lesson(lesson.TurnRequest(owner=schema.owner, sessionId=key,
            revision=result.revision, answer=reading_step.correctChoice))
    for value in ('50', '30', '126', '90', '9:30', '84'):
        result = lesson.answer_lesson(lesson.TurnRequest(owner=schema.owner, sessionId=key,
            revision=result.revision, answer=value))
    assert result.status == 'COMPLETE' and result.stepIndex == 9
    assert result.conclusion == 'Đáp số: 9 giờ 30 phút; 84 km.'
    provider.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize('slot_recovers', [True, False])
async def test_notebook_tolerates_a_brief_slot_wait_and_reports_retry_after_when_still_busy(monkeypatch, slot_recovers):
    slots = asyncio.Semaphore(0)
    monkeypatch.setattr(service, '_cloud_slots', slots)
    monkeypatch.setattr(service.settings, 'groq_enabled', True)
    monkeypatch.setattr(service.settings, 'groq_api_keys', 'synthetic-test-key')
    monkeypatch.setattr(service.settings, 'gemini_enabled', False)
    provider = AsyncMock(return_value={'kind': 'PROBLEM', 'problemText': TRAVEL, 'lines': []})
    monkeypatch.setattr(service, '_call_groq', provider)
    buffer = BytesIO()
    Image.new('RGB', (640, 320), 'white').save(buffer, 'JPEG')
    app = FastAPI()
    app.include_router(router)
    if slot_recovers:
        asyncio.get_running_loop().call_later(.45, slots.release)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://runtime.test') as client:
        result = await client.post('/inspect', content=buffer.getvalue(), headers={
            'Content-Type': 'image/jpeg', 'X-Internal-API-Key': service.settings.internal_api_key})
    if slot_recovers:
        assert result.status_code == 200
        assert result.json()['kind'] == 'PROBLEM'
        provider.assert_awaited_once()
    else:
        assert result.status_code == 503
        assert result.headers['X-Tutor-Failure'] == 'busy'
        assert result.headers['Retry-After'] == '1'
        provider.assert_not_awaited()


def confirmed_work(problem, work):
    return work_review.WorkReviewRequest(sourceId='student-qa-regression', problemText=problem,
        workText=work, problemConfirmed=True, workConfirmed=True)


@pytest.mark.asyncio
@pytest.mark.parametrize('correct', [False, True])
async def test_crossing_paths_trace_the_first_wrong_row_or_accept_an_exact_compact_solution(monkeypatch, correct):
    provider = AsyncMock(side_effect=TutorUnavailable('busy'))
    monkeypatch.setattr(work_review, '_generate', provider)
    paths = '45 + 29,76 − 1,44 = 73,32' if correct else '45 + 29,76 = 74,76'
    remaining = '930 − 73,32 − 31,5 = 825,18' if correct else '930 − 74,76 − 31,5 = 823,74'
    written = f'37,5 × 24,8 = 930 (m²)\n{paths} (m²)\n8,4 × 7,5 : 2 = 31,5 (m²)\n{remaining} (m²)'
    result = await work_review.review_work(confirmed_work(CROSSING_OCR, written))
    assert result.status == ('CORRECT' if correct else 'NEEDS_REVISION')
    if correct:
        assert result.complete is True
    else:
        assert result.rows[1].status == 'FIX'
        assert result.rows[1].errorKind != 'EXPLANATION'
        assert '1,44' in result.rows[1].feedback
        assert result.rows[3].errorKind == 'DEPENDENT'
    provider.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize(('unit', 'status'), [('cm', 'NEEDS_REVISION'), ('cm²', 'CORRECT')])
async def test_rectangle_unit_gets_specific_feedback_while_provider_is_busy(monkeypatch, unit, status):
    provider = AsyncMock(side_effect=TutorUnavailable('busy'))
    monkeypatch.setattr(work_review, '_generate', provider)
    result = await work_review.review_work(confirmed_work('Tính diện tích hình chữ nhật dài 8 cm, rộng 5 cm.',
        f'8 × 5 = 40 ({unit}).\nĐáp số: 40 {unit}.'))
    assert result.status == status
    if status == 'NEEDS_REVISION':
        assert result.rows[0].errorKind == 'UNIT' and 'cm²' in result.rows[0].feedback
    else:
        assert result.complete is True
    provider.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize('work', [
    'Đổi 50 cm = 0,5 m.\n1,2 × 0,5 = 0,6 (m²).\nĐáp số: 0,6 m².',
    '1,2 m × 50 cm = 0,6 m².\nĐáp số: 0,6 m².',
])
async def test_rectangle_mixed_units_remain_correct(monkeypatch, work):
    provider = AsyncMock(side_effect=TutorUnavailable('busy'))
    monkeypatch.setattr(work_review, '_generate', provider)
    result = await work_review.review_work(confirmed_work('Tính diện tích hình chữ nhật dài 1,2 m, rộng 50 cm.', work))
    assert result.status == 'CORRECT' and result.complete is True
    provider.assert_not_awaited()

ONLINE_MEETING = (
    'Hai thành phố cách nhau 208,5 km, xe máy đi từ thành phố A đến thành phố B với vận tốc 38,6 km/giờ. '
    'Ô tô khởi hành cùng lúc với xe máy đi từ thành phố B về thành phố A với vận tốc 44,8 km/giờ. '
    'Hỏi sau mấy giờ ô tô và xe máy gặp nhau?'
)
ONLINE_TANK = (
    'Bể nước ngầm của một tòa nhà có 240 m³ nước. Người ta đang hút toàn bộ nước từ bể ra ngoài. '
    'Sau một thời gian, lượng nước trong bể giảm đi 15%. Hỏi trong bể còn lại bao nhiêu mét khối nước?'
)


@pytest.mark.asyncio
@pytest.mark.parametrize(('problem', 'answer', 'unit'), [
    (ONLINE_MEETING, '5/2', 'giờ'),
    (ONLINE_MEETING.replace('208,5', '166,8'), '2', 'giờ'),
    (ONLINE_TANK, '204', 'm³'),
    (ONLINE_TANK.replace('240 m³', '80 lít').replace('15%', '12,5%').replace('mét khối', 'lít'), '70', 'l'),
])
async def test_public_problem_family_has_exact_cold_plan(monkeypatch, tmp_path, problem, answer, unit):
    monkeypatch.setattr(service.settings, 'lesson_catalog_path', str(tmp_path / 'no-cache.sqlite3'))
    provider = AsyncMock(side_effect=AssertionError('A fully specified problem should not need a cloud draft'))
    monkeypatch.setattr(lesson, 'generate_plan', provider)
    result = await lesson.checked_plan(lesson.LessonRequest(owner='public-exact-qa', problemText=problem,
                                                            problemConfirmed=True))
    values = []
    for step in result.steps:
        values.append(str(lesson.calculate_exact(lesson.expression_at(step, values))))
    assert values[-1] == answer
    assert result.steps[-1].unit == unit
    provider.assert_not_awaited()


@pytest.mark.parametrize('problem', [
    ONLINE_MEETING.replace('cùng lúc với xe máy', 'sau xe máy 1 giờ'),
    ONLINE_MEETING.replace('từ thành phố B về thành phố A', 'từ thành phố A về thành phố B'),
    ONLINE_TANK.replace('giảm đi 15%', 'tăng lên 15%'),
    ONLINE_TANK.replace('giảm đi 15%', 'giảm đi 105%'),
    ONLINE_TANK.replace('còn lại bao nhiêu mét khối', 'còn lại bao nhiêu lít'),
    ONLINE_TANK.replace('15%.', '15%, rồi bơm thêm 20 m³.'),
])
def test_extra_conditions_never_use_a_source_only_shortcut(problem):
    assert lesson.exact_plan_for_source(problem) is None
