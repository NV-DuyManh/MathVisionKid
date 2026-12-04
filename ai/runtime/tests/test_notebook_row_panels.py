"""Positional rereading preserves source pixels and never substitutes symbols."""
import asyncio
import base64
import io
from unittest.mock import AsyncMock

import cv2
import httpx
import numpy as np
import pytest
from fastapi import FastAPI
from PIL import Image

from app.api.tutor import router
from app.config import settings
from app.tutoring import notebook
from app.tutoring.math_layout import row_panels


def photo(pixels):
    stream = io.BytesIO()
    Image.fromarray(cv2.cvtColor(pixels, cv2.COLOR_BGR2RGB)).save(stream, 'PNG')
    return stream.getvalue()


def grouped(reading):
    return {**{key: value for key, value in reading.items() if key != 'lines'},
            'bands': [{'candidateId': i, 'lines': [line]} for i, line in enumerate(reading['lines'], 1)]}


def test_panel_sheet_preserves_scaled_full_source_and_does_not_change_pixels():
    pixels = np.full((800, 2400, 3), 245, np.uint8)
    cv2.putText(pixels, '0012 : 04 = 03', (80, 250), cv2.FONT_HERSHEY_SIMPLEX, 4, (140, 40, 20), 6)
    cv2.putText(pixels, 'bottom row', (80, 720), cv2.FONT_HERSHEY_SIMPLEX, 4, (140, 40, 20), 6)
    original = pixels.copy()
    sheet = np.asarray(Image.open(io.BytesIO(base64.b64decode(row_panels(pixels,
        [(40, 100, 2200, 300), (40, 580, 2200, 760)])))))
    expected = cv2.cvtColor(cv2.resize(pixels, None, fx=1400/2400, fy=1400/2400,
                                     interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB)
    source = sheet[30:30+expected.shape[0], 12:12+expected.shape[1]]
    assert source.shape == expected.shape
    assert np.abs(source.astype(float)-expected.astype(float)).mean() < 3
    assert np.array_equal(pixels, original)
    assert sheet.shape[0] * sheet.shape[1] < 9_000_000


@pytest.mark.parametrize('boxes', [[], [(0, 0, 200, 300)] * 36,
    [(-1, 0, 200, 30)], [(0, 20, 200, 20)], [(0, 0, 201, 30)],
    [(0, 0, 200, 300)] * 3])
def test_invalid_or_over_budget_bands_do_not_make_a_partial_sheet(boxes):
    assert row_panels(np.full((300, 200, 3), 245, np.uint8), boxes) is None


def test_merged_prose_uses_existing_second_call_with_source_panels(monkeypatch):
    pixels = np.full((900, 1000, 3), 245, np.uint8)
    first = {'kind': 'WORK', 'lines': [{'text': 'Số tiền sau một năm là:'},
        {'text': '12 + 8 = 20', 'role': 'EQUATION'}]}
    second = {'kind': 'WORK', 'lines': [{'text': 'Số tiền sau một'}, {'text': 'năm là:'},
        {'text': '12 + 8 = 20', 'role': 'EQUATION'}]}
    boxes = [(20, 100, 800, 170), (20, 300, 800, 370), (20, 500, 800, 570)]
    monkeypatch.setattr(notebook, 'handwriting_rows', lambda _: boxes)
    monkeypatch.setattr('app.recognition.text_detector.detect_text_regions', lambda _: [])
    cloud = AsyncMock(side_effect=[first, grouped(second)])
    monkeypatch.setattr(notebook, '_generate', cloud)
    result = asyncio.run(notebook.inspect_notebook(photo(pixels)))
    assert cloud.await_count == 2
    before, review = cloud.await_args_list
    assert before.args[2] != review.args[2] and 'FULL SOURCE is authoritative' in review.args[1]
    assert 'Ignore all printed English labels' in review.args[1]
    assert 'ZERO, ONE or SEVERAL' in review.args[0] and 'candidateId' in review.args[0]
    assert [line.text for line in result.lines] == [line['text'] for line in second['lines']]
    assert [line.box for line in result.lines] == [
        (x1, round(y1 * 1000 / 900), x2, round(y2 * 1000 / 900))
        for x1, y1, x2, y2 in boxes
    ]


def test_panel_reconciliation_cannot_certify_touching_envelopes(monkeypatch):
    first = {'kind': 'WORK', 'lines': [{'text': 'Số tiền sau một năm là:'}]}
    second = {'kind': 'WORK', 'lines': [{'text': 'Số tiền sau một'}, {'text': 'năm là:'}]}
    monkeypatch.setattr(notebook, 'handwriting_rows', lambda _: [(20, 100, 800, 200), (20, 200, 800, 300)])
    monkeypatch.setattr('app.recognition.text_detector.detect_text_regions', lambda _: [])
    cloud = AsyncMock(side_effect=[first, grouped(second)])
    monkeypatch.setattr(notebook, '_generate', cloud)
    result = asyncio.run(notebook.inspect_notebook(photo(np.full((900, 1000, 3), 245, np.uint8))))
    assert cloud.await_count == 2 and 'CANDIDATE BAND' in cloud.await_args_list[1].args[1]
    assert [line.text for line in result.lines] == [line['text'] for line in second['lines']]
    assert all(line.uncertain and line.box is None for line in result.lines)


def test_band_groups_allow_empty_and_multiple_rows_without_adding_text():
    rows = [{'text': 'Số tiền sau một'}, {'text': 'năm là:'}]
    payload = {'kind': 'WORK', 'bands': [{'candidateId': 1, 'lines': []},
        {'candidateId': 2, 'lines': rows}]}
    assert notebook._flatten_band_review(payload, 2) == ({'kind': 'WORK', 'lines': rows}, False)
    assert len(payload['bands']) == 2 and payload['bands'][0]['lines'] == []
    assert notebook._flatten_band_review({'kind': 'MULTIPLE', 'bands': []}, 2) == (
        {'kind': 'MULTIPLE', 'lines': []}, False)


def test_non_singleton_groups_keep_text_but_cannot_supply_geometry(monkeypatch):
    first = {'kind': 'WORK', 'lines': [{'text': 'một hai'}]}
    second = {'kind': 'WORK', 'bands': [{'candidateId': 1, 'lines': []},
        {'candidateId': 2, 'lines': [{'text': 'một'}, {'text': 'hai'}]}]}
    monkeypatch.setattr(notebook, 'handwriting_rows', lambda _: [(20, 100, 800, 170), (20, 300, 800, 370)])
    monkeypatch.setattr('app.recognition.text_detector.detect_text_regions', lambda _: [])
    monkeypatch.setattr(notebook, '_generate', AsyncMock(side_effect=[first, second]))
    result = asyncio.run(notebook.inspect_notebook(photo(np.full((900, 1000, 3), 245, np.uint8))))
    assert [line.text for line in result.lines] == ['một', 'hai']
    assert all(line.uncertain and line.box is None for line in result.lines)


@pytest.mark.parametrize('groups', [[{'candidateId': 1, 'lines': []}],
    [{'candidateId': 1, 'lines': []}, {'candidateId': 1, 'lines': []}],
    [{'candidateId': 2, 'lines': []}, {'candidateId': 1, 'lines': []}],
    [{'candidateId': True, 'lines': []}, {'candidateId': 2, 'lines': []}],
    [{'candidateId': 1, 'lines': 'invented'}, {'candidateId': 2, 'lines': []}]])
def test_missing_duplicated_or_unordered_band_groups_are_rejected(groups):
    with pytest.raises(ValueError):
        notebook._flatten_band_review({'kind': 'WORK', 'bands': groups}, 2)


def test_band_review_cannot_mix_flat_and_grouped_content():
    with pytest.raises(ValueError):
        notebook._flatten_band_review({'kind': 'WORK', 'lines': [], 'bands': []}, 2)


@pytest.mark.parametrize('fraction_ink', ['isolated', 'expression'])
def test_fraction_ink_misread_as_rows_keeps_the_whole_image_review(monkeypatch, fraction_ink):
    first = {'kind': 'WORK', 'lines': [{'text': '3', 'role': 'EQUATION'}, {'text': '2', 'role': 'EQUATION'}]}
    monkeypatch.setattr(notebook, 'handwriting_rows', lambda _: [(20, 20, 200, 80)])
    monkeypatch.setattr('app.recognition.text_detector.detect_text_regions', lambda _: [])
    monkeypatch.setattr(notebook, 'isolated_fraction', lambda _: fraction_ink == 'isolated')
    monkeypatch.setattr(notebook, 'fraction_expression', lambda _: fraction_ink == 'expression')
    def forbidden(*args):
        raise AssertionError('A fraction must never be split into candidate row panels')
    monkeypatch.setattr(notebook, 'row_panels', forbidden)
    cloud = AsyncMock(return_value=first)
    monkeypatch.setattr(notebook, '_generate', cloud)
    asyncio.run(notebook.inspect_notebook(photo(np.full((300, 500, 3), 245, np.uint8))))
    assert cloud.await_count == 2 and cloud.await_args_list[0].args[2] == cloud.await_args_list[1].args[2]


@pytest.mark.parametrize('other', ['Tính 12 × 8.', 'Tính 12 + 9.'])
@pytest.mark.parametrize('first_line_matches_other', [False, True])
def test_disputed_question_is_flagged_without_altering_the_transcript(monkeypatch, other, first_line_matches_other):
    first = {'kind': 'PROBLEM', 'problemText': 'Tính 12 + 8.', 'lines': [
        {'text': other if first_line_matches_other else 'Tính 12 + 8.'}]}
    second = {'kind': 'PROBLEM', 'problemText': other, 'lines': [{'text': other}]}
    cloud = AsyncMock(side_effect=[first, second])
    monkeypatch.setattr(notebook, '_generate', cloud)
    result = asyncio.run(notebook.inspect_notebook(photo(np.full((300, 500, 3), 245, np.uint8))))
    assert cloud.await_count == 2
    assert result.kind == 'PROBLEM' and result.problemText == first['problemText'] and not result.needsProblem
    assert result.problemNeedsReview
    assert result.lines[0].text == first['lines'][0]['text']


@pytest.mark.parametrize('other', ['a + b = c', 'a - b = c'])
def test_symbolic_equations_need_independent_review(monkeypatch, other):
    first = {'kind': 'WORK', 'lines': [{'text': 'a + b = c', 'role': 'EQUATION'}]}
    second = {'kind': 'WORK', 'lines': [{'text': other, 'role': 'EQUATION'}]}
    cloud = AsyncMock(side_effect=[first, second])
    monkeypatch.setattr(notebook, '_generate', cloud)
    result = asyncio.run(notebook.inspect_notebook(photo(np.full((300, 500, 3), 245, np.uint8))))
    assert cloud.await_count == 2
    assert result.lines[0].text == 'a + b = c'
    assert result.lines[0].uncertain is (other != 'a + b = c')


@pytest.mark.parametrize('mode', ['agree', 'parenthesized-answer', 'changed-prefix', 'not-an-answer', 'unclear-tail', 'replacement-glyph',
    'flat', 'touching', 'overlapping-prefix', 'out-of-image', 'unclear-prefix',
    'different-question', 'no-band-provenance', 'duplicate-answer', 'duplicate-parenthesized-answer'])
def test_explicit_last_answer_can_be_recovered_only_from_a_corroborated_band(monkeypatch, mode):
    pixels = np.full((900, 1000, 3), 245, np.uint8)
    first = {'kind': 'MIXED', 'problemText': 'T\u00ednh t\u1ed5ng.', 'lines': [
        {'text': 'B\u00e0i gi\u1ea3i'}, {'text': '38 + 47 = 85', 'role': 'EQUATION'}]}
    second = {**first, 'lines': [*first['lines'], {'text': '\u0110\u00e1p s\u1ed1: 86 b\u00fat.'}]}
    boxes = [(20, 100, 800, 170), (20, 300, 800, 370), (20, 500, 800, 570)]
    if mode == 'changed-prefix':
        second['lines'][1] = {'text': '12 + 8 = 21', 'role': 'EQUATION'}
    elif mode == 'not-an-answer':
        second['lines'][-1] = {'text': '20 b\u00fat.'}
    elif mode == 'unclear-tail':
        second['lines'][-1]['uncertain'] = True
    elif mode == 'replacement-glyph':
        second['lines'][-1]['text'] = 'Đáp số: 86� bút.'
    elif mode == 'parenthesized-answer':
        second['lines'][-1]['text'] = 'Đáp số: (86 bút).'
    elif mode == 'touching':
        boxes[-1] = (20, 370, 800, 490)
    elif mode == 'overlapping-prefix':
        boxes[1] = (20, 160, 800, 370)
    elif mode == 'out-of-image':
        boxes[-1] = (20, 500, 1050, 570)
    elif mode == 'unclear-prefix':
        second['lines'][1] = {**second['lines'][1], 'uncertain': True}
    elif mode == 'different-question':
        second['problemText'] = 'T\u00ednh hi\u1ec7u.'
    elif mode in {'duplicate-answer', 'duplicate-parenthesized-answer'}:
        first['lines'][1] = {'text': 'Đáp số: (20 bút).' if mode == 'duplicate-parenthesized-answer' else 'Đáp số: 20 bút.'}
        second['lines'][1] = first['lines'][1]
    physical = boxes[:1] if mode == 'no-band-provenance' else boxes
    monkeypatch.setattr(notebook, 'handwriting_rows', lambda _: physical)
    monkeypatch.setattr('app.recognition.text_detector.detect_text_regions', lambda _: [])
    monkeypatch.setattr('app.tutoring.rows.short_row_candidates',
                        lambda *args: boxes[1:] if mode == 'no-band-provenance' else [])
    monkeypatch.setattr(notebook, 'division_panels', lambda _: None)
    monkeypatch.setattr(notebook, 'isolated_fraction', lambda _: False)
    monkeypatch.setattr(notebook, 'fraction_expression', lambda _: False)
    cloud = AsyncMock(side_effect=[first, second if mode == 'flat' else grouped(second)])
    monkeypatch.setattr(notebook, '_generate', cloud)

    result = asyncio.run(notebook.inspect_notebook(photo(pixels)))

    assert cloud.await_count == 2
    assert [line.text for line in result.lines[:2]] == [line['text'] for line in first['lines']]
    if mode in {'agree', 'parenthesized-answer'}:
        assert len(result.lines) == 3
        assert [line.uncertain for line in result.lines[:2]] == [False, False]
        assert result.lines[-1].text == second['lines'][-1]['text']
        assert result.lines[-1].uncertain is True
        assert result.lines[-1].box == (20, 556, 800, 633)
    else:
        assert len(result.lines) == 2
        assert all(line.box is None for line in result.lines)


@pytest.mark.parametrize('disagreement', ['extra-row', 'reversed-rows', 'reversed-with-different-digit'])
def test_disagreement_about_row_alignment_keeps_text_without_boxes(monkeypatch, disagreement):
    pixels = np.full((620, 900, 3), 245, np.uint8)
    lines = [{'text': 'Bài giải'}, {'text': '38 + 47 = 85 (bút)', 'role': 'EQUATION'}, {'text': 'Đáp số: 85 bút.'}]
    first = {'kind': 'WORK', 'lines': lines}
    other = [*lines, {'text': 'Kiểm tra: 85 - 38 = 47', 'role': 'EQUATION'}] if disagreement == 'extra-row' else lines[::-1]
    if disagreement == 'reversed-with-different-digit':
        other[1] = {'text': '38 + 47 = 86 (bút)', 'role': 'EQUATION'}
    second = {'kind': 'WORK', 'lines': other}
    monkeypatch.setattr(notebook, 'handwriting_rows', lambda _: [(20, 80, 650, 140), (20, 250, 650, 320), (20, 410, 680, 480)])
    cloud = AsyncMock(side_effect=[first, second])
    monkeypatch.setattr(notebook, '_generate', cloud)
    result = asyncio.run(notebook.inspect_notebook(photo(pixels)))
    assert [line.text for line in result.lines] == [line['text'] for line in lines]
    assert cloud.await_count == 2
    assert all(line.uncertain and line.box is None for line in result.lines)


@pytest.mark.asyncio
async def test_inspect_route_uses_real_pixel_bands_to_confirm_only_the_recovered_answer(monkeypatch):
    pixels = np.full((820, 900, 3), 245, np.uint8)
    lines = [{'text': 'Bai giai'}, {'text': '38 + 47 = 85 (but)', 'role': 'EQUATION'}, {'text': 'Dap so: (86 but).'}]
    for y, row in zip((175, 365, 565), lines):
        cv2.putText(pixels, row['text'], (130, y), cv2.FONT_HERSHEY_SIMPLEX, 1.6, (160, 50, 20), 3, cv2.LINE_AA)
    first = {'kind': 'MIXED', 'problemText': 'Tính tổng.', 'lines': lines[:-1]}
    cloud = AsyncMock(side_effect=[first, grouped({**first, 'lines': lines})])
    monkeypatch.setattr(notebook, '_generate', cloud)
    app = FastAPI()
    app.include_router(router)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
        response = await client.post('/inspect', content=photo(pixels), headers={
            'Content-Type': 'image/png', 'X-Internal-API-Key': settings.internal_api_key})

    assert response.status_code == 200
    result = response.json()['lines']
    assert [row['text'] for row in result] == [row['text'] for row in lines]
    assert [row['uncertain'] for row in result] == [False, False, True]
    for row, baseline in zip(result, (175, 365, 565)):
        _, top, _, bottom = row['box']
        assert top < baseline / 820 * 1000 < bottom
    assert cloud.await_count == 2
