"""The private preparation command must produce keys the running APIs use."""
from hashlib import sha256
import json
from types import SimpleNamespace

import pytest

from app.config import settings
from app.tutoring import catalog, lesson, narration
from app.tutoring.audio_cues import join_pcm
from scripts import prepare_rice_audio as rice


def test_plan_is_ready_before_reading_and_keeps_source_boundary(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, 'tutor_transcript_dir', tmp_path)
    monkeypatch.setattr(settings, 'lesson_catalog_enabled', True)
    monkeypatch.setattr(settings, 'lesson_catalog_path', str(tmp_path / 'empty.sqlite3'))
    assert not rice.prepare_plan(tmp_path, True)
    assert rice.prepare_plan(tmp_path, False)
    assert rice.prepare_plan(tmp_path, True)
    request = lesson.LessonRequest(owner='student', problemText=rice.SOURCE, problemConfirmed=True)
    plan = catalog.load_ready_plan(request)
    assert plan._shared_teaching and len(plan.steps) == 2
    assert catalog.load_ready_plan(request.model_copy(update={'problemText': rice.SOURCE.replace('10 kg', '12 kg')})) is None


@pytest.mark.parametrize('voice', rice.SPEECH_VOICES)
def test_issued_scripts_include_exact_review_newlines_summary_and_both_quotes(voice):
    items = rice.inventory(voice)
    examples = json.loads(rice.EXAMPLES.read_text(encoding='utf-8'))['grade-3-rice-work-review:easy']
    for part in ('step-1', 'solution'):
        request = SimpleNamespace(voice=voice, useFallback=False, paragraphs=[examples[part]])
        name = sha256(catalog.audio_text(request).encode()).hexdigest() + '.wav'
        assert items[rice.Path('quiz-audio') / name] == [examples[part]]
    summary = lesson.source_summary(rice.SOURCE)
    assert ['Đề bài đã cho.', *summary.givens, 'Điều cần tìm.', summary.question] in items.values()
    for quote in (summary.givens[0], summary.question):
        assert any(parts[-1].startswith(f'Đúng hay sai: «{quote}»') for parts in items.values())
    assert any('10 ÷ 2 = 5 (kg)' in parts and '5 × 7 = 35 (kg)' in parts for parts in items.values())


def test_verify_never_renders_or_accepts_incomplete_audio(tmp_path, monkeypatch):
    def no_synthesis(*args, **kwargs):
        pytest.fail('Verification tried to use a speech provider')

    monkeypatch.setattr(narration, 'render_audio', no_synthesis)
    voice, other = rice.SPEECH_VOICES
    assert not rice.prepare(tmp_path, voice, True)
    for name, parts in rice.inventory(voice).items():
        asset = tmp_path / name
        asset.parent.mkdir(exist_ok=True)
        asset.write_bytes(join_pcm([b'\x10\x00' * 3200] * len(parts), list(range(len(parts)))))
    assert rice.prepare(tmp_path, voice, True)
    assert not rice.prepare(tmp_path, other, True)
    asset.write_bytes(b'RIFF')
    assert not rice.prepare(tmp_path, voice, True)
