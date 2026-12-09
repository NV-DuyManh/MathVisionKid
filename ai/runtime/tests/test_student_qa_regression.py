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
from app.tutoring.lesson_followup import ResumeRequest, resume
from app.tutoring.service import TutorUnavailable
from test_student_source_integrity import CROSSING_OCR, TRAVEL

DOG_TRAVEL = (
    'Hai địa điểm A và B cách nhau 156 km. Xe thứ nhất đi từ A lúc 7 giờ 10 phút về B với vận tốc 36 km/giờ. '
    'Xe thứ hai đi từ B lúc 8 giờ về A với vận tốc 48 km/giờ. '
    'Hỏi hai xe gặp nhau lúc mấy giờ và cách A bao nhiêu ki-lô-mét?'
)
DOG_RICE = (
    'Một gia đình ăn hết 10 kg gạo trong 2 ngày. Mỗi ngày gia đình ăn số gạo như nhau. '
    'Hỏi trong 7 ngày gia đình ăn hết bao nhiêu ki-lô-gam gạo?'
)
DOG_GARDEN = (
    'Một khu vườn hình chữ nhật dài 37,5 m, rộng 24,8 m. '
    'Hai lối đi rộng 1,2 m chạy suốt chiều dài và chiều rộng, cắt nhau vuông góc ở giữa khu vườn. '
    'Một ao hình tam giác nằm ngoài hai lối đi, có đáy 8,4 m và chiều cao 7,5 m. '
    'Hỏi diện tích còn lại để trồng cây là bao nhiêu mét vuông?'
)


@pytest.mark.asyncio
@pytest.mark.parametrize('problem', [TRAVEL, DOG_TRAVEL])
@pytest.mark.parametrize('work', ['', '126 : (36 + 48) = 1,5 (giờ)\nĐáp số: 9 giờ 30 phút; 84 km.'])
async def test_confirmed_travel_opens_without_a_cloud_slot(monkeypatch, tmp_path, problem, work):
    monkeypatch.setattr(lesson, '_sessions', OrderedDict())
    monkeypatch.setattr(service.settings, 'lesson_catalog_path', str(tmp_path / 'cold.sqlite3'))
    monkeypatch.setattr(lesson, 'MAX_ACTIVE_PREPARATIONS', 0)
    provider = AsyncMock(side_effect=TutorUnavailable('busy', retry_after=20))
    monkeypatch.setattr(lesson, 'generate_plan', provider)
    schema = lesson.LessonRequest(owner='qa-staggered', problemText=problem, problemConfirmed=True,
        workText=work, workConfirmed=bool(work), operationId=str(uuid4()), startWithReading=True, guidedUnderstanding=True)
    result = await lesson.start_lesson(schema)
    assert result.understandingSteps == 3 and not result.preparingMath
    key = result.sessionId
    for reading_step in lesson._sessions[key].plan.steps[:3]:
        result = lesson.answer_lesson(lesson.TurnRequest(owner=schema.owner, sessionId=key,
            revision=result.revision, answer=reading_step.correctChoice))
    resumed = resume(ResumeRequest(owner=schema.owner, sessionId=key, problemText=problem))
    assert resumed.sessionId == key and resumed.stepIndex == 3 and resumed.revision == result.revision
    assert not resumed.preparingMath
    with pytest.raises(lesson.LessonExpired):
        resume(ResumeRequest(owner='a-different-qa-account', sessionId=key, problemText=problem))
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
@pytest.mark.parametrize(('problem', 'work', 'status'), [
    ('Tính 3 tạ + 45 kg.',
     '3 tạ + 45 kg = 300 kg + 45 kg = 345 kg.\nĐáp số: 345 kg.', 'CORRECT'),
    ('Tính 3 tạ + 45 kg.',
     '3 tạ + 45 kg = 30 kg + 45 kg = 75 kg.\nĐáp số: 75 kg.', 'NEEDS_REVISION'),
    ('Tính 2,75 kg + 430 g, viết kết quả theo gam.',
     'Bài làm\n2,75 kg = 2750 g.\n2750 g + 430 g = 3180 g.\nĐáp số: 3180 g.', 'CORRECT'),
    ('Tính 2 giờ 35 phút + 1 giờ 48 phút.',
     'Bài làm\n2 giờ 35 phút + 1 giờ 48 phút = 4 giờ 23 phút.\nĐáp số: 4 giờ 23 phút.', 'CORRECT'),
    ('Tính 2,75 kg + 430 g, viết kết quả theo gam.',
     '430 g + 2,75 kg = 3 180 g.\nĐáp số: 3 180 g.', 'CORRECT'),
    ('Tính 2 giờ 35 phút + 1 giờ 48 phút.',
     '1 giờ 48 phút = 108 phút.\n2 giờ 35 phút = 155 phút.\n155 phút + 108 phút = 263 phút.\n'
     '263 phút = 4 giờ 23 phút.\nĐáp số: 4 giờ 23 phút.', 'CORRECT'),
    ('Tính 2,75 kg + 430 g, viết kết quả theo gam.',
     '2750 g + 430 g = 3170 g.\nĐáp số: 3170 g.', 'NEEDS_REVISION'),
    ('Tính 2 giờ 35 phút + 1 giờ 48 phút.',
     '2 giờ 35 phút + 1 giờ 48 phút = 4 giờ 13 phút.\nĐáp số: 4 giờ 13 phút.', 'NEEDS_REVISION'),
    ('Tính 2,75 kg + 430 g, viết kết quả theo gam.',
     '2 kg + 1180 g = 3180 g.\nĐáp số: 3180 g.', 'NEEDS_REVIEW'),
    ('Tính 2,75 kg + 430 g, viết kết quả theo gam.',
     '2750 g + 430 g = 3,18 kg.\nĐáp số: 3,18 kg.', 'NEEDS_REVISION'),
    ('Tính 2,75 kg + 430 g, viết kết quả theo gam.',
     '2750 g + 430 g = 3 kg 180 g.\nĐáp số: 3 kg 180 g.', 'NEEDS_REVISION'),
    ('Tính 2,75 kg + 430 g, viết kết quả theo gam.',
     'Đáp số: 3180 g.', 'NEEDS_REVIEW'),
])
async def test_confirmed_quantity_sums_are_checked_against_the_problem(monkeypatch, problem, work, status):
    provider = AsyncMock(side_effect=TutorUnavailable('busy'))
    monkeypatch.setattr(work_review, '_generate', provider)
    result = await work_review.review_work(confirmed_work(problem, work))
    assert result.status == status
    if status == 'CORRECT':
        assert result.complete and result.arithmeticVerified
        provider.assert_not_awaited()
    elif status == 'NEEDS_REVISION' and ('3,18 kg' in work or '3 kg 180 g' in work):
        assert result.rows[-1].errorKind == 'UNIT'


