"""Worksheet regressions: exact first-request solutions without provider calls."""
import asyncio
from unittest.mock import AsyncMock
from fractions import Fraction
from uuid import uuid4
import pytest

from app.tutoring import lesson


@pytest.mark.parametrize('source, answers, unit', [
    ('Bài 12 : Đoạn thẳng AB dài 63 mm , đoạn thẳng CD ngắn hơn đoạn thẳng AB 17 mm . '
     'Hỏi đoạn thẳng CD dài bao nhiêu mm ?', [46], 'mm'),
    ('Lan có 9 viên bi, An có nhiều hơn Lan 5 viên bi. Hỏi An có mấy viên bi?', [14], 'viên bi'),
    ('Câu 3. Bác An mua 4 kg lê hết 80 000 đồng. Hỏi chị mua 3 kg lê cùng loại và 1 kg táo '
     'giá 26 000 đồng thì hết bao nhiêu tiền? (1 điểm)', [20000, 60000, 86000], 'đồng'),
    ('Bài 8 Chị Mai và cô Lan cùng vào siêu thị. Chị Mai mua 6 kg xoài hết 180 000 đồng. '
     'Cô Lan mua 4 kg xoài cùng loại với chị Mai. Hỏi số tiền chị Mai phải trả nhiều hơn cô Lan '
     'bao nhiêu nghìn đồng?', [30000, 120000, 60000, 60], 'nghìn đồng'),
])
def test_comparison_and_unit_prices_use_confirmed_quantities(source, answers, unit):
    plan = lesson.Plan.model_validate(lesson.exact_plan_for_source(source))
    request = lesson.LessonRequest(owner='public-problem', problemText=source, problemConfirmed=True)
    lesson.validate_plan(plan, request, lesson.formula_constants(source))
    actual = []
    for step in plan.steps:
        actual.append(str(lesson.calculate_exact(lesson.expression_at(step, actual))))
    assert actual == list(map(str, answers))
    assert plan.steps[-1].unit == unit
    assert not lesson.source_understanding(source)[0].correctChoice.startswith(('Câu ', 'Bài '))
    assert lesson.exact_plan_for_source(source + ' Sau đó bớt đi 3.') is None


@pytest.mark.parametrize('source', [
    'Lan có 9 viên bi, An có nhiều hơn Lan 5 viên bi. Hỏi Lan có mấy viên bi?',
    'Đoạn thẳng AB dài 63 mm, đoạn thẳng CD ngắn hơn đoạn thẳng AB 17 cm. Hỏi đoạn thẳng CD dài bao nhiêu mm?',
    'Đoạn thẳng AB dài 63 mm, đoạn thẳng BA ngắn hơn đoạn thẳng AB 17 mm. Hỏi đoạn thẳng BA dài bao nhiêu mm?',
    'Mẹ mua 4 kg lê hết 80 000 đồng. Hỏi chị mua 3 kg táo cùng loại và 1 kg lê giá 26 000 đồng thì hết bao nhiêu tiền?',
])
def test_ambiguous_quantity_or_changed_subject_needs_separate_review(source):
    from app.tutoring.applied_tasks import verified_plan
    assert verified_plan(source) is None


def test_blank_working_rows_and_explicit_mcq_instruction_do_not_require_cloud():
    from app.tutoring.short_math import verified_plan
    source = 'Câu 2. Tính bằng cách thuận tiện:\n724×63+724×37-4500 =\n=\n=……'
    raw = verified_plan(source)
    assert raw is not None
    plan = lesson.Plan.model_validate(raw)
    lesson.validate_plan(plan,lesson.LessonRequest(owner='layout',problemText=source,problemConfirmed=True),lesson.formula_constants(source))
    assert lesson.calculate_exact(plan.steps[0].expression) == 67900
    assert verified_plan(source + '\nSau đó cộng thêm 5.') is None
    mcq = ('Câu 1: Khoanh vào chữ cái trước câu trả lời đúng.\n'
        'Hai mươi bốn đơn vị, một phần mười, tám phần trăm được viết là:\nA. 24,18\nB. 24,108\nC. 24,018\nD. 24,0108')
    assert verified_plan(mcq)['steps'][0]['correctChoice'] == '24,18'
from app.tutoring.short_math import verified_plan
from _lesson_test_data import step, mock_generation


@pytest.mark.parametrize('source, answer', [
    ('2 + 2 =', '4'),
    ('2+2=', '4'),
    ('23 + 16', '39'),
    ('Tính: 8 × 7', '56'),
    ('9,5 − 3,2 = ?', '6.3'),
    ('2 nhân 3 bằng mấy?', '6'),
    ('Hai nhân ba bằng mấy?', '6'),
    ('Mười hai chia cho ba bằng bao nhiêu?', '4'),
    ('Chín trừ đi bốn còn mấy?', '5'),
    ('Mười chia cho hai được bao nhiêu?', '5'),
    ('Bảy cộng với tám bằng bao nhiêu?', '15'),
    ('2nhân3 bằng mấy?', '6'),
    ('Tính hai nhân bảy.', '14'),
    ('Một cộng một bằng bao nhiêu?', '2'),
    ('Một + một = ?', '2'),
    ('2 nhân 3 = ?', '6'),
    ('1 + 1 bằng bao nhiêu?', '2'),
    ('Hai cộng 3 bằng ?', '5'),
    ('Tính: 2,5 cộng một phẩy năm = ?', '4'),
    ('Ba phẩy không năm − 1,05 bằng mấy?', '2'),
    ('Một phẩy hai mươi lăm cộng 0,75 = ?', '2'),
    ('Hai mươi mốt cộng bốn = …', '25'),
    ('Mười 1 + 23 + ba trăm 3 mươi 3 bằng bao nhiêu?', '367'),
    ('mười 1 + 23 + ba trăm 3 mươi 3 bằng bao nhiêu', '367'),
    ('mười 1 + ba trăm 3 mươi 3 = ?', '344'),
    ('ba trăm 3 mươi 3 + mười 1 + 23 + bốn bằng ?', '371'),
    ('một cộng hai nhân ba bằng bao nhiêu?', '7'),
    ('Hai mươi chia cho 2 nhân 3 bằng ?', '30'),
    ('2 phẩy 5 + một phẩy năm + 3,25 = ?', '7.25'),
    ('ba trăm linh 3 trừ mười 1 bằng bao nhiêu?', '292'),
    ('ba trăm hai mươi 1 + 23 = ?', '344'),
    ('2 cộng 3 cộng 4 = ?', '9'),
    ('hai cộng ba cộng bốn cộng năm = ?', '14'),
])
@pytest.mark.asyncio
async def test_standalone_calculation_opens_and_grades_without_cloud(monkeypatch, source, answer):
    from app.tutoring import catalog
    monkeypatch.setattr(catalog, 'load_ready_plan', lambda _: None)
    monkeypatch.setattr(catalog, 'save_plan', lambda *_: None)
    provider = AsyncMock(side_effect=AssertionError('Expected exact arithmetic'))
    monkeypatch.setattr(lesson, 'generate_plan', provider)
    owner = str(uuid4())
    request = lesson.LessonRequest(owner=owner, problemText=source, problemConfirmed=True,
                                   guidedUnderstanding=True, startWithReading=True, operationId=str(uuid4()))
    started = await lesson.start_lesson(request)
    assert started.step.kind == 'MATH'
    assert started.understandingSteps == 0
    hint = lesson.answer_lesson(lesson.TurnRequest(owner=owner, sessionId=started.sessionId,
                                                   revision=started.revision, answer='', hint=True))
    assert hint.status == 'HINT'
    assert hint.feedback and 'Đáp số' not in hint.feedback
    assert hint.revision == started.revision
    wrong = lesson.answer_lesson(lesson.TurnRequest(owner=owner, sessionId=started.sessionId,
                                                    revision=hint.revision, answer='999'))
    assert wrong.status == 'TRY_AGAIN'
    complete = lesson.answer_lesson(lesson.TurnRequest(owner=owner, sessionId=started.sessionId,
                                                       revision=wrong.revision, answer=answer))
    assert complete.status == 'COMPLETE'
    assert Fraction(complete.completed[-1].answer.replace(',', '.')) == Fraction(answer)
    provider.assert_not_awaited()


def test_spoken_calculation_requires_the_whole_original_question():
    from app.tutoring.short_math import is_open_binary_calculation, spoken_calculation
    assert spoken_calculation('Hai nhân ba bằng mấy? Sau đó cộng thêm một.') is None
    assert spoken_calculation('Hai nhân [?] bằng mấy?') is None
    assert spoken_calculation('Một + [?] = ?') is None
    assert spoken_calculation('Hai cộng ba bằng năm') is None
    assert spoken_calculation('Một cộng một = 2') is None
    assert spoken_calculation('Một cộng một = ? Sau đó bớt đi hai.') is None
    assert not is_open_binary_calculation('2 + 2 = 5')
    assert not is_open_binary_calculation('1/2')
    assert not is_open_binary_calculation('2 + 3 × 4')


