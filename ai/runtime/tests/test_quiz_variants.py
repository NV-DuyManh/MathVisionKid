"""Practice generation uses independent arithmetic checks, with providers mocked."""
import re
from fractions import Fraction
from unittest.mock import AsyncMock

import httpx
import pytest

from app.tutoring import quiz_variants as quiz
from app.tutoring import lesson
from app.tutoring.service import TutorUnavailable


RICE_SOURCE = ('Câu 4. Một cửa hàng trong 2 ngày bán được 620 kg gạo. Hỏi trong 7 ngày cửa hàng bán được bao nhiêu ki-lô-gam gạo? '
               '(Biết số gạo mỗi ngày bán được là như nhau).\nA. 4340 kg\nB. 434 kg\nC. 217 kg\nD. 2170 kg')
GARDEN_SOURCE = ('Bài 1. Một mảnh vườn có diện tích 120 m², người ta dành (5)/(12) diện tích trồng dưa chuột, '
                 '(3)/(10) diện tích trồng cà rốt, còn lại là diện tích trồng bông cải xanh. '
                 'Tính diện tích trồng mỗi loại cây ở mảnh vườn đó?')
TANK_SOURCE = ('Bài 5.\nNgười ta cho một vòi nước chảy vào bể chứa nước. '
               'Lần thứ nhất chảy vào (1)/(2) bể, lần thứ 2 chảy vào thêm (2)/(7) bể. '
               'Hỏi còn mấy phần bể chưa có nước?')


@pytest.mark.asyncio
@pytest.mark.parametrize(('text', 'expected', 'unit'), [
    ("Tắc kè hoa phóng lưỡi với vận tốc 6 m/giây. Con mồi cách nó 1,8 m. Vận tốc lúc thu lưỡi bằng lúc phóng. Tính thời gian từ lúc phóng lưỡi đến lúc đưa mồi vào miệng.", "3/5", "giây"),
    ("Thư viện dành 60/100 số sách cho sách giáo khoa và 25/100 cho truyện thiếu nhi. Các quyển còn lại là sách giáo viên. Tính tỉ số phần trăm số sách giáo viên trong toàn bộ thư viện.", "15", "%"),
    ("Một tấm pin mặt trời gồm hai hình thang giống nhau, cùng có đáy 1 m và 2 m, cao 0,86 m. Mỗi mét vuông pin tạo ra lượng điện trị giá 3.000 đồng mỗi ngày trong tháng Bảy. Tính giá trị điện do 200 tấm pin tạo ra trong cả tháng.", "47988000", "đồng"),
    ("Một người gửi tiết kiệm 20.000.000 đồng, lãi suất 0,8% một tháng. Lãi của tháng đầu được nhập vào vốn để tính lãi tháng sau. Hỏi riêng tiền lãi nhận được sau hai tháng là bao nhiêu?", "321280", "đồng"),
    ("Một người gửi tiết kiệm 20 000 000 đồng, lãi suất 0,8% một tháng. Lãi của tháng đầu được nhập vào vốn để tính lãi tháng sau. Hỏi riêng tiền lãi nhận được sau hai tháng là bao nhiêu?", "321280", "đồng"),
    ("Đáy một bể cá hình hộp chữ nhật dài 9 dm và rộng 6 dm. Khi thả chìm một hòn đá san hô vào bể, mực nước dâng thêm 5 cm. Tính thể tích hòn đá.", "27", "dm³"),
    ("Mai gieo một con xúc xắc 12 lần và thấy mặt 4 chấm xuất hiện 5 lần. Viết tỉ số giữa số lần xuất hiện mặt 4 chấm và tổng số lần gieo dưới dạng phân số.", "5/12", ""),
    ("Tắc kè hoa phóng lưỡi với vận tốc 4 m/giây. Con mồi cách nó 2,4 m. Vận tốc lúc thu lưỡi bằng lúc phóng. Tính thời gian từ lúc phóng lưỡi đến lúc đưa mồi vào miệng.", "6/5", "giây"),
    ("Thư viện dành 1/2 số sách cho sách giáo khoa và 1/5 cho truyện thiếu nhi. Các quyển còn lại là sách giáo viên. Tính tỉ số phần trăm số sách giáo viên trong toàn bộ thư viện.", "30", "%"),
])
async def test_applied_lessons_and_quizzes_work_without_a_provider(monkeypatch, text, expected, unit):
    provider = AsyncMock(side_effect=AssertionError('An exact exercise should not call a provider'))
    monkeypatch.setattr(lesson, 'generate_plan', provider)
    monkeypatch.setattr(quiz, '_generate', provider)
    request = lesson.LessonRequest(owner='applied-lesson-fixture', problemText=text, problemConfirmed=True)
    math = await lesson.checked_plan(request)
    assert quiz.proof(math)[:2] == (Fraction(expected), unit)
    guided = await lesson.reviewed_plan(request, lesson.source_understanding(text))
    assert [step.kind for step in guided.steps[:3]] == ['UNDERSTAND'] * 3
    assert guided.steps[3].kind == 'MATH'
    practice = await quiz.generate(quiz.VariantRequest(owner=request.owner, problemText=text))
    assert practice['questionText'] != text
    assert Fraction(practice['answer']) != Fraction(expected)
    assert practice['unit'] == unit
    assert practice['verification'] == 'TUTOR_VERIFIED'
    assert quiz.checked_exact(text + ' Hỏi thêm một kết quả khác?') is None
    provider.assert_not_called()


