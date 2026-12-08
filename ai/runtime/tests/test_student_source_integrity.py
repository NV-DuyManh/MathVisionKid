
from unittest.mock import AsyncMock

import httpx
import pytest
from fastapi import FastAPI

from app.tutoring import lesson, work_review

CROSSING = (
    'Một mảnh đất hình chữ nhật dài 37,5 m, rộng 24,8 m. Hai lối đi vuông góc rộng 1,2 m, '
    'một lối chạy suốt chiều dài và một lối chạy suốt chiều rộng. '
    'Một ao hình tam giác nằm ngoài lối đi, đáy 8,4 m, cao 7,5 m. '
    'Tính diện tích đất còn lại để trồng cây.'
)
CROSSING_OCR = (
    'Bài 4. Một mảnh vườn hình chữ nhật có kích thước 37,5 × 24,8 m. '
    'Trong vườn có hai lối đi rộng 1,2 m cắt nhau, một lối chạy suốt chiều dài, một lối chạy suốt chiều rộng. '
    'Ao hình tam giác nằm ngoài hai lối đi, có đáy 8,4 m và chiều cao 7,5 m. '
    'Tính diện tích đất còn lại để trồng cây'
)
WELL_WITH_OCR_DIAGRAM = (
    '4 Một giếng nước có miệng giếng là một hình tròn bán kính 8 dm. Người ta xây thành giếng trên phần đất '
    'rộng 3 dm bao quanh miệng giếng (như hình dưới đây). Tính diện tích phần đất xây thành giếng đó.\n'
    'Hình vẽ hai hình tròn đồng tâm: hình tròn nhỏ bên trong màu xanh nhạt có bán kính 8 dm; '
    'vành khăn ở ngoài đại diện cho thành giếng rộng 3 dm.'
)
TRAVEL = (
    'Quãng đường AB dài 156 km. Xe A đi từ A lúc 7:10 với vận tốc 36 km/h. '
    'Xe B đi từ B về A lúc 8:00 với vận tốc 48 km/h. '
    'Hỏi hai xe gặp nhau lúc mấy giờ và cách A bao xa?'
)
TRAVEL_OCR = (
    'Bài 3. Quãng đường A–B dài 156 km. Xe A xuất phát từ A lúc 7 : 10, với vận tốc 36 km / giờ. '
    'Xe B đi từ B đến A lúc 8 giờ, với vận tốc 48 km/giờ. Hỏi hai xe gặp nhau lúc mấy giờ và cách A bao xa'
)
SIMULTANEOUS_TRAVEL = (
    'Hai thành phố cách nhau 205 km. Một xe máy rời A và đi về B với vận tốc 38 km/giờ. '
    'Cùng lúc đó, một ô tô rời B về A với vận tốc 44 km/giờ. Hai xe gặp nhau sau bao nhiêu giờ?'
)
PURSUIT = (
    'Một xe đạp chạy từ A về B với vận tốc 12 km/giờ. '
    'Ba giờ sau, một xe máy cũng xuất phát từ A với vận tốc 36 km/giờ. '
    'Tính từ lúc xe máy khởi hành, bao lâu thì xe máy đuổi kịp xe đạp?'
)
TANK = (
    'Một bể đang chứa một lượng nước. Buổi sáng lấy ra 2/7 lượng nước ban đầu. '
    'Buổi chiều lấy ra 3/5 lượng nước còn lại sau buổi sáng. Trong bể còn 48 lít. '
    'Hỏi lúc đầu bể có bao nhiêu lít nước?'
)


