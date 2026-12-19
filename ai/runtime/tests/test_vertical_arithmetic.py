"""Regression tests for vertical column arithmetic (đặt tính), tilted OCR, and tracing."""
import asyncio
import io
import logging
from types import SimpleNamespace
from unittest.mock import AsyncMock

from PIL import Image, ImageDraw
import pytest

from app.api import tutor as tutor_api
from app.tutoring import lesson, notebook, work_review


def _request(problem: str, work: str) -> work_review.WorkReviewRequest:
    return work_review.WorkReviewRequest(
        sourceId='vertical-column-check-01',
        problemText=problem,
        workText=work,
        problemConfirmed=True,
        workConfirmed=True,
    )


def _assert_no_leaked_answers(result: work_review.WorkReviewResponse):
    texts = [result.summary, result.praise, result.nextAction, result.alternative, result.missingPart]
    for row in result.rows:
        texts.append(row.feedback)
        texts.extend(row.hints)
    for text in texts:
        if text:
            work_review._safe_review_text(text)


def _tilted_vertical_image(angle: float = 10.0) -> bytes:
    """Create a realistic tilted notebook crop with blue ink vertical addition."""
    canvas = Image.new('RGB', (420, 360), (248, 248, 245))
    draw = ImageDraw.Draw(canvas)
    # Faint notebook lines
    for y in range(40, 340, 32):
        draw.line([(10, y), (410, y)], fill=(210, 224, 242), width=1)
    # Blue ink vertical addition: 38 / + 47 / ---- / 85
    ink = (25, 60, 175)
    # Draw bold strokes for digits so connected components exist at any zoom
    draw.rectangle((190, 90, 220, 130), outline=ink, width=4)
    draw.rectangle((230, 90, 260, 130), outline=ink, width=4)
    draw.line([(155, 165), (175, 165)], fill=ink, width=4)
    draw.line([(165, 155), (165, 175)], fill=ink, width=4)
    draw.rectangle((190, 145, 220, 185), outline=ink, width=4)
    draw.rectangle((230, 145, 260, 185), outline=ink, width=4)
    draw.line([(170, 200), (275, 200)], fill=ink, width=4)
    draw.rectangle((190, 215, 220, 255), outline=ink, width=4)
    draw.rectangle((230, 215, 260, 255), outline=ink, width=4)
    tilted = canvas.rotate(angle, resample=Image.Resampling.BICUBIC, fillcolor=(248, 248, 245))
    buf = io.BytesIO()
    tilted.save(buf, format='PNG')
    return buf.getvalue()


@pytest.mark.asyncio
@pytest.mark.parametrize('problem,work', [
    ('Đặt tính rồi tính: 38 + 47', '38\n+47\n85'),
    ('Đặt tính rồi tính: 38 + 47', '38\n+ 47\n85'),
    ('38 + 47 = ?', '38\n+ 47\n----\n85'),
    ('Tính: 38 + 47', 'Bài làm\n38\n+ 47\n85'),
    ('38 + 47', '38\n+\n47\n85'),
    ('38 + 47', '38 +\n47\n85'),
    ('38\n+ 47', '38\n+47\n85'),
    ('Đặt tính rồi tính: 38 + 47', '38\n+ 47\n85\nĐáp số: 85'),
    ('Đặt tính rồi tính: 85 - 47', '85\n- 47\n38'),
    ('Đặt tính rồi tính: 24 × 3', '24\n× 3\n72'),
    ('Đặt tính rồi tính: 12,5 + 3,4', '12,5\n+ 3,4\n15,9'),
])
async def test_vertical_arithmetic_correct_cases_preserve_rows(monkeypatch, problem, work):
    monkeypatch.setattr(work_review, '_generate', AsyncMock(side_effect=AssertionError('unexpected cloud call')))
    result = await work_review.review_work(_request(problem, work))
    expected_rows = work_review.source_rows(work)
    assert result.status == 'CORRECT'
    assert result.complete is True
    assert result.arithmeticVerified is True
    assert [row.sourceText for row in result.rows] == expected_rows
    assert all(row.status == 'OK' for row in result.rows)
    _assert_no_leaked_answers(result)


