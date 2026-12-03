"""Git-shipped exercises work on fresh machines, without sharing pupil state."""
import importlib.util
import json
from pathlib import Path
from fractions import Fraction
from unittest.mock import AsyncMock

import pytest
from app.config import settings
from pydantic import ValidationError
from app.tutoring import catalog, lesson, public_source_library


@pytest.fixture
def published(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, 'lesson_catalog_enabled', True)
    monkeypatch.setattr(settings, 'lesson_catalog_path', str(tmp_path/'new-machine.sqlite3'))
    catalog.published_entries.cache_clear()
    yield json.loads(catalog.PUBLIC_CATALOG.read_text(encoding='utf-8'))
    catalog.published_entries.cache_clear()


def test_shipped_inventory_matches_current_math_and_independent_reference_answers():
    path = Path(__file__).resolve().parents[1]/'scripts/refresh_published_catalog.py'
    spec = importlib.util.spec_from_file_location('public_inventory_check', path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    assert module.verify() == 81
    assert not module.equivalent('18 3/100', '1 83/100')


@pytest.mark.asyncio
async def test_fresh_accounts_and_fresh_local_storage_reuse_all_published_plans(published, monkeypatch, tmp_path):
    cloud = AsyncMock(side_effect=AssertionError('Published exercises must not call a model'))
    monkeypatch.setattr(lesson, 'generate_plan', cloud)
    # Force a cache miss to fail; only the bundled plan can satisfy this request.
    monkeypatch.setattr('app.tutoring.short_math.verified_plan', lambda _: pytest.fail('Published catalog missed'))
    for machine in ('machine-a', 'machine-b'):
        monkeypatch.setattr(settings, 'lesson_catalog_path', str(tmp_path/machine/'private.sqlite3'))
        for row in published['entries']:
            req = lesson.LessonRequest(owner=machine, problemText=row['problemText'], problemConfirmed=True)
            plan = await lesson.checked_plan(req)
            assert catalog.plan_payload(plan) == row['plan']
            assert catalog.store().audit()['groups'] == []
    cloud.assert_not_awaited()


def test_published_plans_do_not_share_progress_or_match_changed_source_work_and_disabled_cache(published, monkeypatch):
    source = published['entries'][0]['problemText']
    req = lesson.LessonRequest(owner='new-pupil', problemText=source, problemConfirmed=True)
    first = catalog.load_plan(req)
    first.steps[0].expression = '99999+1'
    assert catalog.load_plan(req).steps[0].expression != first.steps[0].expression
    assert catalog.load_plan(req.model_copy(update={'problemText': source.replace('724', '725')})) is None
    assert catalog.load_plan(req.model_copy(update={'workText': '1+1=2', 'workConfirmed': True})) is None
    monkeypatch.setattr(settings, 'lesson_catalog_enabled', False)
    assert catalog.load_plan(req) is None


def test_reviewed_plan_takes_priority_over_valid_private_copy(published):
    row = published['entries'][0]
    req = lesson.LessonRequest(owner='pupil', problemText=row['problemText'], problemConfirmed=True)
    private = lesson.Plan.model_validate(row['plan'])
    private.steps[0].explanation = 'Em tính cẩn thận rồi xem lại phép tính.'
    lesson.validate_plan(private, req, lesson.formula_constants(req.problemText))
    catalog.save_plan(req, private)
    assert catalog.plan_payload(catalog.load_plan(req)) == row['plan']
    assert catalog.store().audit()['groups'][0]['hits'] == 0


@pytest.mark.parametrize('damage', ['stale', 'invalid-json', 'private-field', 'bad-plan'])
def test_stale_or_damaged_public_data_never_breaks_normal_checked_generation(published, monkeypatch, tmp_path, damage):
    source = published['entries'][0]['problemText']
    if damage == 'stale': published['validationPolicy'] = 'old-version'
    elif damage == 'private-field': published['entries'][0]['owner'] = 'private-account'
    elif damage == 'bad-plan': published['entries'][0]['plan']['steps'][0]['expression'] = '99999+1'
    path = tmp_path/'published.json'
    path.write_text('{' if damage == 'invalid-json' else json.dumps(published), encoding='utf-8')
    monkeypatch.setattr(catalog, 'PUBLIC_CATALOG', path)
    req = lesson.LessonRequest(owner='new-pupil', problemText=source, problemConfirmed=True)
    assert catalog.load_plan(req) is None


def test_validation_policy_is_identical_for_windows_and_linux_checkout(monkeypatch):
    baseline = catalog.policy.__wrapped__('plan')
    read = Path.read_bytes
    monkeypatch.setattr(Path, 'read_bytes', lambda path: read(path).replace(b'\r\n', b'\n').replace(b'\n', b'\r\n'))
    assert catalog.policy.__wrapped__('plan') == baseline


PUBLIC_BOX = (
    'Hộp thứ nhất nặng 1 1/4 ki-lô-gam. Hộp thứ hai nặng 1,4 ki-lô-gam. '
    'Hỏi khối lượng hai hộp chênh nhau bao nhiêu ki-lô-gam?'
)


@pytest.mark.asyncio
@pytest.mark.parametrize('source', [
    PUBLIC_BOX,
    PUBLIC_BOX.replace('1 1/4', '1¼'),
    PUBLIC_BOX.replace('1 1/4', '1 1⁄4').replace('. Hộp', '.\nHộp'),
])
async def test_reviewed_public_source_is_reused_across_accounts(published, monkeypatch, source):
    def deny_private_cache(*args, **kwargs):
        pytest.fail('Matching public source must not consult the private cache')
    monkeypatch.setattr(catalog, '_operation', deny_private_cache)
    monkeypatch.setattr(lesson, 'generate_plan', AsyncMock(side_effect=AssertionError('Provider called')))
    for owner in ('source-pupil-a', 'source-pupil-b'):
        req = lesson.LessonRequest(owner=owner, problemText=source, problemConfirmed=True,
                                   guidedUnderstanding=True)
        plan = await lesson.checked_plan(req)
        result = await lesson.start_lesson(req)
        assert result.revision == 0 and result.completed == [] and result.conclusion == ''
        values = []
        for stage in plan.steps:
            values.append(str(lesson.calculate_exact(lesson.expression_at(stage, values))))
        assert list(map(Fraction, values)) == [Fraction(5, 4), Fraction(3, 20)]
        assert plan.steps[-1].unit == 'kg'
        session = lesson._sessions[result.sessionId]
        for step in session.plan.steps[:result.understandingSteps]:
            result = lesson.answer_lesson(lesson.TurnRequest(
                owner=owner, sessionId=result.sessionId, revision=result.revision, answer=step.correctChoice))
        for answer in ('1,25', '0,15'):
            result = lesson.answer_lesson(lesson.TurnRequest(
                owner=owner, sessionId=result.sessionId, revision=result.revision, answer=answer))
        assert result.status == 'COMPLETE' and result.conclusion == 'Đáp số: 0,15 kg.'
        plan.steps[-1].title = 'Thay đổi trong một phiên'


@pytest.mark.parametrize('source', [
    PUBLIC_BOX.replace('1,4', '1,5'),
    PUBLIC_BOX.replace('ki-lô-gam?', 'gam?'),
    PUBLIC_BOX.replace('chênh nhau', 'cộng lại'),
    PUBLIC_BOX.replace('1 1/4', '11/4'),
    PUBLIC_BOX + ' Tên học sinh: Ví dụ.',
    PUBLIC_BOX + ' Tính tiếp khối lượng của cả hai hộp.',
])
def test_close_sources_cannot_reuse_the_public_plan(published, source):
    request = lesson.LessonRequest(owner='candidate', problemText=source, problemConfirmed=True)
    assert catalog.load_plan(request) is None


def test_public_source_never_replaces_pupil_work(published):
    request = lesson.LessonRequest(owner='candidate', problemText=PUBLIC_BOX, problemConfirmed=True,
                                   workText='Em lấy hộp nặng hơn trừ hộp nhẹ hơn.', workConfirmed=True)
    assert catalog.load_plan(request) is None



def test_public_source_rejects_uncertain_ocr():
    uncertain = PUBLIC_BOX.replace('1 1/4', '1[?]/4')
    assert public_source_library.lookup(uncertain) is None
    with pytest.raises(ValidationError, match='Clarify unread source'):
        lesson.LessonRequest(owner='candidate', problemText=uncertain, problemConfirmed=True)


@pytest.mark.parametrize(('source', 'answer'), [
    ('456-385=?', '71'),
    ('12*3*10=?', '360'),
    ('1⁄3 − 1∕9 = ?', '2/9'),
])
def test_public_arithmetic_matches_supported_print_notation(source, answer):
    plan = public_source_library.lookup(source)
    assert plan is not None
    assert lesson.calculate_exact(plan.steps[0].expression) == Fraction(answer)


def test_all_bundled_source_packs_pass_exact_math_and_unit_checks():
    assert len(public_source_library.load_reviewed_sources(public_source_library.SOURCE)) == 9


@pytest.mark.parametrize('damage', ['wrong-answer', 'wrong-unit', 'duplicate', 'extra-field', 'bad-source-url'])
def test_invalid_public_pack_falls_back_without_publishing(damage, tmp_path, monkeypatch):
    source = public_source_library.SOURCE
    data = json.loads(source.read_text(encoding='utf-8'))
    pack = data['packs'][0]
    first = pack['entries'][0]
    if damage == 'wrong-answer':
        first['expectedSteps'][0]['answer'] = '999'
    elif damage == 'wrong-unit':
        first['expectedSteps'][0]['unit'] = 'kg'
    elif damage == 'duplicate':
        pack['entries'].append({**first, 'id': 'duplicate', 'problemText': '456-385=?'})
    elif damage == 'extra-field':
        first['workText'] = 'Private work'
    else:
        pack['sourceUrl'] = 42
    damaged = tmp_path/'invalid.json'
    damaged.write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')
    monkeypatch.setattr(public_source_library, 'SOURCE', damaged)
    public_source_library.entries.cache_clear()
    try:
        with pytest.raises(ValueError):
            public_source_library.load_reviewed_sources(damaged)
        assert public_source_library.lookup(PUBLIC_BOX) is None
    finally:
        public_source_library.entries.cache_clear()