@pytest.mark.parametrize('keep_punctuation', [True, False], ids=['printed', 'ocr-without-final-punctuation'])
@pytest.mark.parametrize(('problem', 'values'), [
    ('Theo kế hoạch, năm vừa qua một xưởng phải sản xuất 3000 chiếc xe đạp. '
     'Đến hết năm xưởng đó đã sản xuất được 3510 chiếc. Hỏi : '
     'a) Đến hết năm, xưởng đó đã thực hiện được bao nhiêu phần trăm kế hoạch cả năm ? '
     'b) Đến hết năm, xưởng đó đã thực hiện vượt mức kế hoạch bao nhiêu phần trăm ?', [('117', '%'), ('17', '%')]),
    ('5. Giải bài toán sau :\nMột mảnh vườn hình chữ nhật có chiều dài 20m và chiều rộng 15m. '
     'Người ta dành 25% diện tích mảnh vườn để trồng rau muống, 10% diện tích để trồng rau cải. '
     'Tính diện tích phần đất trồng rau muống, diện tích phần đất trồng rau cải.', [('75', 'm²'), ('30', 'm²')]),
    ('3 Một thửa ruộng dạng hình thang có độ dài hai đáy là 56 m và 34 m, chiều cao là 20 m. '
     'Người ta thu hoạch trên thửa ruộng đó, cứ 100 m² thu được 70 kg thóc. '
     'Hỏi trên cả thửa ruộng đó người ta thu được bao nhiêu tấn thóc?', [('63/100', 'tấn')]),
    ('Một giếng nước có miệng giếng là một hình tròn bán kính 8 dm. Người ta xây thành giếng trên phần đất '
     'rộng 3 dm bao quanh miệng giếng (như hình dưới đây). Tính diện tích phần đất xây thành giếng đó.', [('8949/50', 'dm²')]),
    (WELL_WITH_OCR_DIAGRAM, [('8949/50', 'dm²')]),
    ('Bài 152 : Một ca nô xuôi dòng từ A đến B hết 5 giờ và ngược dòng từ B về A hết 6 giờ. '
     'Tính khoảng cách AB biết vận tốc dòng nước là 3 km/giờ.', [('180', 'km')]),
    ('4. Bác Năm thu hoạch được 1 tấn 250 kg cam. Số cam đó được chia thành cam loại I và cam loại II. '
     'Biết rằng số cam loại I chiếm (3)/(10) tổng số cam thu hoạch. '
     'Tính số ki-lô-gam cam mỗi loại.', [('375', 'kg'), ('875', 'kg')]),
])
def test_confirmed_public_hard_exercises_calculate_every_requested_answer(problem, values, keep_punctuation):
    if not keep_punctuation:
        problem = problem.rstrip(' .?')
    request = lesson.LessonRequest(owner='hard-photo-source', problemText=problem, problemConfirmed=True)
    exact = lesson.exact_plan_for_source(problem)
    assert exact is not None
    plan = lesson.Plan.model_validate(exact)
    lesson.validate_plan(plan, request, lesson.formula_constants(problem))
    answers = []
    for step in plan.steps:
        answers.append(str(lesson.calculate_exact(lesson.expression_at(step, answers))))
    indices = plan.finalAnswerSteps or (plan.finalAnswerStep,)
    assert [(answers[index], plan.steps[index].unit) for index in indices] == values


@pytest.mark.parametrize('diagram', [
    'bán kính 9 dm;',
    'bán kính 8 cm;',
    'bán kính 8 dm; thêm lối đi rộng 1 dm;',
])
def test_well_does_not_use_conflicting_ocr_diagram(diagram):
    assert lesson.exact_plan_for_source(WELL_WITH_OCR_DIAGRAM.replace('bán kính 8 dm;', diagram)) is None