@pytest.mark.asyncio
@pytest.mark.parametrize('wrong_result', ['75', '84', '95'])
async def test_vertical_arithmetic_wrong_result_never_auto_corrects(monkeypatch, wrong_result):
    monkeypatch.setattr(work_review, '_generate', AsyncMock(side_effect=AssertionError('unexpected cloud call')))
    work = f'38\n+47\n{wrong_result}'
    result = await work_review.review_work(_request('Đặt tính rồi tính: 38 + 47', work))
    assert result.status == 'NEEDS_REVISION'
    assert result.complete is True
    assert result.arithmeticVerified is False
    assert [row.sourceText for row in result.rows] == ['38', '+47', wrong_result]
    assert result.rows[0].status == 'OK'
    assert result.rows[1].status == 'OK'
    assert result.rows[2].status == 'FIX'
    assert result.rows[2].errorKind == 'CALCULATION'
    assert result.rows[2].arithmeticCorrect is False
    assert '85' not in result.rows[2].feedback
    assert all('85' not in h for h in result.rows[2].hints)
    if wrong_result == '75':
        assert 'nhớ' in result.rows[2].feedback.lower()
    _assert_no_leaked_answers(result)


@pytest.mark.asyncio
async def test_vertical_arithmetic_miscopied_operand_and_operator(monkeypatch):
    monkeypatch.setattr(work_review, '_generate', AsyncMock(side_effect=AssertionError('unexpected cloud call')))
    # Miscopied second operand (46 instead of 47), result matches written operands (84) -> OPERAND + DEPENDENT
    res_operand = await work_review.review_work(_request('Đặt tính rồi tính: 38 + 47', '38\n+ 46\n84'))
    assert res_operand.status == 'NEEDS_REVISION'
    assert res_operand.rows[0].status == 'OK'
    assert res_operand.rows[1].status == 'FIX' and res_operand.rows[1].errorKind == 'OPERAND'
    assert res_operand.rows[2].status == 'FIX' and res_operand.rows[2].errorKind == 'DEPENDENT'
    _assert_no_leaked_answers(res_operand)

    # Wrong operator (- instead of +)
    res_op = await work_review.review_work(_request('Đặt tính rồi tính: 38 + 47', '38\n- 47\n85'))
    assert res_op.status == 'NEEDS_REVISION'
    assert res_op.rows[1].status == 'FIX' and res_op.rows[1].errorKind == 'OPERAND'
    assert res_op.rows[2].status == 'FIX' and res_op.rows[2].errorKind == 'CALCULATION'
    _assert_no_leaked_answers(res_op)


@pytest.mark.asyncio
async def test_vertical_arithmetic_missing_operator_requires_confirmation(monkeypatch):
    monkeypatch.setattr(work_review, '_generate', AsyncMock(side_effect=AssertionError('unexpected cloud call')))
    result = await work_review.review_work(_request('Đặt tính rồi tính: 38 + 47', '38\n47\n85'))
    assert result.status == 'NEEDS_REVIEW'
    assert result.complete is None
    assert result.arithmeticVerified is False
    assert [row.sourceText for row in result.rows] == ['38', '47', '85']
    assert all(row.status == 'UNSURE' for row in result.rows)
    assert 'dấu' in result.summary.lower()
    _assert_no_leaked_answers(result)