@pytest.mark.parametrize(('source', 'answers'), [
    ('Có 18 con gà và 5 con vịt. Hỏi cả gà và vịt có bao nhiêu con?', ['23']),
    ('Một lớp học có 35 học sinh, trong đó có 3/5 số học sinh được xếp loại khá. '
     'Tính số học sinh xếp loại khá của lớp học đó.', ['21']),
    ('Một con đà điểu khi cần có thể chạy được 5250 m trong 5 phút. Tính vận tốc chạy của đà điểu.', ['1050']),
    ('Hình tam giác có độ dài đáy là 10 m và chiều cao là 7 m. Tính diện tích tam giác.', ['35']),
    ('Sáu bạn đi đến trường mỗi ngày với các quãng đường lần lượt là 1,5 km; 2 km; 2,4 km; 3 km; 2,1 km và 4 km. '
     'Hỏi trung bình mỗi bạn đi bao nhiêu ki-lô-mét đến trường mỗi ngày?', ['5/2']),
    ('Lan mua bốn món với ba giá đã biết là 2,30 bảng, 1,20 bảng và 1,80 bảng. Món còn lại là sữa. '
     'Lan đưa 10 bảng và nhận lại 2,70 bảng. Hỏi giá của sữa là bao nhiêu bảng?', ['73/10', '53/10', '2']),
    ('Cô Mai có 58 hạt giống để gieo vào các khay. Mỗi khay chứa tối đa 8 hạt. Cô xếp đủ 8 hạt vào mỗi khay '
     'trước khi dùng khay tiếp theo, nên khay cuối không đầy. Hỏi phần đã lấp đầy của khay cuối chiếm bao nhiêu phần của khay đó?', ['1/4']),
    ('Một lớp bầu lớp trưởng. 2/3 số học sinh bầu cho An. 9 học sinh còn lại bầu cho Bình. '
     'Hỏi lớp có bao nhiêu học sinh?', ['1/3', '27']),
    ('Một hội trường có 220 ghế. Lúc 18 giờ có 160 ghế đã có người ngồi. Lúc 20 giờ còn 15 ghế trống. '
     'Hỏi từ 18 giờ đến 20 giờ có thêm bao nhiêu ghế được lấp đầy?', ['205', '45']),
])
@pytest.mark.asyncio
async def test_official_word_problem_patterns_solve_locally_and_keep_the_full_source(source, answers, monkeypatch):
    provider = AsyncMock(side_effect=AssertionError('This complete pattern has an exact solution'))
    monkeypatch.setattr(lesson, 'generate_plan', provider)
    request = lesson.LessonRequest(owner=str(uuid4()), problemText=source, problemConfirmed=True)
    plan = await lesson.checked_plan(request)
    actual = []
    for item in plan.steps:
        actual.append(str(Fraction(item.correctChoice)) if item.choices else
                      str(lesson.calculate_exact(lesson.expression_at(item, actual))))
    assert actual == answers
    guided = await lesson.reviewed_plan(request, lesson.source_understanding(source))
    assert [item.kind for item in guided.steps[:3]] == ['UNDERSTAND'] * 3
    assert len(guided.steps) == 3 + len(answers)
    assert verified_plan(source + ' Hỏi còn mấy cái?') is None
    provider.assert_not_awaited()


@pytest.mark.asyncio
async def test_warehouse_ratio_checks_both_warehouses_and_the_total(monkeypatch):
    source = ('Hai kho gạo, kho thứ nhất nhiều hơn kho thứ hai 90 tấn. Biết 3/7 số gạo kho thứ nhất bằng '
              '3/4 số gạo kho thứ hai. a) Tính số gạo mỗi kho. b) Tính tổng số gạo của hai kho.')
    provider = AsyncMock(side_effect=AssertionError('The ratio and difference determine both amounts'))
    monkeypatch.setattr(lesson, 'generate_plan', provider)
    plan = await lesson.checked_plan(lesson.LessonRequest(owner=str(uuid4()), problemText=source, problemConfirmed=True))
    values = []
    for step in plan.steps:
        values.append(str(lesson.calculate_exact(lesson.expression_at(step, values))))
    assert [values[index] for index in plan.finalAnswerSteps] == ['210', '120', '330']
    assert verified_plan(source.replace('nhiều hơn', 'ít hơn')) is None
    provider.assert_not_awaited()


@pytest.mark.asyncio
async def test_money_lesson_keeps_decimal_display_and_exact_step_dependencies():
    source = ('Lan mua bốn món với ba giá đã biết là 1,10 bảng, 0,90 bảng và 1,50 bảng. Món còn lại là sữa. '
              'Lan đưa 10 bảng và nhận lại 4 bảng. Hỏi giá của sữa là bao nhiêu bảng?')
    request = lesson.LessonRequest(owner=str(uuid4()), problemText=source, problemConfirmed=True)
    opened = await lesson.start_lesson(request)
    result = opened
    try:
        for answer in ('6', '3,50', '2,50'):
            result = lesson.answer_lesson(lesson.TurnRequest(
                owner=request.owner, sessionId=opened.sessionId, revision=result.revision, answer=answer))
        assert result.status == 'COMPLETE'
        assert result.completed[-1].answer == '2,50'
        assert result.completed[-1].expression == '6,00 − 3,50'
        assert result.conclusion == 'Đáp số: 2,50 bảng.'
    finally:
        lesson._sessions.pop(opened.sessionId, None)


UNIT_WORKSHEET = (
    'Câu 1. Điền số thích hợp vào chỗ trống:\n'
    'a) 18 m 36 cm = ................ m\n'
    'b) 7 m² 4 dm² = ................ m²\n'
    'c) 6 tấn 58 kg = ................ tấn\n'
    'd) 4 200 ml = ................ l'
)


@pytest.mark.asyncio
async def test_standalone_time_conversion_keeps_units_and_checks_the_compound_value(monkeypatch):
    provider = AsyncMock(side_effect=AssertionError('This conversion has an exact solution'))
    monkeypatch.setattr(lesson, 'generate_plan', provider)
    source = 'Đổi 2 phút 15 giây ra giây.'
    request = lesson.LessonRequest(owner=str(uuid4()), problemText=source, problemConfirmed=True)
    result = await lesson.start_lesson(request)
    try:
        assert result.status == 'READY'
        assert result.step.title == 'Đổi sang giây'
        assert result.step.unit == 'giây'
        assert '135' not in result.step.explanation
        rejected = lesson.answer_lesson(lesson.TurnRequest(
            owner=request.owner, sessionId=result.sessionId, revision=result.revision, answer='120'))
        assert rejected.status == 'TRY_AGAIN'
        complete = lesson.answer_lesson(lesson.TurnRequest(
            owner=request.owner, sessionId=result.sessionId, revision=rejected.revision, answer='135'))
        assert complete.status == 'COMPLETE'
        assert complete.conclusion == 'Đáp số: 135 giây.'
        assert lesson.calculate_exact(complete.completed[0].expression) == 135
        provider.assert_not_awaited()
    finally:
        lesson._sessions.pop(result.sessionId, None)


@pytest.mark.parametrize('source', [
    'Đổi 2 phút 15 giây ra kg.',
    'Đổi 2 phút 15 giây ra giây. Rồi cộng thêm 4 giây.',
])
def test_standalone_conversion_does_not_ignore_unmatched_requirements(source):
    assert verified_plan(source) is None


@pytest.mark.asyncio
@pytest.mark.parametrize('source', [
    UNIT_WORKSHEET,
    UNIT_WORKSHEET.replace('\n', ' ').replace('²', '^2').replace('................', '…')
        .replace('4 200 ml', '4\u202f200 mL'),
    '\n'.join(UNIT_WORKSHEET.splitlines()[index] for index in (0, 1, 3, 2, 4)),
])
async def test_unit_worksheet_teaches_and_checks_all_four_parts(source, monkeypatch):
    monkeypatch.setattr('app.tutoring.catalog.load_plan', lambda _: None)
    monkeypatch.setattr('app.tutoring.catalog.save_plan', lambda *args: None)
    provider = AsyncMock(side_effect=lesson.TutorUnavailable('validation'))
    monkeypatch.setattr(lesson, 'generate_plan', provider)
    request = lesson.LessonRequest(owner='unit-worksheet', problemText=source, problemConfirmed=True,
                                   guidedUnderstanding=True, startWithReading=True)
    result = await lesson.start_lesson(request)
    assert not result.preparingMath and len(result.outline) == 4
    for label, answer, unit in zip('abcd', ('18,36', '7,04', '6,058', '4,2'), ('m', 'm²', 'tấn', 'l')):
        assert result.step.title.startswith(f'Ý {label}')
        assert result.step.unit == unit and not result.step.choices
        assert result.step.answerFormat == 'DECIMAL'
        assert 'chỗ trống' in result.step.explanation or 'Đổi đơn vị' in result.step.explanation
        assert answer not in result.step.explanation and not result.step.expression
        assert not result.conclusion
        turn = dict(owner=request.owner, sessionId=result.sessionId, revision=result.revision)
        hint = lesson.answer_lesson(lesson.TurnRequest(**turn, answer='', hint=True))
        assert 'đơn vị' in hint.feedback and not hint.step.expression
        hint = lesson.answer_lesson(lesson.TurnRequest(**turn, answer='', hint=True))
        assert hint.step.expression and answer not in hint.feedback
        wrong = lesson.answer_lesson(lesson.TurnRequest(**turn, answer='999'))
        assert wrong.status == 'TRY_AGAIN' and wrong.revision == result.revision
        result = lesson.answer_lesson(lesson.TurnRequest(**turn, answer=answer))
        assert result.completed[-1].answer == answer
    assert result.status == 'COMPLETE' and len(result.completed) == 4
    assert not result.conclusion
    provider.assert_not_awaited()