@pytest.mark.asyncio
@pytest.mark.parametrize('keep_punctuation', [True, False], ids=['printed', 'ocr-without-final-punctuation'])
@pytest.mark.parametrize(('problem', 'answers', 'conclusion'), [
    ('Bài 152 : Một ca nô xuôi dòng từ A đến B hết 5 giờ và ngược dòng từ B về A hết 6 giờ. '
     'Tính khoảng cách AB biết vận tốc dòng nước là 3 km/giờ.',
     ['1', '30', '180'], '180 km'),
    ('Lúc đầu cửa hàng có 500 hộp sữa bột. Cửa hàng đã bán được 150 hộp sữa bột đó. '
     'Hỏi tỉ số phần trăm của số hộp sữa đã bán được và số hộp sữa cửa hàng có lúc đầu là bao nhiêu ?',
     ['30'], '30%'),
    ('Một cửa hàng có 500 hộp sữa bột. Cửa hàng đã bán được 150 hộp. '
     'Hỏi cửa hàng đã bán bao nhiêu phần trăm số hộp sữa có lúc đầu?',
     ['30'], '30%'),
    ('Một thửa ruộng hình thang có hai đáy là 56 m và 34 m, chiều cao 20 m. '
     'Cứ 100 m² thu được 70 kg thóc. Hỏi trên cả thửa ruộng thu được bao nhiêu tấn thóc?',
     ['900', '630', '0,63'], '0,63 tấn'),
    ('Một bút bi giá 4 500 đồng, một quyển vở giá 7 000 đồng. Nam mua 2 bút bi và 7 quyển vở. '
     'Nam đưa cho cô bán hàng tờ tiền 100 000 đồng. Hỏi cô bán hàng trả lại Nam bao nhiêu tiền?',
     ['9000', '49000', '42000'], '42.000 đồng'),
    ('Một sân vận động được xây dựng trên mảnh đất tạo bởi một hình chữ nhật và hai nửa hình tròn '
     'có kích thước như hình bên. Diện tích mảnh đất đó là bao nhiêu mét vuông? '
     'Hai nửa hình tròn có bán kính 70 m. Khoảng cách giữa hai đường kính là 100 m.',
     ['14000', '15386', '29386'], '29.386 m²'),
    ('3 Số ?\nMột sân vận động được xây dựng trên mảnh đất tạo bởi một hình chữ nhật và hai nửa hình tròn '
     'có kích thước như hình bên. Diện tích mảnh đất đó là ? m².\n'
     'Số đo trên hình: bán kính 70 m, chiều dài hình chữ nhật 100 m.',
     ['14000', '15386', '29386'], '29.386 m²'),
    ('Số ?\nMột sân vận động được xây dựng trên mảnh đất tạo bởi một hình chữ nhật và hai nửa hình tròn '
     'có kích thước như hình bên. Diện tích mảnh đất đó là ? m².\n'
     'Số đo trên hình: bán kính 70 m, chiều dài hình chữ nhật 100 m.',
     ['14000', '15386', '29386'], '29.386 m²'),
])
async def test_confirmed_public_problems_finish_without_preparation_provider(
    monkeypatch, problem, answers, conclusion, keep_punctuation,
):
    if not keep_punctuation:
        problem = problem.rstrip(' .?')
    generate = AsyncMock(side_effect=lesson.TutorUnavailable('rate_limit', retry_after=60))
    monkeypatch.setattr(lesson, 'generate_plan', generate)
    request = lesson.LessonRequest(owner='public-preparation', problemText=problem, problemConfirmed=True,
                                  guidedUnderstanding=True, startWithReading=True)
    result = await lesson.start_lesson(request)
    session = lesson._sessions[result.sessionId]
    for step in session.plan.steps[:result.understandingSteps]:
        result = lesson.answer_lesson(lesson.TurnRequest(owner=request.owner, sessionId=result.sessionId,
                                                        revision=result.revision, answer=step.correctChoice))
    if session.preparation_task:
        await session.preparation_task
    result = lesson.lesson_preparation(lesson.PreparationRequest(owner=request.owner, sessionId=result.sessionId,
                                                                 revision=result.revision))
    assert result.status == 'READY'
    for value in answers:
        result = lesson.answer_lesson(lesson.TurnRequest(owner=request.owner, sessionId=result.sessionId,
                                                        revision=result.revision, answer=value))
    assert result.status == 'COMPLETE'
    assert ''.join(conclusion.replace('.', '').split()) in ''.join(result.conclusion.replace('.', '').split())
    generate.assert_not_called()

@pytest.mark.asyncio
@pytest.mark.parametrize('problem', [CROSSING, CROSSING_OCR], ids=['transcribed', 'ocr-variant'])
@pytest.mark.parametrize(('expression', 'answer', 'expected'), [
    ('930 − (45 + 29,76) − 31,5', '823,74', 'NEEDS_REVISION'),
    ('37,5 × 24,8 − (37,5 × 1,2 + 24,8 × 1,2 − 1,2 × 1,2) − 8,4 × 7,5 : 2',
     '825,18', 'CORRECT'),
])
async def test_triangular_pond_work_checked_against_the_problem(monkeypatch, expression, answer, expected, problem):
    provider = AsyncMock(side_effect=work_review.TutorUnavailable('busy'))
    monkeypatch.setattr(work_review, '_generate', provider)
    request = work_review.WorkReviewRequest(sourceId='source-integrity-sample',
        problemText=problem, workText=f'Diện tích đất còn lại: {expression} = {answer} (m²)\nĐáp số: {answer} m².',
        problemConfirmed=True, workConfirmed=True)
    result = await work_review.review_work(request)
    assert result.status == expected
    assert result.rows[0].rowKind == 'CALCULATION'
    if expected == 'NEEDS_REVISION':
        assert 'phần giao' in result.rows[0].feedback.lower()
    provider.assert_not_called()