@pytest.mark.asyncio
@pytest.mark.parametrize('problem', [
    'Đặt tính rồi tính',
    'Kiểm tra bài làm giúp em',
    '38\n47',  # vertical prompt missing operator
])
async def test_vertical_arithmetic_missing_problem_requires_confirmation(monkeypatch, problem):
    monkeypatch.setattr(work_review, '_generate', AsyncMock(side_effect=AssertionError('unexpected cloud call')))
    result = await work_review.review_work(_request(problem, '38\n+47\n85'))
    assert result.status == 'NEEDS_REVIEW'
    assert result.complete is None
    assert result.arithmeticVerified is False
    assert all(row.status == 'UNSURE' for row in result.rows)
    assert 'đề bài' in result.summary.lower()
    _assert_no_leaked_answers(result)


@pytest.mark.asyncio
@pytest.mark.parametrize('work', [
    '38\n+ 47',
    '38\n+ 47\n12\n85',
    '38\n47\n+\n85',
    '+ 38\n+ 47\n85',
])
async def test_vertical_arithmetic_ambiguous_or_incomplete_layout_requires_confirmation(monkeypatch, work):
    monkeypatch.setattr(work_review, '_generate', AsyncMock(side_effect=AssertionError('unexpected cloud call')))
    result = await work_review.review_work(_request('Đặt tính rồi tính: 38 + 47', work))
    assert result.status == 'NEEDS_REVIEW'
    assert result.complete is None
    assert result.arithmeticVerified is False
    assert all(row.status == 'UNSURE' for row in result.rows)
    _assert_no_leaked_answers(result)


@pytest.mark.asyncio
async def test_horizontal_input_for_same_problem_still_works(monkeypatch):
    monkeypatch.setattr(work_review, '_generate', AsyncMock(side_effect=AssertionError('unexpected cloud call')))
    ok = await work_review.review_work(_request('Đặt tính rồi tính: 38 + 47', '38 + 47 = 85'))
    assert ok.status == 'CORRECT' and ok.complete is True
    bad = await work_review.review_work(_request('Đặt tính rồi tính: 38 + 47', '38 + 47 = 75'))
    assert bad.status == 'NEEDS_REVISION' and bad.rows[0].errorKind == 'CALCULATION'


@pytest.mark.asyncio
async def test_tilted_vertical_photo_preserves_column_layout_and_clears_invented_problem(monkeypatch):
    raw = _tilted_vertical_image(angle=10.5)
    provider_payload = {
        'kind': 'MIXED',
        'problemText': '38 + 47 = 85',  # Invented from worked rows -> must be cleared!
        'needsProblem': False,
        'needsCrop': False,
        'lines': [
            {'text': '38', 'box': None, 'uncertain': False, 'role': 'EQUATION', 'layout': 'ROW', 'division': None},
            {'text': '+47', 'box': None, 'uncertain': False, 'role': 'EQUATION', 'layout': 'ROW', 'division': None},
            {'text': '85', 'box': None, 'uncertain': False, 'role': 'EQUATION', 'layout': 'ROW', 'division': None},
        ],
        'questions': [],
    }
    monkeypatch.setattr(notebook, '_generate', AsyncMock(return_value=provider_payload))
    reading = await notebook.inspect_notebook(raw)
    assert reading.kind == 'WORK'
    assert reading.problemText == ''
    assert reading.needsProblem is True
    assert [line.text for line in reading.lines] == ['38', '+47', '85']