@pytest.mark.parametrize('source', [
    UNIT_WORKSHEET.replace('ml =', 'kg ='),
    UNIT_WORKSHEET.replace('b)', 'a)'),
    UNIT_WORKSHEET + '\nSau đó cộng bốn kết quả.',
    UNIT_WORKSHEET.replace('6 tấn 58 kg', '6 tấn [?] kg'),
])
def test_unit_worksheet_does_not_skip_unverified_parts(source):
    assert verified_plan(source) is None


def test_unit_worksheet_cannot_turn_only_its_last_part_into_the_answer_key():
    from app.tutoring.quiz_variants import checked_exact, proof
    with pytest.raises(ValueError, match='single requested result'):
        proof(checked_exact(UNIT_WORKSHEET))


@pytest.mark.asyncio
@pytest.mark.parametrize('label,answer', [('a', '18,36'), ('b', '7,04'), ('c', '6,058'), ('d', '4,2')])
async def test_selected_unit_worksheet_part_is_a_standalone_lesson(label, answer, monkeypatch):
    monkeypatch.setattr('app.tutoring.catalog.load_plan', lambda _: None)
    monkeypatch.setattr('app.tutoring.catalog.save_plan', lambda *args: None)
    provider = AsyncMock(side_effect=AssertionError('Exact exercise must not call a provider'))
    monkeypatch.setattr(lesson, 'generate_plan', provider)
    result = await lesson.start_lesson(lesson.LessonRequest(owner='single-worksheet-part',
        problemText=UNIT_WORKSHEET, worksheetPart=label, problemConfirmed=True, guidedUnderstanding=True, startWithReading=True))
    assert len(result.outline) == 1 and result.step.title.startswith('Ý ' + label)
    assert result.step.answerFormat == 'DECIMAL'
    accepted = lesson.answer_lesson(lesson.TurnRequest(owner='single-worksheet-part',
        sessionId=result.sessionId, revision=0, answer=answer))
    assert accepted.status == 'COMPLETE' and accepted.completed[0].answer == answer
    provider.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize('source,label', [(UNIT_WORKSHEET, 'e'), ('Tính 1 + 1.', 'a')])
async def test_invalid_worksheet_selection_does_not_run_ordinary_lesson(source, label):
    request = lesson.LessonRequest(owner='invalid-worksheet-part', problemText=source, worksheetPart=label, problemConfirmed=True)
    with pytest.raises(ValueError, match='verified worksheet part'):
        await lesson.start_lesson(request)


CASES = [
    ('Câu 2. Tính giá trị của biểu thức. 1 (1)/(3) + (5)/(8) : (7)/(2)', '127/84'),
    ('Tính 5/8 ÷ 7/2', '5/28'),
    ('Tính 1/2 : 3/4 : 5/6', '4/5'),
    ('Tính 2 : 3/4 * 5', '40/3'),
    ('Tính -1/2 : 3/4', '-2/3'),
    ('Tính (1/2 + 3/4) : (5/6 - 1/3)', '5/2'),
    ('Tính 8/4/2', '1'),
    ('Tính 8/4/2 : 3/4', '4/3'),
    ('Bài 2 (2 điểm): Tính bằng cách thuận tiện nhất: 11,2+12,3+13,4-1,2-2,3-10,4', '23'),
    ('Câu 3. Viết số thập phân thích hợp vào chỗ chấm. 5 l 35 ml = ………… l', '5.035'),
    ('Câu 3. Viết số thập phân thích hợp vào chỗ chấm. 14 cm² 6 mm² = ………… cm²', '14.06'),
    ('Câu 3. Viết số thập phân thích hợp vào chỗ chấm. 382 mm² = ………… dm²', '0.0382'),
    ('1 + 1 = ?', '2'),
    ('Tìm 15% của 320 kg.', '48'),
    ('Tìm số trung bình cộng của 35; 25 và 42.', '34'),
    ('Tính: 7,5 + 9,86', '17.36'),
    ('Tính (12-3)*2 = ?', '18'),
    ('Tính 1/3 + 2/5', '11/15'),
    ('Tính 7,5 : 3', '2.5'),
    ('Câu 1. Cho các phân số sau 18/10; 32/500; 99/100; 51/1000. Có .... phân số thập phân. A. 1 B. 2 C. 3 D. 4', '3'),
    ('Câu 2. Số thập phân bằng với 0,85 là: A. 8,05 B. 0,850 C. 0,805 D. 0,580', '0,850'),
    ('Câu 3. Số thập phân “năm mươi lăm phẩy hai mươi hai” là: A. 55,202 B. 505,22 C. 505,202 D. 55,22', '55,22'),
    ('Câu 4. Điền vào chỗ chấm để: 1,7 km² = .... ha A. 170 B. 1700 C. 17 D. 17000', '170'),
    ('Câu 5. Hỗn số 2 5/100 chuyển thành phân số thập phân là: A. 7/100 B. 207/100 C. 250/100 D. 205/100', '205/100'),
    ('Câu 6. Kết quả của phép tính 17/25 + 32/15 là: A. 49/40 B. 211/75 C. 211/40 D. 49/75', '211/75'),
    ('Đổi 1,7 km² sang ha.', '170'),
    ('25 cm = ... m', '0.25'),
]


@pytest.mark.asyncio
@pytest.mark.parametrize('source, answer', CASES)
async def test_short_task_one_step_checked_without_provider(source, answer, monkeypatch):
    monkeypatch.setattr('app.tutoring.catalog.load_plan', lambda request: None)
    monkeypatch.setattr('app.tutoring.catalog.save_plan', lambda *args: None)
    provider = AsyncMock(side_effect=AssertionError('Exact exercise must not call a provider'))
    monkeypatch.setattr(lesson, 'generate_plan', provider)
    request = lesson.LessonRequest(owner='short-math-pupil', problemText=source, problemConfirmed=True,
                                  guidedUnderstanding=True, startWithReading=True)
    response = await lesson.start_lesson(request)
    assert response.understandingSteps == 0 and len(response.outline) == 1
    assert not response.preparingMath and response.step.kind == 'MATH'
    assert not response.conclusion
    # Wrong attempts stay on the same task and never reveal another task's answer.
    wrong = lesson.answer_lesson(lesson.TurnRequest(owner=request.owner, sessionId=response.sessionId, revision=0, answer='-999999'))
    assert wrong.status == 'TRY_AGAIN' and wrong.revision == 0
    result = lesson.answer_lesson(lesson.TurnRequest(owner=request.owner, sessionId=response.sessionId, revision=0, answer=answer))
    assert result.status == 'COMPLETE' and len(result.completed) == 1
    assert result.conclusion and result.completed[0].answer
    if source in {'Tính: 7,5 + 9,86', '25 cm = ... m', 'Tính 7,5 : 3'}:
        assert result.completed[0].answer == answer.replace('.', ',')
        assert result.conclusion.startswith('Đáp số: ' + answer.replace('.', ','))
    assert not provider.called


@pytest.mark.asyncio
async def test_divisor_fraction_is_not_split_and_previous_wrong_result_is_rejected(monkeypatch):
    source = 'Câu 2. Tính giá trị của biểu thức. 1 (1)/(3) + (5)/(8) : (7)/(2)'
    monkeypatch.setattr('app.tutoring.catalog.load_plan', lambda _: None)
    monkeypatch.setattr('app.tutoring.catalog.save_plan', lambda *args: None)
    monkeypatch.setattr(lesson, 'generate_plan', AsyncMock(side_effect=AssertionError('Exact proof required')))
    response = await lesson.start_lesson(lesson.LessonRequest(owner='fraction-division', problemText=source, problemConfirmed=True))
    wrong = lesson.answer_lesson(lesson.TurnRequest(owner='fraction-division', sessionId=response.sessionId,
                                                  revision=0, answer='463/336'))
    assert wrong.status == 'TRY_AGAIN' and not wrong.conclusion
    correct = lesson.answer_lesson(lesson.TurnRequest(owner='fraction-division', sessionId=response.sessionId,
                                                    revision=0, answer='127/84'))
    assert correct.status == 'COMPLETE'


def test_fraction_division_checks_original_mcq_options():
    source = 'Kết quả phép tính 5/8 : 7/2 là: A. 5/28 B. 5/112 C. 35/16 D. 7/2'
    assert verified_plan(source)['steps'][0]['correctChoice'] == '5/28'
    assert verified_plan(source.replace('5/28', '5/27')) is None