def test_intersecting_paths_still_need_verified_placement():
    assert lesson.exact_plan_for_source(CROSSING_OCR.replace('nằm ngoài hai lối đi', 'nằm trong hai lối đi')) is None
    assert lesson.exact_plan_for_source(CROSSING_OCR.replace('một lối chạy suốt chiều rộng', 'một lối chưa rõ chiều dài')) is None


@pytest.mark.asyncio
@pytest.mark.parametrize(('source','expected'), [(TANK, '168'), (TANK.replace('48','56'), '196')])
async def test_sequential_removal_uses_remaining_water(monkeypatch, source, expected):
    generator=AsyncMock(side_effect=AssertionError('Complete exact problem should not call a provider'))
    monkeypatch.setattr(lesson, 'generate_plan', generator)
    request=lesson.LessonRequest(owner='source-integrity',problemText=source,problemConfirmed=True)
    plan=await lesson.checked_plan(request)
    values=[]
    for step in plan.steps:
        values.append(str(lesson.calculate_exact(lesson.expression_at(step, values))))
    assert values == ['5/7','2/5','2/7',expected]
    generator.assert_not_called()


@pytest.mark.asyncio
@pytest.mark.parametrize(('source', 'answers'), [
    (SIMULTANEOUS_TRAVEL, ['82', '2,5']),
    ('Hai thành phố cách nhau 205 km, một xe máy đi từ Thành phố A đến Thành phố B với vận tốc là 38 km/h. '
     'Một ô tô khởi hành cùng lúc với xe máy đi từ Thành phố B đến Thành phố A với vận tốc 44 km/h. '
     'Hỏi sau mấy giờ xe máy và ô tô gặp nhau ?', ['82', '2,5']),
    (PURSUIT, ['36', '24', '1,5']),
    ('Một người đi xe đạp từ A đến B với vận tốc 12km/giờ. Sau 3 giờ một xe máy cũng đi từ A đến B với vận tốc 36 km/giờ. '
     'Hỏi kể từ lúc xe máy bắt đầu đi, sau bao lâu xe máy đuổi kịp xe đạp', ['36', '24', '1,5']),
])
async def test_complete_motion_statement_opens_and_finishes_during_provider_rate_limit(monkeypatch, source, answers):
    monkeypatch.setattr('app.tutoring.catalog.load_plan', lambda request: None)
    monkeypatch.setattr('app.tutoring.catalog.save_plan', lambda *args: None)
    provider = AsyncMock(side_effect=lesson.TutorUnavailable('rate_limit', retry_after=60))
    monkeypatch.setattr(lesson, 'generate_plan', provider)
    request = lesson.LessonRequest(owner='motion-proof', problemText=source, problemConfirmed=True,
                                   guidedUnderstanding=True, startWithReading=True)
    result = await lesson.start_lesson(request)
    session = lesson._sessions[result.sessionId]
    for step in session.plan.steps[:result.understandingSteps]:
        result = lesson.answer_lesson(lesson.TurnRequest(owner=request.owner, sessionId=result.sessionId,
                                                        revision=result.revision, answer=step.correctChoice))
    if session.preparation_task:
        await session.preparation_task
    result = lesson.lesson_preparation(lesson.PreparationRequest(owner=request.owner, sessionId=result.sessionId,
                                                                 revision=result.revision))
    assert result.status == 'READY'
    for answer in answers:
        result = lesson.answer_lesson(lesson.TurnRequest(owner=request.owner, sessionId=result.sessionId,
                                                        revision=result.revision, answer=answer))
    assert result.status == 'COMPLETE'
    assert result.completed[-1].unit == 'giờ'
    provider.assert_not_called()


