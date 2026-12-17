"""Prepare and verify the private speech cache for the reviewed rice exercise.

Run from ai/runtime with the same speech provider and ffmpeg as the service.
The destination is the private TUTOR_TRANSCRIPT_DIR. Never export the catalogue,
photos, account data, or a previous student's verdict.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import io
import json
from pathlib import Path
import re
import sys
import time
from types import SimpleNamespace
import wave

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.tutoring import catalog, lesson, media_preparation, narration, short_math
from app.tutoring.audio_cues import join_pcm, read_cues
from app.tutoring.service import TutorUnavailable
from app.tutoring.speech_render import SPEECH_VOICES

ROOT = Path(__file__).resolve().parents[3]
EXAMPLES = ROOT / 'backend/business-api/src/main/resources/tutoring/prepared-example-narration.json'
SOURCE = ('Một cửa hàng gạo trong 2 ngày bán được 10 kg gạo. '
          'Vậy hỏi trong 7 ngày thì cửa hàng đó bán được bao nhiêu kg gạo? '
          'Biết số kg gạo bán được mỗi ngày là như nhau.')


def scripts():
    examples = json.loads(EXAMPLES.read_text(encoding='utf-8'))['grade-3-rice-work-review:easy']
    for part in ('solution', 'step-1'):
        yield 'quiz-audio', [examples[part]]
    summary = lesson.source_summary(SOURCE)
    yield 'lesson-audio', ['Đề bài đã cho.', *summary.givens, 'Điều cần tìm.', summary.question]
    base = lesson.Plan.model_validate(short_math.rice_sales_plan(SOURCE))
    reading = lesson.source_understanding(SOURCE)
    # The true/false step can quote either the fact or the question.
    for index, truth in enumerate(('Đúng', 'Sai')):
        check = reading[-1]
        quote = re.search('«(.*?)»', check.question).group(1)
        replacement = reading[index].correctChoice
        last = check.model_copy(update={
            'question': check.question.replace(quote, replacement),
            'hints': [hint.replace(quote, replacement) for hint in check.hints],
            'correctChoice': truth,
        })
        plan = lesson.prepend_understanding(base, [*reading[:-1], last])
        session = lesson.Session('reviewed-speech', plan, time.monotonic() + 3600,
                                 givens=frozenset(lesson.numeric_values(SOURCE)) | lesson.formula_constants(SOURCE),
                                 problem_text=SOURCE, summary=summary)
        initial, reviews = media_preparation.project_scripts(session)
        for parts in [*initial, *reviews.values()]:
            yield 'lesson-audio', parts
        # stepNarration inserts one opened hint immediately before the question.
        for step in plan.steps:
            session.hint_count = lesson.present('private-projection', session).hintCount
            view = lesson.present('private-projection', session)
            public = view.step
            for hint in view.revealedHints:
                parts = [*(public.guidance or [public.explanation]), hint, public.question]
                yield 'lesson-audio', list(dict.fromkeys(p.strip() for p in parts if p.strip()))
            answer = step.correctChoice if step.choices else str(lesson.calculate_exact(lesson.expression_at(step, session.answers)))
            session.completed.append(lesson.completed_step(step, session, answer))
            session.answers.append(answer)
            session.hint_count = 0


def inventory(voice):
    items = {}
    for directory, paragraphs in scripts():
        if directory == 'quiz-audio':
            # Spring sends a single string with line breaks. quiz_narration
            # hashes that exact string, unlike the normalized lesson request.
            key = catalog.audio_text(SimpleNamespace(voice=voice, useFallback=False, paragraphs=paragraphs))
        else:
            request = narration.NarrationRequest(owner='reviewed-speech', sessionId='reviewed-rice-narration',
                                                 revision=0, voice=voice, paragraphs=paragraphs)
            key = catalog.shared_audio_text(request, SOURCE)
            paragraphs = request.paragraphs
        items[Path(directory) / (sha256(key.encode()).hexdigest() + '.wav')] = paragraphs
    return items


def prepare_plan(directory, verify):
    # Load a checked plan before the first reading step so its issued text can
    # use shared audio immediately, even on a fresh server with an empty DB.
    request = lesson.LessonRequest(owner='reviewed-speech', problemText=SOURCE, workText='', problemConfirmed=True)
    plan = lesson.Plan.model_validate(short_math.rice_sales_plan(SOURCE))
    lesson.validate_plan(plan, request, lesson.formula_constants(SOURCE))
    target = directory / 'plans' / (sha256(catalog.plan_key(request).encode()).hexdigest() + '.json')
    data = json.dumps(catalog.plan_payload(plan), ensure_ascii=False).encode()
    if verify:
        return target.is_file() and target.read_bytes() == data
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_suffix('.tmp')
    temporary.write_bytes(data)
    temporary.replace(target)
    return True


def remember(data, parts, pcm):
    narration.validate_audio(data)
    cues = read_cues(data)
    if len(cues) != len(parts):
        raise ValueError('Missing paragraph cues')
    with wave.open(io.BytesIO(data), 'rb') as audio:
        for text, start, end in zip(parts, cues, [*cues[1:], audio.getnframes()], strict=True):
            audio.setpos(start)
            segment = audio.readframes(end - start)
            if not any(segment):
                raise ValueError('Silent paragraph')
            pcm[text] = segment


def prepare(directory, voice, verify):
    items, pcm, missing = inventory(voice), {}, {}
    for name, paragraphs in items.items():
        try:
            remember((directory / name).read_bytes(), paragraphs, pcm)
        except (FileNotFoundError, ValueError, wave.Error, EOFError):
            missing[name] = paragraphs
    if not verify:
        chunks = {}
        for delay in (0, 2, 5):
            if not missing:
                break
            time.sleep(delay)
            for name, parts in list(missing.items()):
                checkpoint = chunks.setdefault(name, {})
                reused = {i: pcm[p] for i, p in enumerate(parts) if p in pcm}
                try:
                    if len(reused) == len(parts):
                        data = join_pcm(list(reused.values()), list(reused))
                    else:
                        data = narration.render_audio(parts, voice, reused_pcm=reused,
                            checkpoint=(checkpoint.get, checkpoint.__setitem__))
                    remember(data, parts, pcm)
                except (TutorUnavailable, TimeoutError):
                    print(voice, name, 'provider unavailable', flush=True)
                    continue
                target = directory / name
                target.parent.mkdir(parents=True, exist_ok=True)
                temporary = target.with_suffix('.tmp')
                temporary.write_bytes(data)
                temporary.replace(target)
                del missing[name]
                print(voice, name, 'ready', flush=True)
    print(voice, len(items) - len(missing), '/', len(items), 'verified', flush=True)
    return not missing


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path)
    parser.add_argument('--verify-only', action='store_true', help='Fail on missing media without contacting the provider')
    options = parser.parse_args()
    plan_ready = prepare_plan(options.directory, options.verify_only)
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda voice: prepare(options.directory, voice, options.verify_only), SPEECH_VOICES))
    sys.exit(0 if plan_ready and all(results) else 1)