@pytest.mark.asyncio
@pytest.mark.parametrize(('length', 'width', 'depth', 'water', 'volume', 'share'), [
    (15, 8, '1,2', '129,6', 144, 90),
    (12, 5, '1,5', '67,5', 90, 75),
])
async def test_pool_wording_has_two_verified_results(monkeypatch, length, width, depth, water, volume, share):
    provider = AsyncMock(side_effect=AssertionError('An exact exercise should not call a provider'))
    monkeypatch.setattr(lesson, 'generate_plan', provider)
    monkeypatch.setattr(quiz, '_generate', provider)
    source = (f'Bể bơi hình hộp chữ nhật dài {length} m, rộng {width} m, sâu {depth} m. '
              f'a) Tính thể tích của bể. b) Trong bể có {water} m³ nước. '
              'Lượng nước bằng bao nhiêu phần trăm thể tích bể?')
    request = lesson.LessonRequest(owner='pool-test', problemText=source, problemConfirmed=True)
    plan = await lesson.checked_plan(request)
    assert plan.finalAnswerSteps == (0, 1)
    assert [step.unit for step in plan.steps] == ['m³', '%']
    assert lesson.calculate_exact(plan.steps[0].expression) == volume
    assert lesson.calculate_exact(lesson.expression_at(plan.steps[1], [str(volume)])) == share
    variant = await quiz.generate(quiz.VariantRequest(owner=request.owner, problemText=source))
    assert variant['questionText'] != source
    assert variant['verification'] == 'TUTOR_VERIFIED'
    assert variant['answerFormat'] == 'CHOICE' and variant['unit'] == ''
    assert variant['answer'] in ('1', '2', '3', '4')
    stem, *choices = re.split(r'\n[A-D]\. ', variant['questionText'])
    assert len(choices) == 4
    exact = quiz.checked_exact(stem.removesuffix('\nChọn bộ đáp số theo thứ tự các kết quả đề hỏi.').strip())
    values, units, *_ = quiz.proof(exact)
    assert choices[int(variant['answer']) - 1] == '; '.join(f'{value} {unit}' for value, unit in zip(values, units))
    provider.assert_not_called()


