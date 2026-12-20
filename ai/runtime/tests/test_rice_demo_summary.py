"""Confirmed transcript regression, not a test of raw image OCR."""
from unittest.mock import AsyncMock

import pytest

from app.tutoring import lesson, work_review
from app.tutoring.short_math import rice_sales_plan

OPEN = 'Một cửa hàng gạo trong 2 ngày bán được 10 kg gạo'
ASK = 'Vậy hỏi trong 7 ngày thì cửa hàng đó bán được bao nhiêu kg gạo'
CONDITION = 'Biết số kg gạo bán được mỗi ngày là như nhau'
SOURCE = f'{OPEN}. {ASK}? {CONDITION}.'
OCR_NO_PUNCTUATION = f'{OPEN} {ASK} {CONDITION}'
ASK_FUTURE = ASK.replace('cửa hàng đó bán', 'cửa hàng sẽ bán')
ASK_FUTURE_WITH_DEMONSTRATIVE = ASK.replace('cửa hàng đó bán', 'cửa hàng đó sẽ bán')
OCR_FUTURE = f'{OPEN}.\n{ASK_FUTURE}? {CONDITION}'
ROW1 = 'Số kg gạo bán được trong 1 ngày'
ROW2 = 'Số kg gạo bán được trong 7 ngày'


@pytest.mark.parametrize('source', [SOURCE, OCR_NO_PUNCTUATION])
def test_confirmed_source_summary_preserves_question_and_equal_rate(source):
    summary = lesson.source_summary(source)
    assert summary.givens == [OPEN, CONDITION]
    assert summary.question.rstrip('?') == ASK
    assert len(lesson.source_understanding(source)) == 3
    assert '35' not in summary.model_dump_json()
    assert '42' not in summary.model_dump_json()


@pytest.mark.parametrize('source', [
    SOURCE, OCR_NO_PUNCTUATION, OCR_FUTURE, f'{OPEN}. {ASK_FUTURE_WITH_DEMONSTRATIVE}? {CONDITION}',
])
def test_guidance_is_deterministic_with_or_without_ocr_punctuation(source):
    plan = lesson.Plan.model_validate(rice_sales_plan(source))
    values = []
    for step in plan.steps:
        values.append(str(lesson.calculate_exact(lesson.expression_at(step, values))))
    assert values == ['5', '35']
    assert [step.unit for step in plan.steps] == ['kg', 'kg']


@pytest.mark.asyncio
@pytest.mark.parametrize('source', [SOURCE, OCR_NO_PUNCTUATION])
@pytest.mark.parametrize(
    'division,product,expected',
    [('10 : 2 = 5 (kg)', '5 × 7 = 35 (kg)', 'CORRECT'),
     ('10 : 2 = 6 (kg)', '6 × 7 = 42 (kg)', 'NEEDS_REVISION'),
     ('10 : 2 = 5 (kg)', '6 × 7 = 42 (kg)', 'NEEDS_REVISION')],
)
async def test_work_review_does_not_call_provider(source, division, product, expected, monkeypatch):
    provider_path = AsyncMock(side_effect=AssertionError('Unexpected provider call'))
    monkeypatch.setattr(work_review, '_review_work', provider_path)
    reviewed = await work_review.review_work(work_review.WorkReviewRequest(
        sourceId='rice-regression-fixture', problemText=source,
        workText=f'{ROW1}\n{division}\n{ROW2}\n{product}',
        problemConfirmed=True, workConfirmed=True,
    ))
    assert reviewed.status == expected
    assert [row.sourceText for row in reviewed.rows] == [ROW1, division, ROW2, product]
    if division == '10 : 2 = 6 (kg)':
        assert reviewed.rows[1].status == 'FIX'
        assert reviewed.rows[3].arithmeticCorrect is True
    if division == '10 : 2 = 5 (kg)' and product == '6 × 7 = 42 (kg)':
        assert reviewed.rows[3].errorKind == 'OPERAND'
    provider_path.assert_not_awaited()


def test_unconfirmed_context_does_not_become_word_problem():
    assert rice_sales_plan(f'{OPEN}. {ASK}? Ngày thứ ba bán ít hơn.') is None


@pytest.mark.asyncio
@pytest.mark.parametrize('source,question', [(OCR_NO_PUNCTUATION, ASK), (OCR_FUTURE, ASK_FUTURE)])
async def test_problem_only_lesson_reaches_summary_and_answer_without_provider(source, question, monkeypatch):
    provider_path = AsyncMock(side_effect=AssertionError('Unexpected provider call'))
    monkeypatch.setattr(lesson, 'generate_plan', provider_path)
    worked = await lesson.start_lesson(lesson.LessonRequest(owner='rice-demo-problem-only',
        problemText=source, workText='', problemConfirmed=True,
        guidedUnderstanding=True, startWithReading=True))
    assert worked.understandingSteps == 3 and worked.summary is None
    owned = lesson._sessions[worked.sessionId]
    for index in range(3):
        worked = lesson.answer_lesson(lesson.TurnRequest(owner=owned.owner, sessionId=worked.sessionId,
            revision=worked.revision, answer=owned.plan.steps[index].correctChoice))
    assert worked.summary.givens == [OPEN, CONDITION]
    assert worked.summary.question.rstrip('?') == question
    if owned.preparation_task:
        await owned.preparation_task
    worked = lesson.lesson_preparation(lesson.PreparationRequest(
        owner=owned.owner, sessionId=worked.sessionId, revision=worked.revision))
    assert worked.step.kind == 'MATH'
    for number in ('5', '35'):
        worked = lesson.answer_lesson(lesson.TurnRequest(owner=owned.owner, sessionId=worked.sessionId,
            revision=worked.revision, answer=number))
    assert worked.status == 'COMPLETE' and '35' in worked.conclusion
    provider_path.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize('source', [SOURCE, OCR_FUTURE])
async def test_guided_rice_quiz_has_a_checked_new_answer_without_provider(source, monkeypatch):
    from app.tutoring import quiz_variants

    provider_path = AsyncMock(side_effect=AssertionError('Unexpected quiz provider call'))
    monkeypatch.setattr(quiz_variants, '_generate', provider_path)
    result = await quiz_variants.generate(quiz_variants.VariantRequest(
        owner='private-rice-quiz-owner', problemText=source))
    assert result['unit'] == 'kg'
    assert result['questionText'] != source and result['answer'] != '35'
    provider_path.assert_not_awaited()


def test_non_rice_typed_equal_rate_summary_works_without_demo_cache(monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, 'tutor_transcript_dir', None)
    given = 'Một tổ xếp được 18 ghế trong 3 giờ'
    ask = 'Vậy hỏi trong 5 giờ tổ xếp được bao nhiêu ghế'
    condition = 'Biết số ghế mỗi giờ xếp được bằng nhau'
    source = f'{given} {ask} {condition}.'
    summary = lesson.source_summary(source)
    assert summary.givens == [given, condition]
    assert summary.question == ask
    assert len(lesson.source_understanding(source)) == 3