@pytest.mark.parametrize('source', [
    '1+1 = 3', '1+1 = 2', '1/0 = ?', '2**99 = ?',
    '1+1 = ? Câu 2: 3+4 = ?', 'Tính 1+1 nếu số đầu là số âm.',
    '1 m² = ... kg', '1,7 km² = ... ha. Sau đó cộng thêm 3 ha.',
    'Số thập phân bằng với 0,85 là: A. 0,850 B. 0,85 C. 8,5 D. 0,805',
    'Số thập phân bằng với 0,85 là: A. 0,8 B. 0,805 C. 8,5 D. 0,580',
    'Cho các phân số sau 1/0; 2/10. Có ... phân số thập phân. A. 1 B. 2 C. 3 D. 4',
    'Hỗn số 2 5/100 chuyển thành phân số thập phân là: A. 41/20 B. 207/100 C. 250/100 D. 7/100',
    'Hỗn số 2 5/100 chuyển thành phân số thập phân là: A. 205/100 B. 2050/1000 C. 250/100 D. 7/100',
    'Số thập phân “năm mươi lăm phẩy hai nhăm hai” là: A. 55,202 B. 505,22 C. 505,202 D. 55,22',
    '[?]+1=?',
])
def test_unsupported_or_inconsistent_source_keeps_independent_review(source):
    assert verified_plan(source) is None


def test_decimal_fraction_means_original_denominator_not_convertibility():
    source = 'Cho các phân số sau 1/2; 2/5; 1/10; 2/100. Có ... phân số thập phân. A. 1 B. 2 C. 3 D. 4'
    plan = verified_plan(source)
    assert plan['steps'][0]['correctChoice'] == '2'


def test_mixed_number_selects_decimal_fraction_form_even_if_reduced_value_matches():
    source = 'Hỗn số 2 5/100 chuyển thành phân số thập phân là: A. 41/20 B. 207/100 C. 250/100 D. 205/100'
    assert verified_plan(source)['steps'][0]['correctChoice'] == '205/100'


@pytest.mark.parametrize('reading, options, expected', [
    ('một phẩy không trăm linh năm', ['1,5', '1,005', '1,05', '1,0005'], '1,005'),
    ('một phẩy không trăm hai mươi hai', ['1,22', '1,0022', '1,022', '1,202'], '1,022'),
    ('một trăm phẩy không năm', ['100,5', '100,005', '100,05', '100,0005'], '100,05'),
    ('một phẩy không không năm', ['1,5', '1,005', '1,05', '1,0005'], '1,005'),
])
def test_fractional_reading_keeps_leading_zero_places(reading, options, expected):
    source = f'Số thập phân “{reading}” là: ' + ' '.join(f'{label}. {option}' for label, option in zip('ABCD', options))
    data = verified_plan(source)
    assert data is not None
    plan = lesson.Plan.model_validate(data)
    lesson.validate_plan(plan, lesson.LessonRequest(owner='reading-proof', problemText=source, problemConfirmed=True))
    assert plan.steps[0].correctChoice == expected


def test_empty_reading_is_unsupported_not_a_runtime_error():
    assert verified_plan('Số thập phân “   phẩy     ” là: A. 0,1 B. 0,2 C. 0,3 D. 0,4') is None


@pytest.mark.parametrize('source,expected', [
    ('Số thích hợp điền vào chỗ chấm 8 km² 5 ha = ... km² A. 8,5 B. 850 C. 8,05 D. 8,005', '8,05'),
    ('Số thập phân thích hợp viết vào chỗ chấm của 15l 78ml = ....... l là: A. 15,78 B. 157,8 C. 15,078 D. 1,578', '15,078'),
    ('Bài 1: (1 điểm) Điền số hoặc đơn vị thích vào chỗ chấm: 8 tấn 3 kg = …… tấn', '8003/1000'),
    ('Điền số hoặc đơn vị thích hợp vào chỗ chấm: 3 ha 26 m² = ………… ha', '15013/5000'),
])
def test_compound_measurement_keeps_the_full_instruction_and_checks_options(source, expected):
    plan = lesson.Plan.model_validate(verified_plan(source))
    lesson.validate_plan(plan, lesson.LessonRequest(owner='units', problemText=source, problemConfirmed=True), lesson.formula_constants(source))
    step = plan.steps[0]
    actual = step.correctChoice if step.choices else str(lesson.calculate_exact(step.expression))
    assert actual == expected


@pytest.mark.parametrize('source', [
    'Số thích hợp điền vào chỗ chấm 8 km² 5 ha = ... km² A. 8,05 B. 8,050 C. 8 D. 850',
    'Điền số hoặc đơn vị thích hợp vào chỗ chấm: 3 ha 26 kg = ………… ha',
    'Điền số hoặc đơn vị thích hợp vào chỗ chấm: 3 ha 26 m² = ………… ha rồi chia đôi.',
])
def test_compound_measurement_duplicate_choices_or_extra_conditions_are_not_proven(source):
    assert verified_plan(source) is None


@pytest.mark.parametrize('source,expected', [
    ('Câu 2: (1 điểm) Đúng ghi Đ, sai ghi S: 7 cm² 6 mm² = 7,06 cm²', 'Đúng'),
    ('Đúng ghi Đ, sai ghi S: 4 l 45 ml = 4,45 l', 'Sai'),
    ('Đúng ghi Đ, sai ghi S: 9,452 làm tròn đến hàng phần trăm là 9,46', 'Sai'),
    ('Đúng ghi Đ, sai ghi S: 45,905 làm tròn đến số tự nhiên gần nhất là 46', 'Đúng'),
    ('Đúng ghi Đ, sai ghi S: 9,455 làm tròn đến hàng phần trăm là 9,46', 'Đúng'),
    ('Dấu thích hợp điền vào chỗ chấm 2 km² 5ha ....... 2,5 km² là: A. > B. < C. = D. Không xác định được', '<'),
    ('Dấu thích hợp điền vào chỗ chấm 2 m 5cm ....... 2,05 m là: A. > B. < C. = D. Không xác định được', '='),
    ('Trong các số đo khối lượng: 5,14 tấn; 5 tấn 40kg; 5,05 tấn; 5,5tấn, số đo bé nhất là: A. 5,14 tấn B. 5 tấn 40 kg C. 5,05 tấn D. 5,5 tấn', '5 tấn 40 kg'),
])
@pytest.mark.asyncio
async def test_explicit_measurement_and_truth_tasks_never_start_a_provider(source, expected, monkeypatch):
    monkeypatch.setattr('app.tutoring.catalog.load_plan', lambda _: None)
    monkeypatch.setattr('app.tutoring.catalog.save_plan', lambda *args: None)
    monkeypatch.setattr(lesson, 'generate_plan', AsyncMock(side_effect=AssertionError('Exact proof required')))
    response = await lesson.start_lesson(lesson.LessonRequest(owner='units', problemText=source, problemConfirmed=True))
    assert response.step.choices and response.status == 'READY'
    if '4 l 45 ml' in source:
        assert not any('4,045' in paragraph for paragraph in response.step.guidance)
    wrong = next(choice for choice in response.step.choices if choice != expected)
    retry = lesson.answer_lesson(lesson.TurnRequest(owner='units', sessionId=response.sessionId, revision=response.revision, answer=wrong))
    assert retry.stepIndex == 0 and not retry.conclusion
    complete = lesson.answer_lesson(lesson.TurnRequest(owner='units', sessionId=response.sessionId, revision=retry.revision, answer=expected))
    assert complete.status == 'COMPLETE' and complete.completed[-1].answer == expected
    if '4 l 45 ml' in source:
        assert any('4,045 l' in paragraph for paragraph in complete.completed[-1].guidance)


@pytest.mark.parametrize('source', [
    '7 cm² 6 mm² = 7,06 cm²',  # A printed equation alone is not a true/false task.
    'Đúng ghi Đ, sai ghi S: 7 cm² 6 kg = 7,06 cm²',
    'Đúng ghi Đ, sai ghi S: 9,452 làm tròn là 9,46',
    'Đúng ghi Đ, sai ghi S: 9,452 làm tròn đến hàng phần trăm là 9,46 rồi cộng 1.',
    'Dấu thích hợp điền vào chỗ chấm 2 km² 5ha ....... 2,5 kg là: A. > B. < C. = D. Không xác định được',
    'Trong các số đo khối lượng: 5,14 tấn; 5 tấn 40kg; 5,05 tấn; 5,5tấn, số đo bé nhất là: A. 1 kg B. 2 kg C. 3 kg D. 4 kg',
    'Trong các số đo khối lượng: 5 tấn; 5000 kg; 6 tấn; 7 tấn, số đo bé nhất là: A. 5 tấn B. 5000 kg C. 6 tấn D. 7 tấn',
])
def test_unproven_measurements_and_ambiguous_assertions_keep_review(source):
    assert verified_plan(source) is None


def test_trailing_diagram_description_is_preserved_as_source_not_option_d():
    from app.tutoring.choice_source import split_choices
    description = 'Hình vẽ gồm hai hình ngũ giác chia thành năm phần bằng nhau.'
    source = 'Hỗn số biểu diễn phần tô màu trong hình là:\nA. 1 2/5\nB. 5 2/3\nC. 2 2/3\nD. 2 3/5\n' + description
    stem, choices = split_choices(source, allow_statement=True)
    assert stem.endswith(description) and choices == ['1 2/5', '5 2/3', '2 2/3', '2 3/5']
    # Merely mentioning a diagram is not an exact mathematical proof of it.
    assert verified_plan(source) is None