@pytest.mark.asyncio
async def test_reported_rice_solution_and_stale_answer_are_distinguished(monkeypatch):
    provider = AsyncMock(side_effect=TutorUnavailable('busy'))
    monkeypatch.setattr(work_review, '_generate', provider)
    work = ('Mỗi ngày gia đình ăn: 10 : 2 = 5 (kg).\n'
            'Trong 7 ngày gia đình ăn: 5 × 7 = 35 (kg).\nĐáp số: 35 kg.')
    correct = await work_review.review_work(confirmed_work(DOG_RICE, work))
    assert correct.status == 'CORRECT' and correct.complete
    wrong = await work_review.review_work(confirmed_work(
        DOG_RICE, work.replace('= 5 (kg)', '= 6 (kg)').replace('5 × 7 = 35', '6 × 7 = 42').replace('Đáp số: 35', 'Đáp số: 42')))
    assert wrong.status == 'NEEDS_REVISION'
    assert [row.errorKind for row in wrong.rows] == ['CALCULATION', 'DEPENDENT', 'DEPENDENT']
    stale = await work_review.review_work(confirmed_work(DOG_RICE, work.replace('Đáp số: 35', 'Đáp số: 42')))
    assert stale.status == 'NEEDS_REVISION' and stale.rows[-1].status == 'FIX'
    provider.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize('verb', ['chiếm', 'bằng'])
async def test_reported_vnd_grouping_is_read_as_money_and_preserves_transcript(monkeypatch, verb):
    provider = AsyncMock(side_effect=TutorUnavailable('busy'))
    monkeypatch.setattr(work_review, '_generate', provider)
    problem = 'Một chiếc áo giảm giá 20% thì còn 120.000 đồng. Hỏi giá ban đầu của chiếc áo là bao nhiêu?'
    lines = [f'Giá sau giảm {verb} 100% - 20% = 80% giá ban đầu.',
             'Giá ban đầu là: 120.000 : 80 × 100 = 150.000 (đồng).', 'Đáp số: 150.000 đồng.']
    correct = await work_review.review_work(confirmed_work(problem, '\n'.join(lines)))
    assert correct.status == 'CORRECT' and correct.complete and correct.arithmeticVerified
    assert [row.sourceText for row in correct.rows] == lines
    provider.assert_not_awaited()


def test_later_vnd_row_can_reuse_the_previous_grouped_result():
    problem = 'Giá ban đầu là 250.000 đồng. Món hàng tăng giá 12%, sau đó giảm giá 15%. Hỏi giá sau hai lần thay đổi?'
    rows = work_review._local_rows(['250.000 × 1,12 = 280.000 đồng', '280.000 × 0,85 = 238.000 đồng',
                                   'Đáp số: 238.000 đồng'], problem)
    assert all(row.status == 'OK' for row in rows)