@pytest.mark.parametrize('source', [
    SIMULTANEOUS_TRAVEL.replace('rời B về A', 'rời A về B'),
    SIMULTANEOUS_TRAVEL.replace('Cùng lúc đó, ', ''),
    SIMULTANEOUS_TRAVEL.replace('44 km/giờ', '44 m/giờ'),
    PURSUIT.replace('36 km/giờ', '12 km/giờ'),
    PURSUIT.replace('Ba giờ sau, ', 'Ba giờ chiều, '),
    PURSUIT.replace('Tính từ lúc xe máy khởi hành', 'Tính từ lúc xe đạp khởi hành'),
    PURSUIT.replace('36 km/giờ.', '36 km/giờ rồi nghỉ 15 phút.'),
])
def test_motion_statement_without_grounded_relationships_does_not_get_an_exact_plan(source):
    assert lesson.exact_plan_for_source(source) is None


@pytest.mark.asyncio
@pytest.mark.parametrize('problem', [TRAVEL, TRAVEL.rstrip('?'), TRAVEL.replace('8:00', '8 giờ'), TRAVEL_OCR],
                         ids=['transcribed', 'missing-question-mark', 'whole-hour', 'ocr-variant'])
async def test_staggered_start_has_checked_meeting_time_and_location(monkeypatch, problem):
    generator=AsyncMock(side_effect=AssertionError('Complete exact problem should not call a provider'))
    monkeypatch.setattr(lesson, 'generate_plan', generator)
    request=lesson.LessonRequest(owner='source-integrity-travel',problemText=problem,problemConfirmed=True)
    plan=await lesson.checked_plan(request)
    math_answers=[]
    for step in plan.steps:
        math_answers.append(str(lesson.calculate_exact(lesson.expression_at(step,math_answers))))
    assert len(plan.steps)==6
    assert [(math_answers[index],plan.steps[index].unit) for index in plan.finalAnswerSteps] == [('570','phút'),('84','km')]
    generator.assert_not_called()


RICE = (
    'Một cửa hàng bán gạo trong 2 ngày bán được 10 kg gạo. '
    'Vậy hỏi trong 7 ngày thì cửa hàng đó bán được bao nhiêu kg gạo? '
    'Biết số kg gạo bán được mỗi ngày là như nhau.'
)


@pytest.mark.asyncio
@pytest.mark.parametrize(('work', 'expected'), [
    ('Số kg gạo mỗi ngày là:\n10 : 2 = 5 (kg)\nSố kg gạo trong 7 ngày là:\n5 × 7 = 35 (kg)', 'CORRECT'),
    ('Số kg gạo mỗi ngày là:\n10 : 2 = 6 (kg)\nSố kg gạo trong 7 ngày là:\n6 × 7 = 42 (kg)', 'NEEDS_REVISION'),
])
async def test_handwritten_rice_transcription_grades_against_the_question(work, expected):
    result = await work_review.review_work(work_review.WorkReviewRequest(sourceId='rice-transcription',
        problemText=RICE, workText=work, problemConfirmed=True, workConfirmed=True))
    assert result.status == expected
    if expected == 'NEEDS_REVISION':
        assert result.rows[1].status == 'FIX'


@pytest.mark.asyncio
@pytest.mark.parametrize('problem', [
    RICE,
    RICE.replace('hàng bán gạo', 'hàng gạo').replace('bao nhiêu kg', 'bao kg'),
    'Một cửa hàng gạo trong 2 ngày bán được 10 kg gạo. '
    'Hỏi trong 7 ngày, cửa hàng đó bán được bao nhiêu kg gạo? '
    'Biết số ki-lô-gam gạo bán mỗi ngày như nhau.',
])
async def test_handwritten_rice_problem_only(problem):
    request = lesson.LessonRequest(owner='rice-problem-only', problemText=problem, problemConfirmed=True)
    result = await lesson.start_lesson(request)
    assert result.status == 'READY'
    for answer in ('5', '35'):
        result = lesson.answer_lesson(lesson.TurnRequest(owner=request.owner, sessionId=result.sessionId,
            revision=result.revision, answer=answer))
    assert result.status == 'COMPLETE'
    assert '35 kg' in result.conclusion