@pytest.mark.parametrize('source,expected', [
    ('Bài 2: (2 điểm) Tính: 4 (3)/(5) - 2 (1)/(4) = …………', '47/20'),
    ('Bài 2: (2 điểm) Tính: 2 (2)/(3) : 1 (2)/(5) = …………', '40/21'),
])
def test_confirmed_mixed_number_with_repeated_blank_glyphs_uses_exact_arithmetic(source, expected):
    plan = lesson.Plan.model_validate(verified_plan(source))
    lesson.validate_plan(plan, lesson.LessonRequest(owner='mixed', problemText=source, problemConfirmed=True), lesson.formula_constants(source))
    assert str(lesson.calculate_exact(plan.steps[0].expression)) == expected


def test_missing_mixed_number_whole_part_separator_is_not_inferred_from_the_answer():
    assert verified_plan('Tính: 4(3)/(5) - 2(1)/(4) = …………') is None
    assert verified_plan(r'Tính: 4\frac{3}{5} - 2\frac{1}{4} = ?') is None
    from app.tutoring.choice_source import numeric_notation
    assert numeric_notation('4(3)/(5)') == '4(3)/(5)'
    assert numeric_notation('4 (3)/(5)') == '4 3/5'
    assert numeric_notation('1 : 10 000 000, đường dài 6 cm.') == '1 : 10000000, đường dài 6 cm.'
    assert numeric_notation('10 000 000/2') == '10 000 000/2'


@pytest.mark.parametrize('left,right', [(a, b) for a in range(0, 20, 3) for b in range(1, 10, 2)])
def test_short_arithmetic_proof_handles_new_operands_not_example_lookup(left, right):
    for symbol, expected in [('+', Fraction(left + right)), ('-', Fraction(left - right)),
                             ('×', Fraction(left * right)), ('÷', Fraction(left, right))]:
        source = f'Bài 9: (2 điểm) Tính: {left} {symbol} {right} = ?'
        data = verified_plan(source)
        plan = lesson.Plan.model_validate(data)
        lesson.validate_plan(plan, lesson.LessonRequest(owner='short-proof', problemText=source, problemConfirmed=True))
        assert len(plan.steps) == 1 and lesson.calculate_exact(plan.steps[0].expression) == expected


@pytest.mark.asyncio
async def test_unrecognized_short_choice_can_pass_independent_review_without_a_fake_calculation(monkeypatch):
    source = 'Chọn số lớn nhất trong các số sau: A. 0,5 B. 0,85 C. 0,75 D. 0,8'
    candidate = dict(topic='So sánh số thập phân', goal='Chọn số lớn nhất.', finalAnswerStep=0,
                     steps=[step(title='So sánh các số', choices=['0,5', '0,85', '0,75', '0,8'], correctChoice='0,85')])
    cloud = mock_generation(monkeypatch, candidate, [dict(stepIndex=0, answer='0,85', unit='')])
    result = await lesson.start_lesson(lesson.LessonRequest(owner='choice-review', problemText=source, problemConfirmed=True))
    assert len(result.outline) == 1 and result.step.choices == candidate['steps'][0]['choices']
    assert cloud.await_count == 2 and not result.conclusion


@pytest.mark.asyncio
async def test_choice_key_cannot_disagree_with_independent_review(monkeypatch):
    source = 'Chọn số lớn nhất trong các số sau: A. 0,5 B. 0,85 C. 0,75 D. 0,8'
    candidate = dict(topic='So sánh số thập phân', goal='Chọn số lớn nhất.', finalAnswerStep=0,
                     steps=[step(title='So sánh các số', choices=['0,5', '0,85', '0,75', '0,8'], correctChoice='0,5')])
    review = dict(sourceFaithful=True, mathematicsCorrect=True, answersQuestion=True, teachingClear=True,
                  results=[dict(stepIndex=0, answer='0,85', unit='')])
    cloud = AsyncMock(side_effect=[candidate, review, candidate, review]);monkeypatch.setattr(lesson, '_generate', cloud)
    with pytest.raises(lesson.TutorUnavailable):
        await lesson.start_lesson(lesson.LessonRequest(owner='choice-review', problemText=source, problemConfirmed=True))
    assert cloud.await_count == 4


CANOE_SOURCE = (
    'Một ca nô đi xuôi hết một đoạn sông trong 3 giờ và đi ngược đoạn đó trong 4 giờ 30 phút. '
    'Vận tốc riêng của ca nô và vận tốc dòng nước đều không đổi. '
    'Hỏi một chiếc phao trôi theo dòng nước mất bao nhiêu giờ để đi hết đoạn sông?'
)
AGE_SOURCE = (
    'Tám năm trước, tuổi mẹ gấp 7 lần tuổi con và tổng tuổi của hai người khi đó là 32. '
    'Hỏi kể từ nay còn bao nhiêu năm thì tuổi mẹ bằng hai lần tuổi con?'
)


@pytest.mark.asyncio
@pytest.mark.parametrize(('source', 'expected', 'unit'), [
    (CANOE_SOURCE, ('9/2', '1/3', '2/9', '1/18', '18'), 'giờ'),
    (CANOE_SOURCE.replace('chiếc phao', 'cái thùng rỗng'),
     ('9/2', '1/3', '2/9', '1/18', '18'), 'giờ'),
    (CANOE_SOURCE.replace('3 giờ', '2 giờ').replace('4 giờ 30 phút', '4 giờ'),
     ('1/2', '1/4', '1/8', '8'), 'giờ'),
    (AGE_SOURCE, ('4', '28', '24', '12', '12'), 'năm'),
    ('Câu 2: '+AGE_SOURCE, ('4', '28', '24', '12', '12'), 'năm'),
    (AGE_SOURCE.replace('Tám năm', '5 năm').replace('gấp 7', 'gấp 5').replace('là 32', 'là 36'),
     ('6', '30', '24', '11', '13'), 'năm'),
])
async def test_canoe_and_age_lessons_complete_without_a_provider(source, expected, unit, monkeypatch):
    provider = AsyncMock(side_effect=lesson.TutorUnavailable('rate_limit', retry_after=120))
    monkeypatch.setattr(lesson, 'generate_plan', provider)
    monkeypatch.setattr('app.tutoring.catalog.load_plan', lambda request: None)
    monkeypatch.setattr('app.tutoring.catalog.save_plan', lambda *args: None)

    request = lesson.LessonRequest(owner='offline-word-problem', problemText=source, problemConfirmed=True,
                                   guidedUnderstanding=True, startWithReading=True,
                                   operationId=str(uuid4()))
    result = await lesson.start_lesson(request)
    assert not result.conclusion
    assert await lesson._sessions[result.sessionId].preparation_task
    result = lesson.lesson_preparation(lesson.PreparationRequest(
        owner=request.owner, sessionId=result.sessionId, revision=result.revision))
    session = lesson._sessions[result.sessionId]
    for step in session.plan.steps[:result.understandingSteps]:
        result = lesson.answer_lesson(lesson.TurnRequest(
            owner=request.owner, sessionId=result.sessionId, revision=result.revision, answer=step.correctChoice))
    for value in expected:
        result = lesson.answer_lesson(lesson.TurnRequest(
            owner=request.owner, sessionId=result.sessionId, revision=result.revision, answer=value))
        assert Fraction(result.completed[-1].answer.replace(',', '.')) == Fraction(value)
    assert result.status == 'COMPLETE'
    assert result.conclusion == f'Đáp số: {expected[-1]} {unit}.'
    provider.assert_not_awaited()


@pytest.mark.parametrize('source', [
    CANOE_SOURCE.replace('đều không đổi', 'có thể thay đổi'),
    CANOE_SOURCE.replace('chiếc phao', 'cái thùng rồng'),
    CANOE_SOURCE.replace('4 giờ 30 phút', '2 giờ'),
    CANOE_SOURCE.replace('4 giờ 30 phút', '4 giờ 90 phút'),
    CANOE_SOURCE.replace('theo dòng nước mất', 'ngược dòng nước mất'),
    AGE_SOURCE.replace('còn bao nhiêu năm', 'đã bao nhiêu năm'),
    AGE_SOURCE.replace('hai lần tuổi con', '7 lần tuổi con'),
    AGE_SOURCE.replace('là 32', 'là 33'),
    AGE_SOURCE + ' Hỏi tuổi mẹ hiện nay.',
])
def test_two_word_problem_proofs_reject_ambiguous_or_inconsistent_variants(source):
    assert verified_plan(source) is None