@pytest.mark.asyncio
@pytest.mark.parametrize(('problem', 'notation'), [
    (DOG_GARDEN, 'labeled'),
    (DOG_GARDEN, 'bare'),
    (DOG_GARDEN, 'combined'),
    (DOG_GARDEN.replace('37,5 m, rộng', '37,5 m và rộng').replace(
        'chạy suốt chiều dài và chiều rộng, cắt nhau vuông góc ở giữa khu vườn',
        'cắt nhau vuông góc, một lối chạy hết chiều dài và một lối chạy hết chiều rộng'), 'bare'),
])
async def test_reported_garden_preserves_overlap_diagnosis(monkeypatch, problem, notation):
    provider = AsyncMock(side_effect=TutorUnavailable('busy'))
    monkeypatch.setattr(work_review, '_generate', provider)
    if notation == 'labeled':
        work = ('Diện tích vườn: 37,5 × 24,8 = 930 m².\n'
                'Diện tích hai lối đi: 37,5 × 1,2 + 24,8 × 1,2 = 74,76 m².\n'
                'Diện tích ao: 8,4 × 7,5 : 2 = 31,5 m².\n'
                'Diện tích còn lại: 930 − 74,76 − 31,5 = 823,74 m².\nĐáp số: 823,74 m².')
    elif notation == 'bare':
        work = '37,5 × 24,8 = 930\n45 + 29,76 = 74,76\n8,4 × 7,5 : 2 = 31,5\n930 − 74,76 − 31,5 = 823,74'
    else:
        work = '930 − (45 + 29,76) − 31,5 = 823,74 (m²).'
    result = await work_review.review_work(confirmed_work(problem, work))
    target = 0 if notation == 'combined' else 1
    assert result.status == 'NEEDS_REVISION' and '1,44' in result.rows[target].feedback
    provider.assert_not_awaited()


@pytest.mark.asyncio
async def test_garden_can_add_both_strips_before_subtracting_the_overlap(monkeypatch):
    provider = AsyncMock(side_effect=TutorUnavailable('busy'))
    monkeypatch.setattr(work_review, '_generate', provider)
    work = ('37,5 × 24,8 = 930 m²\n37,5 × 1,2 = 45 m²\n24,8 × 1,2 = 29,76 m²\n'
            '45 + 29,76 = 74,76 m²\n1,2 × 1,2 = 1,44 m²\n74,76 − 1,44 = 73,32 m²\n'
            '8,4 × 7,5 : 2 = 31,5 m²\n930 − 73,32 − 31,5 = 825,18 m²\nĐáp số: 825,18 m².')
    result = await work_review.review_work(confirmed_work(DOG_GARDEN, work))
    assert result.status == 'CORRECT' and result.complete
    provider.assert_not_awaited()

    partial = await work_review.review_work(confirmed_work(DOG_GARDEN, '45 + 29,76 = 74,76 m²'))
    assert partial.status == 'NEEDS_REVIEW' and partial.rows[0].status == 'OK'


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
TEXTBOOK_TWO_CARS = (
    'Quãng đường AB dài 276 km. Hai ô tô khởi hành cùng một lúc, một xe đi từ A đến B với vận tốc 42 km/giờ, '
    'một xe đi từ B đến A với vận tốc 50 km/giờ. Hỏi kể từ lúc bắt đầu đi, sau mấy giờ hai ô tô gặp nhau?'
)
ONLINE_TANK = (
    'Bể nước ngầm của một tòa nhà có 240 m³ nước. Người ta đang hút toàn bộ nước từ bể ra ngoài. '
    'Sau một thời gian, lượng nước trong bể giảm đi 15%. Hỏi trong bể còn lại bao nhiêu mét khối nước?'
)


@pytest.mark.asyncio
@pytest.mark.parametrize(('problem', 'answer', 'unit'), [
    (ONLINE_MEETING, '5/2', 'giờ'),
    (ONLINE_MEETING.replace('208,5', '166,8'), '2', 'giờ'),
    (TEXTBOOK_TWO_CARS, '3', 'giờ'),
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
    TEXTBOOK_TWO_CARS.replace('từ B đến A', 'từ A đến B'),
    TEXTBOOK_TWO_CARS.replace('cùng một lúc', 'lệch nhau 1 giờ'),
    DOG_TRAVEL.replace('về B', 'về C'),
    DOG_TRAVEL.replace('với vận tốc 36 km/giờ.', 'với vận tốc 36 km/giờ nhưng nghỉ 20 phút.'),
    DOG_RICE.replace('như nhau', 'khác nhau'),
])
def test_extra_conditions_never_use_a_source_only_shortcut(problem):
    assert lesson.exact_plan_for_source(problem) is None