@pytest.mark.asyncio
@pytest.mark.parametrize('source', [
    'Sắp xếp các số thập phân 1,25; 0,98; 3,56; 2,014 theo thứ tự từ bé đến lớn.',
    'Câu 4. Sắp xếp các số thập phân 1,25; 0,98; 3,56; 2,014 theo thứ tự từ bé đến lớn là: '
    'A. 1,25; 3,56; 0,98; 2,014 B. 3,56; 2,014; 1,25; 0,98 '
    'C. 0,98; 1,25; 2,014; 3,56 D. 2,014; 0,98; 3,56; 1,25',
])
async def test_decimal_order_offers_checked_text_choices_without_a_provider(source, monkeypatch):
    provider = AsyncMock(side_effect=AssertionError('Exact choices need no model'))
    monkeypatch.setattr(quiz, '_generate', provider)
    result = await quiz.generate(quiz.VariantRequest(owner='sequence-fixture', problemText=source))
    assert result['answerFormat'] == 'CHOICE'
    assert result['review'] is False
    stem, choices = quiz.split_choices(result['questionText'], allow_statement=True)
    assert stem != quiz.question_stem(source)
    selected = choices[int(result['answer']) - 1]
    values = [Fraction(part.strip().replace(',', '.')) for part in selected.split(';')]
    assert values == sorted(values)
    assert len(values) == 4 and selected in result['solution']
    assert quiz.checked_exact(result['questionText']) is not None
    provider.assert_not_called()


def checked_rice_plan():
    return lesson.Plan(topic='Rút về đơn vị', goal='Tìm số gạo bán được theo số ngày.', steps=[
        lesson.Step(title='Tìm lượng gạo mỗi ngày', question='Một ngày bán được bao nhiêu gạo?',
                    explanation='Chia lượng gạo cho số ngày để tìm lượng gạo mỗi ngày.', expression='620 / 2', unit='kg',
                    guidance=['Lấy số gạo đã bán chia đều cho số ngày đã bán.']),
        lesson.Step(title='Tìm lượng gạo cần hỏi', question='Trong số ngày cần hỏi, cửa hàng bán bao nhiêu gạo?',
                    explanation='Lấy lượng gạo mỗi ngày nhân với số ngày cần tìm.', expression='{s0} * 7', unit='kg',
                    guidance=['Dùng kết quả vừa tìm rồi nhân với số ngày mà đề hỏi.']),
        lesson.Step(title='Chọn đáp án', question='Em chọn phương án nào?', explanation='Đối chiếu kết quả với các phương án trong đề.',
                    choices=['A. 4340 kg', 'B. 434 kg', 'C. 217 kg', 'D. 2170 kg'], correctChoice='D. 2170 kg',
                    guidance=['So sánh lượng gạo vừa tính với từng phương án, giữ đúng đơn vị.']),
    ])


@pytest.mark.asyncio
@pytest.mark.parametrize('final_step', [None, 1, 2])
async def test_checked_lesson_with_a_final_labelled_choice_waits_for_a_new_variant(monkeypatch, final_step):
    source = checked_rice_plan()
    source.finalAnswerStep = final_step
    request = quiz.VariantRequest(owner='rice-fixture', problemText=RICE_SOURCE)
    lesson.validate_plan(source, lesson.LessonRequest(owner=request.owner, problemText=RICE_SOURCE, problemConfirmed=True), lesson.formula_constants(RICE_SOURCE))
    monkeypatch.setattr(quiz.catalog, 'load_plan', lambda request: source)
    monkeypatch.setattr(quiz, 'exact_plan', lambda text: None)
    monkeypatch.setattr(quiz, '_generate', AsyncMock(side_effect=TutorUnavailable('provider')))
    with pytest.raises(TutorUnavailable):
        await quiz.generate(request)
    assert quiz.proof(source)[:3] == (2170, 'kg', [['Div'], ['Mult']])


@pytest.mark.parametrize('selected', ['B. 434 kg', 'D. 2170 tấn', 'D. có 2170 kg'])
def test_a_choice_cannot_override_the_checked_calculation_or_change_its_unit(selected):
    plan = checked_rice_plan()
    plan.steps[-1].correctChoice = selected
    with pytest.raises(ValueError):
        quiz.proof(plan)