BOX_SOURCE = 'Hộp thứ nhất nặng 1 1/4 ki-lô-gam. Hộp thứ hai nặng 1,4 ki-lô-gam. Hỏi khối lượng hai hộp chênh nhau bao nhiêu ki-lô-gam?'
TOWER_SOURCE = 'Jacob dùng các khối gỗ cùng kích thước để xếp hai tháp. Tháp cao gồm 5 khối và cao 22 cm. Tháp thấp gồm 3 khối. Hỏi tháp thấp cao bao nhiêu xăng-ti-mét?'
TRIP_SOURCE = 'Một chuyến đi của trường cho 12 học sinh hết tổng cộng 780 bảng Anh, gồm tiền đi lại, ăn uống và khách sạn. Tiền đi lại của mỗi học sinh là 27 bảng Anh và tiền ăn của mỗi học sinh là 16 bảng Anh. Hỏi tiền khách sạn cho một học sinh là bao nhiêu bảng Anh?'
CYCLE_SOURCE = 'Kirsty đạp xe trong tuần trước. Từ nhà tới trường dài 4,3 dặm; từ trường về nhà dài 4,3 dặm; từ trường tới sân quần vợt dài 2,6 dặm; từ sân quần vợt về nhà dài 3,1 dặm. Thứ Hai, thứ Ba và thứ Năm, bạn đi từ nhà tới trường rồi về thẳng nhà. Thứ Tư và thứ Sáu, bạn đi từ nhà tới trường, từ trường tới sân quần vợt rồi về nhà. Hỏi tổng quãng đường bạn đạp trong tuần là bao nhiêu dặm?'
COINS_SOURCE = 'Một đồng xu 1 penny nặng 3,56 gam. Một đồng xu 10 penny nặng 6,5 gam. Biết 1 bảng Anh bằng 100 penny. Có hai nhóm tiền đều trị giá 1 bảng Anh: nhóm thứ nhất chỉ có xu 1 penny, nhóm thứ hai chỉ có xu 10 penny. Hỏi hai nhóm chênh nhau bao nhiêu gam?'


@pytest.mark.asyncio
@pytest.mark.parametrize(('source', 'expected', 'unit'), [
    (BOX_SOURCE, ('5/4', '3/20'), 'kg'),
    (BOX_SOURCE.replace('1,4', '1,1'), ('5/4', '3/20'), 'kg'),
    (TOWER_SOURCE, ('22/5', '66/5'), 'cm'),
    (TOWER_SOURCE.replace('5 khối', '4 khối').replace('22 cm', '14 cm'), ('7/2', '21/2'), 'cm'),
    (TRIP_SOURCE, ('324', '192', '264', '22'), 'bảng Anh'),
    (TRIP_SOURCE.replace('780 bảng', '792 bảng'), ('324', '192', '276', '23'), 'bảng Anh'),
    (CYCLE_SOURCE, ('43/5', '10', '229/5'), 'dặm'),
    (CYCLE_SOURCE.replace('Thứ Hai, thứ Ba và thứ Năm', 'Thứ Hai và thứ Ba'), ('43/5', '10', '186/5'), 'dặm'),
    (COINS_SOURCE, ('356', '65', '291'), 'gam'),
    (COINS_SOURCE.replace('3,56 gam', '0,50 gam'), ('50', '65', '15'), 'gam'),
])
async def test_measurement_and_cost_lessons_prepare_even_when_provider_is_rate_limited(source, expected, unit, monkeypatch):
    cloud = AsyncMock(side_effect=lesson.TutorUnavailable('RATE_LIMIT_429', retry_after=120))
    monkeypatch.setattr(lesson, 'generate_plan', cloud)
    monkeypatch.setattr('app.tutoring.catalog.load_plan', lambda request: None)
    monkeypatch.setattr('app.tutoring.catalog.save_plan', lambda *args: None)
    request = lesson.LessonRequest(owner='offline-measurement', problemText=source, problemConfirmed=True,
                                   guidedUnderstanding=True, startWithReading=True, operationId=str(uuid4()))
    result = await lesson.start_lesson(request)
    session = lesson._sessions[result.sessionId]
    assert await session.preparation_task
    assert result.preparingMath
    for reading in session.plan.steps[:result.understandingSteps]:
        result = lesson.answer_lesson(lesson.TurnRequest(
            owner=request.owner, sessionId=result.sessionId, revision=result.revision, answer=reading.correctChoice))
    assert result.step.kind == 'MATH'
    for value in expected:
        result = lesson.answer_lesson(lesson.TurnRequest(
            owner=request.owner, sessionId=result.sessionId, revision=result.revision, answer=value))
        assert Fraction(result.completed[-1].answer.replace(',', '.')) == Fraction(value)
    assert result.status == 'COMPLETE'
    assert result.completed[-1].unit == unit
    if unit in {'kg', 'cm', 'dặm'}:
        assert ',' in result.completed[-1].answer
    cloud.assert_not_awaited()


@pytest.mark.parametrize('source', [
    BOX_SOURCE.replace('1 1/4', '1 4/4'),
    TOWER_SOURCE.replace('cùng kích thước', 'khác kích thước'),
    TOWER_SOURCE.replace('gồm 3 khối', 'gồm 6 khối'),
    TRIP_SOURCE.replace('780 bảng', '500 bảng'),
    CYCLE_SOURCE.replace('Thứ Tư và thứ Sáu', 'Thứ Ba và thứ Sáu'),
    CYCLE_SOURCE.replace('rồi về thẳng nhà', 'rồi ghé cửa hàng và về nhà'),
    COINS_SOURCE.replace('100 penny', '99 penny'),
    COINS_SOURCE.replace('chỉ có xu 10 penny', 'có cả xu 10 penny lẫn xu 1 penny'),
])
def test_measurement_and_cost_proofs_decline_inconsistent_or_unrecognized_sources(source):
    assert verified_plan(source) is None


@pytest.mark.parametrize(("source", "expected"), [
    ("Một bồn hoa hình tròn có đường kính 6 m. Ở chính giữa bồn hoa người ta xây một bể nước nhỏ hình tròn có bán kính 1,5 m. Tính diện tích phần đất còn lại để trồng hoa.", [("21.195", "m²")]),
    ("Một khu đất hình chữ nhật có chiều dài 40 m, chiều rộng 25 m. Người ta đào một cái ao hình tròn ở giữa khu đất có bán kính 3 m. Tính diện tích phần đất còn lại.", [("971.74", "m²")]),
    ("Một thửa ruộng hình chữ nhật có chu vi là 90 m, chiều rộng bằng 2/3 chiều dài. a) Tính diện tích thửa ruộng đó. b) Người ta trồng lúa trên thửa ruộng đó, trung bình cứ 100 m² thu hoạch được 50 kg thóc. Hỏi cả thửa ruộng thu hoạch được bao nhiêu ki-lô-gam thóc?", [("486", "m²"), ("243", "kg")]),
    ("Một mảnh vườn hình chữ nhật có chiều dài 20 m, chiều rộng bằng 1/2 chiều dài. Người ta dành 25% diện tích mảnh vườn để trồng hoa, phần còn lại trồng rau. Tính diện tích phần đất trồng rau.", [("150", "m²")]),
    ("Mua 5 kg đường phải trả 115 000 đồng. Mua 2,5 kg đường cùng loại phải trả số tiền là:\nA. 35 000 đồng\nB. 57 500 đồng\nC. 50 000 đồng\nD. 65 000 đồng", [("57500", "đồng")]),
    ("Một người đi xe đạp trong 4 giờ đi được 48 km. Hỏi trong 3 giờ người đó đi được bao nhiêu ki-lô-mét (với vận tốc không đổi)?", [("36", "km")]),
    ("Một cửa hàng có 300 kg gạo. Buổi sáng cửa hàng bán được 10% số gạo đó, buổi chiều bán được 30% số gạo đó. Hỏi cửa hàng còn lại bao nhiêu ki-lô-gam gạo?", [("180", "kg")]),
    ("Một ô tô đi trong 2 giờ đầu, mỗi giờ đi được 40 km; trong 3 giờ sau, mỗi giờ đi được 50 km. Hỏi trung bình mỗi giờ ô tô đi được bao nhiêu ki-lô-mét?", [("46", "km")]),
    ("5 km 35 m = ... km. Số thích hợp điền vào chỗ chấm là:", [("5.035", "km")]),
    ("2 giờ 45 phút = ... giờ. Số thập phân thích hợp để điền vào chỗ chấm là:", [("2.75", "giờ")]),
    ("Một bánh xe hình tròn có đường kính 0,5 m. Khi bánh xe lăn trên đất 12 vòng thì đi được quãng đường dài:", [("18.84", "m")]),
    ("Số tự nhiên x thỏa mãn: 16,8 < x < 17,3 là số nào?", [("17", "")]),

    ("Bài 2. Tìm x (1,0 điểm):\nb) 7,8 - x : 1,5 = 3,3", [("6.75", "")]),
    ("Bài 1. Đặt tính rồi tính (1,5 điểm):\nd) 75,52 : 3,2", [("23.6", "")]),
    ("Bài 2. Tìm x (1,0 điểm):\nx × 5,2 = 18,4 + 2,4", [("4", "")]),
    ("Bài 2. Tìm x (1,0 điểm):\nx × 2,1 + x × 1,9 = 26", [("6.5", "")]),
    ("Tìm x:\n13,2 : x = 4,4", [("3", "")]),
    ("Bài 1. Đặt tính rồi tính (1,5 điểm):\n75,6 : 3,5", [("21.6", "")]),
    ("Bài 5. Vận dụng nâng cao (0,5 điểm): Tính giá trị biểu thức sau bằng cách thuận tiện nhất:\nA = 14,7 × 3,2 + 14,7 × 5,8 + 14,7", [("147", "")]),
    ("Bài 5. Vận dụng nâng cao (0,5 điểm): Tìm số tự nhiên y bé nhất sao cho: y > 12,4 × 2,5", [("32", "")]),
    ("Tính tổng: S = 0,5 + 1,0 + 1,5 + ... + 4,5 + 5,0", [("27.5", "")]),
    ("4 m² 5 dm² = ... m². Số thích hợp điền vào chỗ chấm là:\nA. 4,5\nB. 4,05\nC. 4,50\nD. 40,5", [("4.05", "m²")]),
    ("Cho tam giác ABC có diện tích 88 cm², đáy BC = 16 cm. a) Tính chiều cao AH của tam giác AB C. b) Kéo dài đáy BC về phía C một đoạn CD = 8 cm. Tính diện tích tam giác AC D.", [("11", "cm"), ("44", "cm²")]),
    ("Cho hình tam giác ABC có đáy BC = 18 cm, chiều cao AH = 8 cm. Trên cạnh BC lấy điểm M sao cho BM = 1/3 BC. a) Tính diện tích tam giác ABC. b) Tính diện tích tam giác ABM và diện tích tam giác AMC.", [("72", "cm²"), ("24", "cm²"), ("48", "cm²")]),
])
def test_prepare_and_complete_worksheet_without_provider(monkeypatch, source, expected):
    async def unavailable(*args, **kwargs):
        pytest.fail("Verified worksheet should not call a provider")

    monkeypatch.setattr(lesson, "_generate", unavailable)
    from app.config import settings
    monkeypatch.setattr(settings, "lesson_catalog_enabled", False)
    monkeypatch.setattr(lesson, "_sessions", lesson.OrderedDict())
    owner = "qa-worksheet"
    request = lesson.LessonRequest(owner=owner, problemText=source, problemConfirmed=True,
                                   operationId=str(uuid4()), guidedUnderstanding=True, startWithReading=True)

    async def run():
        response = await lesson.start_lesson(request)
        session = lesson._sessions[response.sessionId]
        if session.preparation_task:
            await session.preparation_task
        for _ in range(12):
            if not response.step:
                if response.preparingMath:
                    response = lesson.lesson_preparation(lesson.PreparationRequest(
                        owner=owner, sessionId=response.sessionId, revision=response.revision))
                    continue
                break
            step = session.plan.steps[response.stepIndex]
            answer = step.correctChoice or str(lesson.calculate(lesson.expression_at(step, session.answers)))
            response = lesson.answer_lesson(lesson.TurnRequest(
                owner=owner, sessionId=response.sessionId, revision=response.revision, answer=answer))
        assert response.status == "COMPLETE"
        final_indices = session.plan.finalAnswerSteps or (session.plan.finalAnswerStep,)
        assert None not in final_indices
        actual = [(session.completed[i].answer, session.completed[i].unit) for i in final_indices]
        for (value, unit), (expected_value, expected_unit) in zip(actual, expected, strict=True):
            value = value.removesuffix(" " + expected_unit).replace(" ", "").replace(",", ".")
            assert Fraction(value) == Fraction(expected_value)
            assert unit == expected_unit

    asyncio.run(run())