@pytest.mark.asyncio
@pytest.mark.parametrize('run', range(3))
@pytest.mark.parametrize('problem', [TRAVEL, TRAVEL_OCR], ids=['transcribed', 'ocr-variant'])
async def test_staggered_trip_finishes_nine_steps_on_an_empty_catalog(monkeypatch, tmp_path, run, problem):
    from time import monotonic
    from uuid import uuid4
    from app.config import settings
    from app.tutoring import catalog

    monkeypatch.setattr(settings, 'lesson_catalog_enabled', True)
    monkeypatch.setattr(settings, 'lesson_catalog_path', str(tmp_path / 'catalog.sqlite3'))
    request = lesson.LessonRequest(owner=f'travel-fresh-{run}', problemText=problem, problemConfirmed=True,
        operationId=str(uuid4()), startWithReading=True, guidedUnderstanding=True)
    assert catalog.load_ready_plan(request) is None
    start = monotonic()
    result = await lesson.start_lesson(request)
    reading_elapsed = monotonic() - start
    assert result.understandingSteps == 3 and result.step.kind == 'UNDERSTAND'
    session = lesson._sessions[result.sessionId]
    for step in session.plan.steps[:result.understandingSteps]:
        assert step.kind == 'UNDERSTAND'
        result = lesson.answer_lesson(lesson.TurnRequest(owner=request.owner, sessionId=result.sessionId,
            revision=result.revision, answer=step.correctChoice))
    if session.preparation_task is not None:
        assert await session.preparation_task
    result = lesson.lesson_preparation(lesson.PreparationRequest(owner=request.owner,
        sessionId=result.sessionId, revision=result.revision))
    solve_elapsed = monotonic() - start
    assert not result.preparingMath and result.stepIndex == 3
    for answer in ('50', '30', '126', '90', '9:30', '84'):
        result = lesson.answer_lesson(lesson.TurnRequest(owner=request.owner, sessionId=result.sessionId,
            revision=result.revision, answer=answer))
    assert result.status == 'COMPLETE'
    assert result.stepIndex == 9
    assert result.conclusion == 'Đáp số: 9 giờ 30 phút; 84 km.'
    assert catalog.load_ready_plan(request) is not None
    print(f'fresh travel {run + 1}: understanding {reading_elapsed:.3f}s, math {solve_elapsed:.3f}s')


@pytest.mark.asyncio
@pytest.mark.parametrize(('problem', 'answer'), [
    ('Một con đà điểu khi cần có thể chạy được 5250 m trong 5 phút. Tính vận tốc chạy của đà điểu.', '1050'),
    ('Một con đà điểu khi cần có thể chạy được 4800 m trong 6 phút. Tính vận tốc chạy của đà điểu.', '800'),
    ('Một con đà điểu khi cần có thể chạy được 3600 m trong 4 phút. Tính vận tốc chạy của đà điểu.', '900'),
    ('Một con đà điểu khi cần có thể chạy được 6600 m trong 6 phút. Tính vận tốc chạy của đà điểu.', '1100'),
    ('Một con đà điểu khi cần có thể chạy được 4900 m trong 7 phút. Tính vận tốc chạy của đà điểu.', '700'),
    ('Tìm 15% của 320 kg.', '48'),
    ('Tìm 25% của 280 kg.', '70'),
    ('Tìm 40% của 150 kg.', '60'),
    ('Tìm 12% của 250 kg.', '30'),
    ('Tìm 75% của 96 kg.', '72'),
    ('Đổi 3 lít ra ml.', '3000'),
    ('Đổi 1,25 lít ra ml.', '1250'),
    ('Đổi 4500 ml ra lít.', '4,5'),
    ('Đổi 4 m³ ra dm³.', '4000'),
    ('Đổi 5800 cm³ ra dm³.', '5,8'),
])
async def test_distinct_runtime_regressions_for_motion_percent_and_volume(problem, answer, monkeypatch):
    from app.api import tutor
    from app.config import settings

    monkeypatch.setattr(settings, 'internal_api_key', 'synthetic-lesson-regression')
    monkeypatch.setattr(settings, 'groq_enabled', False)
    monkeypatch.setattr(settings, 'gemini_enabled', False)
    api = FastAPI()
    api.include_router(tutor.router)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=api), base_url='http://test',
                                 headers={'X-Internal-API-Key': settings.internal_api_key}) as client:
        opened = await client.post('/lesson', json={'owner': 'math-regression', 'problemText': problem, 'problemConfirmed': True})
        opened.raise_for_status()
        started = opened.json()
        answered = await client.post('/lesson/answer', json={'owner': 'math-regression', 'sessionId': started['sessionId'],
            'revision': started['revision'], 'answer': answer})
        answered.raise_for_status()
    result = answered.json()
    assert result['status'] == 'COMPLETE'
    assert result['completed'][-1]['answer']