@pytest.mark.asyncio
@pytest.mark.parametrize('source', [
    'Tính: (12 + 8) / 4',
    'Tính: 25 * 4 - 6',
    RICE_SOURCE,
    'Điền vào chỗ chấm để: 1,7 km² = .... ha',
    '15 dm 2 cm = ........ dm',
    '9 tấn 4 kg = ........ tấn',
    '5 m² 26 dm² = ........ m²',
    '7 km² 5 ha = ........ ha',
    'Chu vi của hình chữ nhật là 48 dm. Hỏi diện tích mảnh đất là bao nhiêu dm². Biết chiều dài hơn chiều rộng là 6 dm.',
    'Bác An thu hoạch được 2 tấn 35 kg hạt điều và hạnh nhân. Biết rằng số lượng hạnh nhân chiếm 2/5 tổng số hạt điều và hạnh nhân thu hoạch được. Vậy, bác An thu hoạch được số ki – lô – gam hạnh nhân là:',
])
async def test_exact_variants_keep_the_operations_units_and_integral_work(source, monkeypatch):
    provider = AsyncMock(side_effect=AssertionError('Exact practice must not consume a model request'))
    monkeypatch.setattr(quiz, '_generate', provider)
    request = quiz.VariantRequest(owner='quiz-variants-fixture', problemText=source)
    result = await quiz.generate(request)
    source_proof = quiz.proof(quiz.checked_exact(source))
    plan = quiz.checked_exact(result['questionText'])
    checked = quiz.proof(plan)
    assert result['review'] is False
    assert Fraction(result['answer']) == checked[0] != source_proof[0]
    assert checked[1:3] == source_proof[1:3]
    if source_proof[4]:
        assert checked[4]
    provider.assert_not_called()


@pytest.mark.asyncio
async def test_garden_quiz_checks_three_new_areas_and_preserves_the_full_question(monkeypatch):
    provider = AsyncMock(side_effect=AssertionError('The crop areas can be checked exactly'))
    monkeypatch.setattr(quiz, '_generate', provider)
    assert quiz.proof(quiz.checked_exact(GARDEN_SOURCE))[:2] == ((50, 36, 34), 'm²')

    result = await quiz.generate(quiz.VariantRequest(owner='garden-quiz', problemText=GARDEN_SOURCE,
                                                    excludedAnswers=['1', '2', '3']))
    question, options = quiz.split_choices(result['questionText'], allow_statement=True)
    assert 'Tính diện tích trồng mỗi loại cây' in question
    assert result['answerFormat'] == 'CHOICE' and result['answer'] == '4' and result['review'] is False
    total, first, second = re.findall(r'\d+/\d+|\d+', question)
    first_area = Fraction(total) * Fraction(first)
    second_area = Fraction(total) * Fraction(second)
    expected = (first_area, second_area, Fraction(total) - first_area - second_area)
    assert expected != (50, 36, 34)
    assert options[3] == '; '.join(f'{value} m²' for value in expected)
    assert len(set(options)) == 4
    assert all(str(value) in result['solution'] for value in expected)
    provider.assert_not_called()


@pytest.mark.asyncio
async def test_tank_quiz_changes_one_share_and_context_without_model_or_cache(monkeypatch):
    unexpected = AsyncMock(side_effect=AssertionError('Tank fractions can be verified directly from the source'))
    monkeypatch.setattr(quiz, '_generate', unexpected)
    monkeypatch.setattr(quiz.plan_preparation, 'prepared_plan', unexpected)
    monkeypatch.setattr(quiz.catalog, 'load_plan', unexpected)
    assert quiz.proof(quiz.checked_exact(TANK_SOURCE))[:2] == (Fraction(3, 14), 'phần')

    result = await quiz.generate(quiz.VariantRequest(owner='tank-quiz', problemText=TANK_SOURCE))
    question = result['questionText']
    assert question.partition('.')[0] != quiz.question_stem(TANK_SOURCE).partition('.')[0]
    assert question.endswith('Hỏi còn mấy phần bể chưa có nước?')
    first, second = map(Fraction, re.findall(r'\d+/\d+', question))
    assert (first == Fraction(1, 2)) != (second == Fraction(2, 7))
    assert first > 0 and second > 0 and first + second < 1
    assert Fraction(result['answer']) == 1 - first - second != Fraction(3, 14)
    assert result['unit'] == 'phần' and result['answerFormat'] == 'NUMBER' and result['review'] is False
    unexpected.assert_not_called()