@pytest.mark.parametrize("source", [
    "Một người đi xe đạp trong 2 giờ đi được 25 km. Hỏi trong 3 giờ người đó đi được bao nhiêu km?",
    "Một cửa hàng có 250 kg gạo. Buổi sáng cửa hàng bán được 24% số gạo đó, buổi chiều bán được 36% số gạo còn lại. Hỏi cửa hàng còn lại bao nhiêu kg gạo?",
    "Một bồn hoa hình tròn có đường kính 4 m. Ở chính giữa bồn hoa người ta xây một bể nước nhỏ hình tròn có bán kính 2,5 m. Tính diện tích phần đất còn lại để trồng hoa.",
    "Số tự nhiên x thỏa mãn: 14,8 < x < 16,6 là số nào?",
    "Số tự nhiên x thỏa mãn: 14,8 < x < 15,6 là:\nA. 15\nB. 015\nC. 16\nD. 14",

    "Tìm x: 0 : x = 0",
    "Tìm x: x × x = 9",
    "Tìm x biết: 10% của y là 40. Giá trị của x là:",
    "Tính tổng: S = 0,5 + 1,0 + 1,6 + ... + 4,5 + 5,0",
    "2 m² 5 dm² = ... m². Số thích hợp điền vào chỗ chấm là:\nA. 2,05\nB. 2,050\nC. 2,5\nD. 20,5",
])
def test_exact_path_leaves_ambiguous_or_contradictory_sources_to_review(source):
    assert lesson.exact_plan_for_source(source) is None


@pytest.mark.parametrize(('source', 'expected'), [
    ('Bể nước hình hộp chữ nhật dài 5 m, rộng kém chiều dài 2,5 m và cao 0,8 m. '
     'Bể đầy chứa được bao nhiêu lít nước?', [(10000, 'lít')]),
    ('Đoạn AB dài 100 km. Ô tô đi từ A về B với 40 km/giờ. Sau 30 phút, xe máy đi từ B về A '
     'với 20 km/giờ. Hỏi tính từ lúc xe máy chạy bao lâu hai xe gặp nhau, và điểm gặp cách A bao nhiêu ki-lô-mét?',
     [('4/3', 'giờ'), ('220/3', 'km')]),
    ('Quyển sách giá 200.000 đồng. Mỗi lần giảm 10% so với giá ngay trước đó, giảm hai lần liên tiếp. '
     'Sau hai lần, giá bán là bao nhiêu đồng?', [(162000, 'đồng')]),

    ('Cùng một lúc, một ô tô đi từ tỉnh A đến tỉnh B với vận tốc lớn hơn vận tốc xe máy đi từ tỉnh B '
     'đến tỉnh A là 12 km/giờ. Sau 3 giờ ô tô và xe máy gặp nhau. Khoảng cách từ tỉnh A đến tỉnh B '
     'là 180 km. Tính vận tốc mỗi xe.', [(36, 'km/giờ'), (24, 'km/giờ')]),
    ('Bể hình hộp chữ nhật không có nắp, dài 4 m, rộng 2,5 m, cao 1,8 m. '
     'a) Tính diện tích xung quanh và diện tích toàn phần của bể. b) Bể chứa tối đa bao nhiêu lít? '
     'c) Nếu có 13,5 m³ nước thì mực nước cao bao nhiêu mét?', [('23.4', 'm²'), ('33.4', 'm²'), (18000, 'lít'), ('1.35', 'm')]),
    ('Bán một chiếc xe đạp với giá 260.000 đồng thì được lãi 30% giá bán. '
     'Hỏi giá vốn của chiếc xe đạp đó?', [(182000, 'đồng')]),
    ('Bán một chiếc xe đạp với giá 260.000 đồng thì được lãi 30% giá vốn. '
     'Hỏi giá vốn của chiếc xe đạp đó?', [(200000, 'đồng')]),
    ('Bài 7. Viết số thích hợp vào chỗ chấm: 3 m³ 250 dm³ + 1 m³ 50 dm³ = ... lít.', [(4300, 'lít')]),
])
@pytest.mark.asyncio
async def test_checked_applied_lessons_ground_every_final_result(source, expected, monkeypatch):
    cloud = AsyncMock(side_effect=AssertionError('The source supports an exact lesson'))
    monkeypatch.setattr(lesson, 'generate_plan', cloud)
    req = lesson.LessonRequest(owner='applied-test', problemText=source, problemConfirmed=True)
    plan = await lesson.checked_plan(req)
    values = []
    for step in plan.steps:
        values.append(str(lesson.calculate_exact(lesson.expression_at(step, values))))
    indices = plan.finalAnswerSteps or (plan.finalAnswerStep,)
    assert [(Fraction(values[index]), plan.steps[index].unit) for index in indices] == [
        (Fraction(value), unit) for value, unit in expected
    ]
    cloud.assert_not_awaited()


@pytest.mark.parametrize('source', [
    'Bể hình hộp chữ nhật có nắp, dài 4 m, rộng 2,5 m, cao 1,8 m. '
    'a) Tính diện tích xung quanh và diện tích toàn phần của bể. b) Bể chứa tối đa bao nhiêu lít? '
    'c) Nếu có 13,5 m³ nước thì mực nước cao bao nhiêu mét?',
    'Bán xe đạp với giá 260.000 đồng thì được lãi 30%. Hỏi giá vốn của xe đạp?',
    'Bể cá hình hộp chữ nhật dài 2 m, rộng 1 m và cao 1 m. Cần bao nhiêu lít nước để mực nước cao 2 m?',
    'Lớp 5A có 14 học sinh nữ. Số học sinh nam chiếm 50% số học sinh cả lớp. Hỏi lớp có bao nhiêu học sinh?',
    'Quyển sách giá 200.000 đồng. Mỗi lần giảm 10% so với giá ngay trước đó, giảm hai lần liên tiếp. '
    'Sau hai lần, giá bán là bao nhiêu đồng? Sau đó mua thêm vở.',
])
def test_applied_proof_declines_inconsistent_and_extra_conditions(source):
    from app.tutoring.applied_tasks import verified_plan as applied_plan
    assert applied_plan(source) is None