@pytest.mark.asyncio
async def test_tank_work_checks_full_correct_solution_including_equivalent_fraction():
    source = TANK.replace('48', '56')
    result = await work_review.review_work(work_review.WorkReviewRequest(sourceId='tank-equivalent-01',
        problemText=source, workText='1 − 2/7 = 10/14\n1 − 3/5 = 2/5\n(10/14) × (2/5) = 2/7\n56 : (2/7) = 196 (lít)\nĐáp số: 196 lít.',
        problemConfirmed=True, workConfirmed=True))
    assert result.status == 'CORRECT'


@pytest.mark.asyncio
@pytest.mark.parametrize(('problem', 'expression', 'answer', 'expected'), [
    (CROSSING.replace('37,5','40').replace('24,8','25'),
     '40 × 25 − (40 × 1,2 + 25 × 1,2 − 1,2 × 1,2) − 8,4 × 7,5 : 2', '891,94', 'CORRECT'),
    (CROSSING.replace(', cao 7,5 m', ''),
     '930 − (45 + 29,76 − 1,44) − 31,5', '825,18', 'NEEDS_REVIEW'),
])
async def test_crossing_proof_uses_source_values_and_keeps_missing_geometry_uncertain(problem, expression, answer, expected):
    result = await work_review.review_work(work_review.WorkReviewRequest(sourceId='crossing-variant',
        problemText=problem, workText=f'Diện tích đất trồng cây: {expression} = {answer} (m²)\nĐáp số: {answer} m².',
        problemConfirmed=True, workConfirmed=True))
    assert result.status == expected

@pytest.mark.asyncio
async def test_verified_problem_opens_with_all_cloud_preparation_slots_busy(monkeypatch, tmp_path):
    from collections import OrderedDict
    from uuid import uuid4

    from app.config import settings

    monkeypatch.setattr(settings, 'lesson_catalog_enabled', True)
    monkeypatch.setattr(settings, 'lesson_catalog_path', str(tmp_path / 'catalog.sqlite3'))
    monkeypatch.setattr(lesson, '_sessions', OrderedDict())
    monkeypatch.setattr(lesson, 'MAX_ACTIVE_PREPARATIONS', 0)
    request = lesson.LessonRequest(owner='travel-busy', problemText=TRAVEL, problemConfirmed=True,
        operationId=str(uuid4()), startWithReading=True, guidedUnderstanding=True)
    result = await lesson.start_lesson(request)
    assert result.step.kind == 'UNDERSTAND'
    assert result.understandingSteps == 3
    assert not result.preparingMath

@pytest.mark.asyncio
@pytest.mark.parametrize('source', [
    TRAVEL.replace('7:10','7 giờ 10 phút').replace('8:00','8 giờ'),
    TRAVEL.replace('Xe A đi từ A','Xe A xuất phát từ A đến B').replace('Xe B đi từ B về A','Xe B xuất phát từ B đến A'),
    TRAVEL.replace('giờ và cách A', 'giờ? Chỗ gặp cách A'),
])
async def test_staggered_travel_keeps_both_results_after_common_rewording(source):
    request = lesson.LessonRequest(owner='travel-reworded', problemText=source, problemConfirmed=True)
    plan = await lesson.checked_plan(request)
    values = []
    for step in plan.steps:
        values.append(str(lesson.calculate_exact(lesson.expression_at(step, values))))
    assert [values[index] for index in plan.finalAnswerSteps] == ['570', '84']