@pytest.mark.parametrize('modified', [
    TANK_SOURCE.replace('(2)/(7)', '(2)/(0)'),
    TANK_SOURCE.replace('(2)/(7)', '(3)/(5)'),
    TANK_SOURCE.replace('chảy vào thêm', 'chảy ra'),
    TANK_SOURCE.replace('thêm (2)/(7) bể', 'thêm (2)/(7) phần bể còn trống'),
])
def test_tank_exact_solver_does_not_apply_to_different_or_impossible_relations(modified):
    assert quiz.checked_exact(modified) is None


@pytest.mark.asyncio
async def test_reported_square_area_generates_new_dimensions_and_the_correct_hectares_without_ai(monkeypatch):
    from fastapi import FastAPI
    from app.api import tutor

    source = ('Giải Toán lớp 5 trang 55 Bài 2: Người ta vừa xây dựng một nhà máy xử lí rác thải trên một '
              'khu đất hình vuông cạnh 200 m. Hỏi khu đất đó có diện tích là bao nhiêu héc-ta?')
    provider = AsyncMock(side_effect=AssertionError('The square area and conversion can be checked exactly'))
    monkeypatch.setattr(quiz, '_generate', provider)
    monkeypatch.setattr(tutor.settings, 'internal_api_key', 'quiz-test-internal')
    app = FastAPI()
    app.include_router(tutor.router, prefix='/internal/v1/tutor')
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
        response = await client.post('/internal/v1/tutor/quiz/variant', json={'owner': 'square-area', 'problemText': source},
                                     headers={'X-Internal-API-Key': 'quiz-test-internal'})
    assert response.status_code == 200
    result = response.json()
    side = int(re.search(r'cạnh (\d+) m', result['questionText'])[1])
    assert side != 200
    assert 'trang 55' not in result['questionText']
    assert result['unit'] == 'ha' and result['review'] is False
    assert Fraction(result['answer']) == Fraction(side * side, 10000) != 4
    assert Fraction(result['answer']).denominator == 1
    provider.assert_not_called()


@pytest.mark.asyncio
async def test_reviewed_source_remains_available_when_a_provider_is_down(monkeypatch):
    source = 'Câu 1. Cho các phân số sau 18/10; 32/500; 99/100; 51/1000. Có .... phân số thập phân. A. 1 B. 2 C. 3 D. 4'
    monkeypatch.setattr(quiz, '_generate', AsyncMock(side_effect=TutorUnavailable('provider')))
    result = await quiz.generate(quiz.VariantRequest(owner='review-fixture', problemText=source))
    assert result['review'] is False
    checked = quiz.checked_exact(result['questionText'])
    assert Fraction(result['answer']) == quiz.proof(checked)[0]
    assert result['answer'] != '3'


@pytest.mark.asyncio
@pytest.mark.parametrize('question, expected', [('Tính: 1 + 1', None), ('Tính: (18 + 12) / 5', '6')])
async def test_provider_variant_must_preserve_the_checked_operations(monkeypatch, question, expected):
    source = 'Tính: (12 + 8) / 4'
    checked_source = quiz.checked_exact(source)
    checked_proposal = quiz.checked_exact(question)
    monkeypatch.setattr(quiz, 'exact_plan', lambda text: None)
    monkeypatch.setattr(quiz.catalog, 'load_plan', lambda request: checked_source)
    monkeypatch.setattr(quiz, '_generate', AsyncMock(return_value={'problemText': question}))
    proposal_check = AsyncMock(return_value=checked_proposal)
    monkeypatch.setattr(lesson, 'checked_plan', proposal_check)
    request = quiz.VariantRequest(owner='review-fixture', problemText=source)
    if expected is None:
        with pytest.raises(ValueError, match='does not preserve'):
            await quiz.generate(request)
    else:
        variant = await quiz.generate(request)
        assert variant['questionText'] == question
        assert variant['answer'] == expected and variant['review'] is False
    proposal_check.assert_awaited_once()