@pytest.mark.parametrize(('source', 'expected'), [
    ('Trên bản đồ xã Minh An tỉ lệ 1 : 15 000, đoạn đường đến bến xe dài 4 cm. '
     'Hỏi độ dài thật của đường này bằng bao nhiêu m?', [(600, 'm')]),
    ('Một hình lập phương có diện tích toàn phần 864 dm². Tính thể tích của hình lập phương có cạnh bằng '
     'một nửa cạnh của hình ban đầu.', [(216, 'dm³')]),
    ('Một hình lập phương có diện tích toàn phần là 13,5 m². Tính thể tích hình lập phương có cạnh bằng '
     'nửa cạnh hình lập phương đó.', [('27/64', 'm³')]),
    ('Tấm bìa dài 22 cm, rộng 18 cm. Cắt ở mỗi góc một hình vuông cạnh 3 cm rồi gấp thành hộp không nắp. '
     'a) Tính diện tích bìa còn lại. b) Tính thể tích hộp.', [(360, 'cm²'), (576, 'cm³')]),
    ('Một người đi ô tô từ A đến B với vận tốc 60 km/giờ, rồi đi xe máy trở về A với vận tốc 40 km/giờ. '
     'Tính vận tốc trung bình của người đó trên cả quãng đường đi và về.', [(48, 'km/giờ')]),
    ('Vy có chiếc bánh hình lập phương cạnh 8 cm. Bạn phủ kem lên bốn mặt bên và mặt trên. '
     'Tính diện tích phần bánh cần phủ kem.', [(320, 'cm²')]),
    ('Bể ban đầu rỗng. Một vòi chảy vào bể, mỗi giờ được 2/9 bể. '
     'Sau 4 giờ, bể còn trống bao nhiêu phần?', [('1/9', 'bể')]),
    ('Vy tung xúc xắc 21 lần thì mặt 4 chấm xuất hiện 6 lần. '
     'Viết tỉ số giữa số lần mặt 4 chấm xuất hiện và tổng số lần tung dưới dạng phân số.', [('2/7', '')]),
    ('Theo khảo sát ở lớp 5B có 50 học sinh, 20% thích nhất vẽ tranh, 30% thích nhất ca hát và '
     '40% thích nhất đá bóng. Mỗi bạn chọn một hoạt động. a) Ca hát và đá bóng cộng lại chiếm '
     'bao nhiêu phần trăm? b) Có bao nhiêu học sinh thích vẽ tranh nhất?', [(70, '%'), (10, 'học sinh')]),
    ('Ba xe tải chở hàng. Xe thứ nhất nhiều hơn xe thứ hai 45 kg; xe thứ hai nhiều hơn xe thứ ba 55 kg. '
     'Xe thứ nhất và xe thứ ba chở tổng cộng 700 kg. Hỏi mỗi xe chở bao nhiêu kg?',
     [(400, 'kg'), (355, 'kg'), (300, 'kg')]),
])
@pytest.mark.asyncio
async def test_applied_lesson_uses_complete_source_and_changed_values(source, expected, monkeypatch):
    request = lesson.LessonRequest(owner='source-grounded-test', problemText=source, problemConfirmed=True)
    monkeypatch.setattr(lesson, 'generate_plan', AsyncMock(side_effect=AssertionError('Exact plan available')))
    plan = await lesson.checked_plan(request)
    answers = []
    for step in plan.steps:
        answers.append(str(lesson.calculate_exact(lesson.expression_at(step, answers))))
    assert [(Fraction(answers[index]), plan.steps[index].unit)
            for index in plan.finalAnswerSteps or (plan.finalAnswerStep,)] == [
        (Fraction(value), unit) for value, unit in expected
    ]


@pytest.mark.parametrize('problem', [
    'Trên bản đồ tỉ lệ 1 : 10 000, đoạn đường A không dài 6 cm. Hỏi độ dài thật là bao nhiêu m?',
    'Trên bản đồ tỉ lệ 1 : 10 000, đoạn đường A dài 6 cm. Hỏi độ dài thật của đường B là bao nhiêu m?',
    'Bể ban đầu rỗng. Một vòi chảy đều vào bể, mỗi giờ được 2/3 bể. Sau 3 giờ, bể còn trống bao nhiêu phần?',
    'Vy tung xúc xắc 21 lần thì mặt 4 chấm xuất hiện 6 lần. '
    'Viết tỉ số giữa số lần mặt 5 chấm xuất hiện và tổng số lần tung dưới dạng phân số.',
    'Vy có chiếc bánh hình lập phương cạnh 8 cm. Bạn phủ kem lên bốn mặt bên và mặt trên. '
    'Tính diện tích phần bánh cần phủ kem. Biết một mặt bên chỉ phủ một nửa.',
])
def test_applied_lesson_declines_an_unsupported_condition(problem):
    from app.tutoring.applied_tasks import verified_plan
    assert verified_plan(problem) is None


@pytest.mark.parametrize('expression', ['sqrt(2)', 'sqrt(-4)', 'other(4)', 'sqrt(value=4)', 'sqrt(4, 9)'])
def test_exact_square_root_rejects_inexact_or_unsupported_expressions(expression):
    with pytest.raises(ValueError):
        lesson.calculate_exact(expression)

@pytest.mark.asyncio
async def test_rice_sales_longer_narration_does_not_reveal_guided_answers(monkeypatch):
    from app.tutoring.short_math import rice_sales_plan

    source = ('Một cửa hàng gạo trong 2 ngày bán được 10 kg gạo. Vậy hỏi trong 7 ngày thì cửa hàng đó bán được '
              'bao nhiêu kg gạo? Biết số kg gạo bán được mỗi ngày là như nhau.')
    generate = AsyncMock(side_effect=AssertionError('Verified rice plan must stay local'))
    monkeypatch.setattr(lesson, 'generate_plan', generate)
    request = lesson.LessonRequest(owner=str(uuid4()), problemText=source, problemConfirmed=True)
    raw = rice_sales_plan(source)
    assert raw is not None
    guided = await lesson.reviewed_plan(request, lesson.source_understanding(source))
    assert [s.kind for s in guided.steps[:3]] == ['UNDERSTAND'] * 3
    assert len(guided.steps) == 5
    assert 'phần bằng nhau' in str(raw['steps'][0]['guidance'])
    assert 'kiểm tra' in str(raw['steps'][0]['guidance'])
    assert 'Thay vì cộng lặp' in str(raw['steps'][1]['guidance'])
    for public_words in [s['guidance'] for s in raw['steps']]:
        assert '35' not in str(public_words) and 'ba mươi lăm' not in str(public_words)
    assert 'được 5' not in str(raw['steps'][0]['guidance'])
    answers = [''] * 3
    for s in guided.steps[3:]:
        answers.append(str(lesson.calculate_exact(lesson.expression_at(s, answers))))
    assert answers[3:] == ['5', '35']
    generate.assert_not_awaited()

@pytest.mark.parametrize('source', [
    'Một cộng một bằng bao nhiêu?',
    'Hai nhân ba bằng ?',
    'Mười 1 + 23 + ba trăm 3 mươi 3 bằng bao nhiêu?',
    'Một cộng hai nhân ba bằng bao nhiêu?',
    'Một phẩy năm cộng hai phẩy năm bằng bao nhiêu?',
])
@pytest.mark.asyncio
async def test_spoken_source_produces_verified_quiz_without_cloud(monkeypatch, source):
    from app.tutoring import quiz_variants
    provider = AsyncMock(side_effect=AssertionError('Expected offline quiz generation'))
    monkeypatch.setattr(quiz_variants, '_generate', provider)
    quiz = await quiz_variants.generate(quiz_variants.VariantRequest(owner='spoken-quiz', problemText=source))
    assert quiz['verification'] == 'TUTOR_VERIFIED'
    assert quiz['questionText'] != source
    generated = quiz_variants.checked_exact(quiz['questionText'])
    assert generated is not None
    assert Fraction(quiz['answer']) == quiz_variants.proof(generated)[0]
    assert quiz_variants.proof(generated)[0] != quiz_variants.proof(quiz_variants.checked_exact(source))[0]
    provider.assert_not_awaited()

@pytest.mark.parametrize('source', [
    'mười 11 + 23 = ?', 'ba trăm 33 mươi 3 + 23 = ?',
    'ba trăm [?] mươi 3 + 23 = ?', 'hai cộng ba cộng ? bằng bao nhiêu?',
    'hai cộng ba cộng bốn = 10', 'hai + ba + bốn = ? rồi trừ hai',
    'mười 1 + 23 + ba trăm 3 mươi 3 bằng bao nhiêu? Câu 2: 4 + 5',
    '2 + 3 = ?\n4 + 5 = ?',
])
def test_malformed_or_multiple_sources_do_not_get_a_guessed_arithmetic_plan(source):
    assert verified_plan(source) is None