@pytest.mark.asyncio
async def test_tilted_vertical_photo_with_explicit_prompt_stays_mixed_and_grades(monkeypatch):
    raw = _tilted_vertical_image(angle=-9.0)
    provider_payload = {
        'kind': 'MIXED',
        'problemText': 'Đặt tính rồi tính: 38 + 47',
        'needsProblem': False,
        'needsCrop': False,
        'lines': [
            {'text': '38', 'box': None, 'uncertain': False, 'role': 'EQUATION', 'layout': 'ROW', 'division': None},
            {'text': '+ 47', 'box': None, 'uncertain': False, 'role': 'EQUATION', 'layout': 'ROW', 'division': None},
            {'text': '85', 'box': None, 'uncertain': False, 'role': 'EQUATION', 'layout': 'ROW', 'division': None},
        ],
        'questions': [],
    }
    monkeypatch.setattr(notebook, '_generate', AsyncMock(return_value=provider_payload))
    reading = await notebook.inspect_notebook(raw)
    assert reading.kind == 'MIXED'
    assert reading.problemText == 'Đặt tính rồi tính: 38 + 47'
    assert [line.text for line in reading.lines] == ['38', '+ 47', '85']

    monkeypatch.setattr(work_review, '_generate', AsyncMock(side_effect=AssertionError('unexpected cloud call')))
    graded = await work_review.review_work(_request(reading.problemText, '\n'.join(l.text for l in reading.lines)))
    assert graded.status == 'CORRECT'


@pytest.mark.asyncio
async def test_rice_problem_wrong_division_preserved_and_flagged(monkeypatch):
    monkeypatch.setattr(work_review, '_generate', AsyncMock(side_effect=AssertionError('unexpected cloud call')))
    problem = (
        'Một cửa hàng gạo trong 2 ngày bán được 10 kg gạo. '
        'Vậy hỏi trong 7 ngày thì cửa hàng đó bán được bao nhiêu kg gạo? '
        'Biết số kg gạo bán được mỗi ngày là như nhau.'
    )
    wrong_work = '\n'.join([
        'Bài làm',
        'Số kg gạo bán được trong 1 ngày là:',
        '10 : 2 = 6 (kg)',
        'Số kg gạo bán được trong 7 ngày là:',
        '6 × 7 = 42 (kg)',
        'Đáp số: 42 kg',
    ])
    res = await work_review.review_work(_request(problem, wrong_work))
    assert res.status == 'NEEDS_REVISION'
    assert res.rows[2].sourceText == '10 : 2 = 6 (kg)'
    assert res.rows[2].status == 'FIX' and res.rows[2].errorKind == 'CALCULATION'
    assert res.rows[4].status == 'FIX' and res.rows[4].errorKind == 'DEPENDENT'
    assert res.rows[5].status == 'FIX' and res.rows[5].errorKind == 'DEPENDENT'

    correct_work = '\n'.join([
        'Bài làm',
        'Số kg gạo bán được trong 1 ngày là:',
        '10 : 2 = 5 (kg)',
        'Số kg gạo bán được trong 7 ngày là:',
        '5 × 7 = 35 (kg)',
        'Đáp số: 35 kg',
    ])
    ok = await work_review.review_work(_request(problem, correct_work))
    assert ok.status == 'CORRECT' and ok.complete is True


def test_work_review_and_lesson_endpoints_trace_sanitized_request_id(monkeypatch, caplog):
    req = _request('Đặt tính rồi tính: 38 + 47', '38\n+47\n85')
    http_req = SimpleNamespace(headers={'X-Request-ID': 'req_vertical_01'})
    with caplog.at_level(logging.INFO, logger=tutor_api.logger.name):
        res = asyncio.run(tutor_api.work_review_endpoint(req, http_req))
    assert res.status == 'CORRECT'
    assert 'Work review finished request=req_vertical_01 status=CORRECT elapsed_ms=' in caplog.text
    assert '38 + 47' not in caplog.text
    assert '+47' not in caplog.text

    caplog.clear()
    lesson_req = lesson.LessonRequest(owner='trace-student', problemText='Đặt tính rồi tính: 38 + 47', problemConfirmed=True)
    with caplog.at_level(logging.INFO, logger=tutor_api.logger.name):
        lesson_res = asyncio.run(tutor_api.lesson_endpoint(lesson_req, SimpleNamespace(headers={'X-Request-ID': 'req_lesson_01'})))
    assert lesson_res.step is not None
    assert 'Tutor response request=req_lesson_01' in caplog.text
    assert 'elapsed_ms=' in caplog.text
    assert '38 + 47' not in caplog.text