@pytest.mark.asyncio
async def test_provider_cannot_repeat_the_same_problem_with_a_new_exercise_heading(monkeypatch):
    source = 'Tính: (12 + 8) / 4'
    checked_source = quiz.checked_exact(source)
    monkeypatch.setattr(quiz, 'exact_plan', lambda text: None)
    monkeypatch.setattr(quiz.catalog, 'load_plan', lambda request: checked_source)
    monkeypatch.setattr(quiz, '_generate', AsyncMock(return_value={'problemText': 'Bài 2:  Tính: (12 + 8) / 4'}))
    check = AsyncMock()
    monkeypatch.setattr(lesson, 'checked_plan', check)
    with pytest.raises(ValueError, match='repeats'):
        await quiz.generate(quiz.VariantRequest(owner='review-fixture', problemText=source))
    check.assert_not_called()


@pytest.mark.asyncio
async def test_new_source_never_borrows_another_owners_plan_or_invents_an_answer(monkeypatch):
    monkeypatch.setattr(quiz.catalog, 'load_plan', lambda request: None)
    prepared = AsyncMock(return_value=None)
    monkeypatch.setattr(quiz.plan_preparation, 'prepared_plan', prepared)
    with pytest.raises(TutorUnavailable):
        await quiz.generate(quiz.VariantRequest(owner='source-owner', problemText='Một đề còn thiếu thông tin.'))
    assert prepared.call_args.args[0].owner == 'source-owner'
    assert prepared.call_args.kwargs == {'start_missing': True}


@pytest.mark.asyncio
async def test_provider_capacity_and_outages_remain_retryable_without_reusing_the_source(monkeypatch):
    source = 'Tính: (12 + 8) / 4'
    checked_source = quiz.checked_exact(source)
    monkeypatch.setattr(quiz, 'exact_plan', lambda text: None)
    monkeypatch.setattr(quiz.catalog, 'load_plan', lambda request: checked_source)
    provider = AsyncMock(side_effect=TutorUnavailable('provider'))
    monkeypatch.setattr(quiz, '_generate', provider)
    request = quiz.VariantRequest(owner='review-fixture', problemText=source)
    with pytest.raises(TutorUnavailable):
        await quiz.generate(request)
    assert quiz._active_variants == 0
    provider.assert_awaited_once()
    monkeypatch.setattr(quiz, '_active_variants', 2)
    with pytest.raises(TutorUnavailable) as failure:
        await quiz.generate(request)
    assert failure.value.reason == 'busy'
    provider.assert_awaited_once()


@pytest.mark.asyncio
async def test_invalid_original_options_are_not_discarded_to_force_success(monkeypatch):
    monkeypatch.setattr(quiz.catalog, 'load_plan', lambda request: None)
    monkeypatch.setattr(quiz.plan_preparation, 'prepared_plan', AsyncMock(return_value=None))
    source = 'Tính: 20 / 4 A. 2 B. 3 C. 6 D. 7'
    with pytest.raises(TutorUnavailable):
        await quiz.generate(quiz.VariantRequest(owner='source-owner', problemText=source))


@pytest.mark.asyncio
async def test_variant_endpoint_requires_the_internal_credential():
    from fastapi import FastAPI
    from app.api.tutor import router
    # Exercise the real authenticated boundary without importing unrelated OCR models.
    app = FastAPI()
    app.include_router(router, prefix='/internal/v1/tutor')
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
        response = await client.post('/internal/v1/tutor/quiz/variant', json={'owner': 'owner', 'problemText': 'Tính: 1 + 1'})
    assert response.status_code == 401
