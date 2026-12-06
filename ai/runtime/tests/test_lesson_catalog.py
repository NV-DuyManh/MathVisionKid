"""Catalog reuse is never a substitute for original source, math or access checks."""
import asyncio
import io
import importlib
import importlib.util
import json
import sqlite3
import threading
import time
import wave
from fractions import Fraction
from unittest.mock import AsyncMock
from uuid import uuid4
import pytest
from app.config import settings
from app.tutoring import catalog,lesson,narration
from app.tutoring.catalog_store import CatalogStore
from _lesson_test_data import garden_candidate,mock_generation

SOURCE='Vườn cây có 1/3 số cây là cây táo, 2/5 số cây là cây xoài, còn lại là cây cam. Biết có 16 cây cam. Hỏi có tất cả bao nhiêu cây?'


@pytest.fixture
def enabled(tmp_path,monkeypatch):
    monkeypatch.setattr(settings,'lesson_catalog_enabled',True)
    monkeypatch.setattr(settings,'lesson_catalog_path',str(tmp_path/'private.sqlite3'))
    # Private-cache isolation is separate from the explicitly public inventory.
    monkeypatch.setattr(catalog, 'published_entries', lambda: ('', {}))
    # These cases exercise generation/review caching, independently of optional
    # exact solvers, whose catalog integration is checked in its own suite.
    for name in ('fraction_remainder','digit_append'):
        module='app.tutoring.'+name
        if importlib.util.find_spec(module):monkeypatch.setattr(importlib.import_module(module),'verified_plan',lambda _:None)
    return catalog.store()


def request(owner='pupil-a',source=SOURCE,**options):
    return lesson.LessonRequest(owner=owner,problemText=source,problemConfirmed=True,**options)


@pytest.mark.asyncio
async def test_model_reviewed_plan_is_shared_before_any_answer(enabled,monkeypatch):
    cloud=mock_generation(monkeypatch,garden_candidate())
    first=await lesson.start_lesson(request())
    assert first.completed == [] and not enabled.audit()['groups']
    monkeypatch.setattr(lesson,'MAX_ACTIVE_PREPARATIONS',0)
    second=await lesson.start_lesson(request(owner='another-child',source=SOURCE.replace('Vườn cây','Vườn\n cây'),
        operationId=str(uuid4())))
    assert first.sessionId!=second.sessionId and cloud.await_count==2
    assert first.step.expression==second.step.expression and second.completed==[] and second.revision==0
    # A random session identifier may contain "60" without leaking the answer.
    # Inspect the pupil-facing payload, excluding only that opaque identifier.
    assert not second.preparingMath and second.stepIndex==0 and '60' not in second.model_dump_json(exclude={'sessionId'})
    assert catalog.store(shared=True).audit()['groups'][0]['hits']==1


@pytest.mark.asyncio
async def test_fraction_division_keeps_checked_answer_after_persistent_catalog_reopen(enabled, monkeypatch):
    source = 'Câu 2. Tính giá trị của biểu thức. 1 (1)/(3) + (5)/(8) : (7)/(2)'
    cloud = AsyncMock(side_effect=AssertionError('Exact exercise must not use a model'))
    monkeypatch.setattr(lesson, 'generate_plan', cloud)
    req = request(source=source)
    first = await lesson.checked_plan(req)
    assert lesson.calculate_exact(first.steps[0].expression) == Fraction(127, 84)
    # A new store/connection still reads the checked plan; block regeneration.
    monkeypatch.setattr('app.tutoring.short_math.verified_plan', lambda _: pytest.fail('Catalog miss'))
    second = await lesson.checked_plan(req)
    assert second.steps[0].expression == first.steps[0].expression
    assert catalog.load_plan(request(owner='another-child', source=source)).steps[0].expression == first.steps[0].expression
    assert cloud.await_count == 0


@pytest.mark.asyncio
async def test_other_owner_changed_number_unit_and_relation_do_not_reuse(enabled,monkeypatch):
    mock_generation(monkeypatch,garden_candidate());await lesson.checked_plan(request())
    for source in [SOURCE.replace('16','20'),SOURCE.replace('cây cam. Hỏi','quả cam. Hỏi'),SOURCE.replace('còn lại','nhiều hơn')]:
        assert catalog.load_plan(request(owner='another-child',source=source)) is None
    assert catalog.load_plan(request(owner='another-child')) is not None
    assert catalog.normalized_source('2/3')!=catalog.normalized_source('2/5')
    assert catalog.normalized_source('1,25')!=catalog.normalized_source('125')


@pytest.mark.asyncio
async def test_three_students_share_teaching_but_keep_progress_separate(enabled, monkeypatch):
    from fastapi import FastAPI
    from httpx import ASGITransport, AsyncClient
    from app.api import tutor

    monkeypatch.setattr(tutor.media_preparation, 'schedule', lambda *_: None)
    app = FastAPI()
    app.include_router(tutor.router)
    headers = {'X-Internal-API-Key': settings.internal_api_key}
    first, second, third = (
        request(owner='student-a', source='15,5 + 7,2 ='),
        request(owner='student-b', source='15,5 + 7,2 ='),
        request(owner='student-c', source='15,5 + 7,3 ='),
    )

    async with AsyncClient(transport=ASGITransport(app=app), base_url='http://test', headers=headers) as client:
        async def post(path, data, expected=200):
            response = await client.post(path, json=data)
            assert response.status_code == expected
            return response.json()

        a = await post('/lesson', first.model_dump())
        turn = {'owner': first.owner, 'sessionId': a['sessionId'], 'revision': 0}
        assert (await post('/lesson/answer', {**turn, 'hint': True}))['status'] == 'HINT'
        assert (await post('/lesson/answer', {**turn, 'answer': '22,8'}))['status'] == 'TRY_AGAIN'
        assert (await post('/lesson/answer', {**turn, 'answer': '22,7'}))['status'] == 'COMPLETE'
        await post('/lesson/answer', {**turn, 'answer': '22,7'}, expected=409)

        b = await post('/lesson', second.model_dump())
        c = await post('/lesson', third.model_dump())
        assert len({a['sessionId'], b['sessionId'], c['sessionId']}) == 3
        assert b['step'] == a['step']
        for owner in (second.owner, third.owner):
            await post('/lesson/resume', {'owner': owner, 'sessionId': a['sessionId'],
                                        'problemText': first.problemText}, expected=410)
            await post('/lesson/answer', {**turn, 'owner': owner, 'answer': '22,7'}, expected=410)

        c_turn = {'owner': third.owner, 'sessionId': c['sessionId'], 'revision': 0}
        assert (await post('/lesson/answer', {**c_turn, 'answer': '22,7'}))['status'] == 'TRY_AGAIN'
        assert (await post('/lesson/answer', {**c_turn, 'answer': '22,8'}))['status'] == 'COMPLETE'
        resumed = await post('/lesson/resume', {'owner': second.owner, 'sessionId': b['sessionId'],
                                               'problemText': second.problemText})
        assert resumed['status'] == 'READY' and resumed['completed'] == [] and resumed['revision'] == 0
    assert sum(group['hits'] for group in catalog.store(shared=True).audit()['groups']) == 1


@pytest.mark.asyncio
async def test_verified_arithmetic_reuses_plan_and_fixed_audio_between_accounts(enabled, monkeypatch):
    from app.tutoring import media_preparation, short_math
    from app.tutoring.plan_preparation import SourceDraft

    source = '15,5 + 7,2 ='
    await lesson.checked_plan(SourceDraft(owner='pupil-a', problemText=source))
    assert not catalog.store(shared=True).audit()['groups']
    first = await lesson.start_lesson(request(source=source))
    assert catalog.store(shared=True).audit()['groups'][0]['kind'] == 'plan'
    render = AsyncMock(side_effect=AssertionError('A checked calculation does not need a model'))
    monkeypatch.setattr(lesson, 'generate_plan', render)
    solver = short_math.verified_plan
    monkeypatch.setattr(short_math, 'verified_plan', lambda _: pytest.fail('Shared plan missed'))
    second = await lesson.start_lesson(request(owner='pupil-b', source=source))
    monkeypatch.setattr(short_math, 'verified_plan', solver)
    assert first.sessionId != second.sessionId and second.completed == [] and second.revision == 0
    assert catalog.load_plan(request(owner='pupil-b', source='15,5 + 7,3 =')) is None
    assert catalog.load_plan(request(owner='pupil-b', source=source, workText='15 + 7 = 22', workConfirmed=True)) is None

    turn = narration.NarrationRequest(owner='pupil-a', sessionId=first.sessionId, revision=0,
        paragraphs=media_preparation.script_for_step(first.step))
    other = turn.model_copy(update={'owner':'pupil-b','sessionId':second.sessionId})
    sound = wav()
    calls = []
    def render_audio(parts, voice, *args, **kwargs):
        calls.append((parts, voice))
        return sound
    monkeypatch.setattr(narration, 'render_audio', render_audio)
    assert narration.narrate(turn) == narration.narrate(other) == sound
    assert len(calls) == 1
    narration._cache.clear()
    monkeypatch.setattr(narration, '_prepare_slots', threading.BoundedSemaphore(0))
    assert narration.prepare_narration(other)['phase'] == 'ready'
    assert narration.narration_status(other)['phase'] == 'ready'
    assert narration.narrate(other) == sound
    assert len(calls) == 1
    assert narration.narrate(other.model_copy(update={'voice':'vi-VN-HoaiMyNeural'})) == sound
    assert len(calls) == 2
    with pytest.raises(lesson.LessonExpired):
        narration.narrate(turn.model_copy(update={'owner':'pupil-b'}))

    reply = ['Lời hỏi riêng chỉ có ở phiên đầu.']
    lesson.remember_narration(lesson._sessions[first.sessionId], reply)
    private_turn = turn.model_copy(update={'paragraphs':reply})
    assert narration.narrate(private_turn) == sound
    assert catalog.load_audio(private_turn) == sound
    assert catalog.load_audio(other.model_copy(update={'paragraphs':reply}), shared_source=source) is None
    with pytest.raises(ValueError):
        narration.narrate(other.model_copy(update={'paragraphs':reply}))
    finished = lesson.answer_lesson(lesson.TurnRequest(owner='pupil-a', sessionId=first.sessionId, revision=0, answer='22,7'))
    assert finished.status == 'COMPLETE'
    solution = media_preparation.script_for_review(finished.completed)
    with pytest.raises(ValueError):
        narration.narrate(other.model_copy(update={'paragraphs':solution}))
    assert lesson._sessions[second.sessionId].completed == []
    assert {row['kind']: row['entries'] for row in catalog.store(shared=True).audit()['groups']} == {'audio': 2, 'plan': 1}
    assert render.await_count == 0


@pytest.mark.parametrize('source', ['Bài này có ghi liên hệ test@example.test.', 'Xem đề tại https://example.test/.', 'Tính 15 + [?].'])
def test_shared_source_obeys_existing_public_text_boundary(source):
    from app.tutoring.plan_preparation import SourceDraft
    draft = SourceDraft.model_construct(owner='qa-pupil',problemText=source,workText='')
    assert not catalog.shared_problem_only(draft)


@pytest.mark.asyncio
async def test_verified_word_problem_is_shared_before_any_student_answer(enabled, monkeypatch):
    from app.tutoring import media_preparation, short_math
    from app.tutoring.plan_preparation import SourceDraft

    source = (
        'Một chuyến đi của trường cho 18 học sinh hết tổng cộng 900 bảng Anh, gồm tiền đi lại, ăn uống và khách sạn. '
        'Tiền đi lại của mỗi học sinh là 21 bảng Anh và tiền ăn của mỗi học sinh là 14 bảng Anh. '
        'Hỏi tiền khách sạn cho một học sinh là bao nhiêu bảng Anh?'
    )
    draft = SourceDraft(owner='pupil-a', problemText=source)
    await lesson.checked_plan(draft)
    assert not catalog.store(shared=True).path.exists()

    first = await lesson.start_lesson(request(source=source))
    assert first.revision == 0 and first.completed == []
    assert {row['kind']: row['entries'] for row in catalog.store(shared=True).audit()['groups']} == {'plan': 1}
    assert catalog.load_plan(request(owner='pupil-b', source=source.replace('900', '918'))) is None
    assert catalog.load_plan(request(owner='pupil-b', source=source, workText='378', workConfirmed=True)) is None

    def unexpected_solver(*args, **kwargs):
        pytest.fail('The second account must use the saved word problem')
    monkeypatch.setattr(short_math, 'verified_plan', unexpected_solver)
    second = await lesson.start_lesson(request(owner='pupil-b', source=source))
    assert second.sessionId != first.sessionId and second.revision == 0 and second.completed == []

    part = media_preparation.script_for_step(first.step)
    render_calls = []
    sound = wav()
    def render(parts, *args, **kwargs):
        render_calls.append(parts)
        return sound
    monkeypatch.setattr(narration, 'render_audio', render)
    speech = narration.NarrationRequest(owner='pupil-a', sessionId=first.sessionId, revision=0, paragraphs=part)
    assert narration.narrate(speech) == sound
    assert narration.narrate(speech.model_copy(update={'owner':'pupil-b','sessionId':second.sessionId})) == sound
    assert render_calls == [part]

    for opened, owner in ((first, 'pupil-a'), (second, 'pupil-b')):
        for expected in ('378', '252', '270', '15'):
            opened = lesson.answer_lesson(lesson.TurnRequest(owner=owner, sessionId=opened.sessionId,
                revision=opened.revision, answer=expected))
            assert opened.completed[-1].answer == expected
        assert opened.status == 'COMPLETE'


@pytest.mark.asyncio
async def test_work_and_unconfirmed_drafts_are_not_collected(enabled,monkeypatch):
    mock_generation(monkeypatch,garden_candidate());plan=await lesson.checked_plan(request())
    assert catalog.load_plan(request(workText='1+1=2',workConfirmed=True)) is None
    from app.tutoring.plan_preparation import SourceDraft
    changed_source = SOURCE.replace('16', '20')
    catalog.save_plan(SourceDraft(owner='draft',problemText=changed_source),plan)
    assert catalog.load_plan(request(owner='draft',source=changed_source)) is None


@pytest.mark.asyncio
async def test_shared_worksheet_part_cannot_be_read_as_another_part_or_as_whole(enabled, monkeypatch):
    from app.tutoring import short_math
    from test_short_math import UNIT_WORKSHEET

    original = request(source=UNIT_WORKSHEET, worksheetPart='a', operationId=str(uuid4()))
    first, replay = await asyncio.gather(lesson.start_lesson(original), lesson.start_lesson(original))
    assert replay.sessionId == first.sessionId
    assert catalog.load_plan(request(owner='pupil-b',source=UNIT_WORKSHEET,worksheetPart='b')) is None
    assert catalog.load_plan(request(owner='pupil-b',source=UNIT_WORKSHEET)) is None
    def unexpected_solver(*args, **kwargs):
        pytest.fail('The shared worksheet part should bypass the solver')
    monkeypatch.setattr(short_math, 'unit_worksheet', unexpected_solver)
    second = await lesson.start_lesson(request(owner='pupil-b',source=UNIT_WORKSHEET,worksheetPart='a'))
    assert first.sessionId != second.sessionId and second.completed == []
    assert second.step.title == first.step.title
    assert lesson.answer_lesson(lesson.TurnRequest(owner='pupil-b',sessionId=second.sessionId,revision=0,answer='18,36')).status == 'COMPLETE'


@pytest.mark.asyncio
async def test_no_failed_generation_is_cached(enabled,monkeypatch):
    monkeypatch.setattr(lesson,'generate_plan',AsyncMock(side_effect=lesson.TutorUnavailable('validation')))
    with pytest.raises(lesson.TutorUnavailable):await lesson.checked_plan(request())
    assert enabled.audit()['groups']==[]


@pytest.mark.asyncio
async def test_initial_private_boundary_survives_roundtrip_and_policy_change_misses(enabled,monkeypatch):
    plan=lesson.Plan.model_validate(garden_candidate())
    plan.steps[0].initialGuidance=['Em đọc các phần cây đã cho, cộng hai phân số để tìm phần cây táo và xoài.']
    catalog.save_plan(request(),plan)
    loaded=catalog.load_plan(request())
    assert loaded.steps[0].initialGuidance==plan.steps[0].initialGuidance
    monkeypatch.setattr(catalog,'policy',lambda kind:'new-validation-policy')
    assert catalog.load_plan(request()) is None


@pytest.mark.asyncio
async def test_corrupt_or_now_invalid_plan_is_rejected_and_generation_continues(enabled,monkeypatch):
    plan=lesson.Plan.model_validate(garden_candidate());catalog.save_plan(request(),plan)
    scope,key=catalog.identity('pupil-a',catalog.normalized_source(SOURCE))
    bad=plan.model_dump();bad['steps'][0]['expression']='99999+1'
    enabled.put('plan',scope,key,catalog.policy('plan'),json.dumps(bad).encode())
    assert catalog.load_plan(request()) is None
    assert enabled.audit()['groups']==[]
    mock_generation(monkeypatch,garden_candidate());assert await lesson.checked_plan(request())


def wav():
    output=io.BytesIO()
    with wave.open(output,'wb') as data:
        data.setnchannels(1);data.setsampwidth(2);data.setframerate(16000);data.writeframes(b'\x01\x00'*8000)
    return output.getvalue()


def test_audio_reuse_across_sessions_keeps_voice_text_owner_and_permissions(enabled,monkeypatch):
    source=lesson.Plan.model_validate(garden_candidate())
    first=lesson.Session('pupil-a',source,time.monotonic()+60,narration_texts=['Đọc đúng dữ kiện đã cho.'])
    second=lesson.Session('pupil-a',source,time.monotonic()+60,narration_texts=['Đọc đúng dữ kiện đã cho.'])
    sid1='catalog-voice-session-a-12345';sid2='catalog-voice-session-b-12345'
    monkeypatch.setitem(lesson._sessions,sid1,first);monkeypatch.setitem(lesson._sessions,sid2,second)
    turn=narration.NarrationRequest(owner='pupil-a',sessionId=sid1,revision=0,paragraphs=['Đọc đúng dữ kiện đã cho.'])
    data=wav();monkeypatch.setattr(narration,'render_audio',lambda *args,**kwargs:data)
    assert narration.narrate(turn)==data
    narration._cache.clear()
    monkeypatch.setattr(narration,'render_audio',lambda *args,**kwargs:pytest.fail('Must reuse exact saved audio'))
    assert narration.narrate(turn.model_copy(update={'sessionId':sid2}))==data
    assert catalog.load_audio(turn.model_copy(update={'voice':'vi-VN-HoaiMyNeural'})) is None
    assert catalog.load_audio(turn.model_copy(update={'paragraphs':['Nội dung khác.']})) is None
    with pytest.raises(lesson.LessonExpired):narration.narrate(turn.model_copy(update={'owner':'another-child'}))
    second.narration_texts=[]
    with pytest.raises(ValueError):narration.narrate(turn.model_copy(update={'sessionId':sid2}))
    narration._cache.clear()


def test_two_voices_can_initialize_an_empty_catalog_together(tmp_path):
    import threading
    from concurrent.futures import ThreadPoolExecutor

    for trial in range(12):
        gate=threading.Barrier(2)
        path=tmp_path/str(trial)/'new.sqlite3'
        def access(voice):
            store=CatalogStore(path)
            gate.wait(timeout=2)
            assert store.get('audio','synthetic-owner',voice,'policy') is None
            data=voice.encode()
            store.put('audio','synthetic-owner',voice,'policy',data)
            return store.get('audio','synthetic-owner',voice,'policy')
        with ThreadPoolExecutor(max_workers=2) as pool:
            assert list(pool.map(access,['male','female']))==[b'male',b'female']


def test_catalog_setup_wait_is_bounded_and_recovers_after_contention(tmp_path,monkeypatch):
    import threading
    from app.tutoring import catalog_store
    lock=threading.Lock()
    monkeypatch.setattr(catalog_store,'_schema_lock',lock)
    store=CatalogStore(tmp_path/'private.sqlite3')
    lock.acquire()
    try:
        with pytest.raises(sqlite3.OperationalError,match='initialization busy'):
            store.get('audio','owner','male','policy')
    finally:
        lock.release()
    store.put('audio','owner','male','policy',b'complete')
    assert store.get('audio','owner','male','policy')==b'complete'


def test_second_voice_waits_for_first_schema_setup(tmp_path, monkeypatch):
    from concurrent.futures import ThreadPoolExecutor, TimeoutError
    from threading import Event
    from app.tutoring import catalog_store

    connect = sqlite3.connect
    initializing = Event()
    release = Event()

    def slow_first_connect(path, **options):
        if catalog_store._schema_lock.locked() and not initializing.is_set():
            initializing.set()
            assert release.wait(2)
        return connect(path, **options)

    monkeypatch.setattr(sqlite3, 'connect', slow_first_connect)
    store = CatalogStore(tmp_path / 'new.sqlite3')
    with ThreadPoolExecutor(max_workers=2) as pool:
        first = pool.submit(store.put, 'audio', 'owner', 'male', 'policy', b'male')
        try:
            assert initializing.wait(2)
            second = pool.submit(store.put, 'audio', 'owner', 'female', 'policy', b'female')
            # The old 150 ms lock budget returns a failure while a healthy
            # cold initialization is still in progress.
            with pytest.raises(TimeoutError):
                second.result(timeout=.25)
        finally:
            release.set()
        first.result()
        second.result()
    assert store.get('audio', 'owner', 'male', 'policy') == b'male'
    assert store.get('audio', 'owner', 'female', 'policy') == b'female'


def test_initialized_catalog_does_not_wait_for_another_database_setup(tmp_path,monkeypatch):
    import threading
    from app.tutoring import catalog_store
    path=tmp_path/'ready.sqlite3'
    CatalogStore(path).put('audio','owner','male','policy',b'complete')
    lock=threading.Lock()
    monkeypatch.setattr(catalog_store,'_schema_lock',lock)
    with lock:
        # Separate instances/connections are used by the two voice workers.
        store=CatalogStore(path)
        assert store.get('audio','owner','male','policy')==b'complete'
        store.put('audio','owner','female','policy',b'also-complete')
        assert store.get('audio','owner','female','policy')==b'also-complete'
    with sqlite3.connect(path) as db:
        assert db.execute('PRAGMA journal_mode').fetchone()[0]=='wal'


@pytest.mark.asyncio
async def test_background_draft_collected_only_when_confirmed_session_consumes_it(enabled,monkeypatch):
    from app.tutoring.plan_preparation import SourceDraft
    from app.tutoring import plan_preparation
    cloud=mock_generation(monkeypatch,garden_candidate())
    draft=await lesson.checked_plan(SourceDraft(owner='pupil-a',problemText=SOURCE))
    assert enabled.audit()['groups']==[]
    monkeypatch.setattr(plan_preparation,'prepared_plan',AsyncMock(return_value=draft))
    response=await lesson.start_lesson(request())
    assert response.completed==[] and cloud.await_count==2
    assert catalog.load_plan(request()) is not None


def test_damaged_audio_falls_back_and_is_removed(enabled):
    req=narration.NarrationRequest(owner='pupil-a',sessionId='catalog-voice-session-123456',revision=0,paragraphs=['Nội dung đã cấp quyền.'])
    catalog.save_audio(req,b'broken-but-hash-consistent-wav')
    assert catalog.load_audio(req) is None
    assert enabled.audit()['groups']==[]


@pytest.mark.asyncio
async def test_catalog_unavailable_falls_back_without_breaking_lesson(enabled,monkeypatch):
    monkeypatch.setattr(settings,'lesson_catalog_path',str(enabled.path.parent))
    cloud=mock_generation(monkeypatch,garden_candidate())
    assert await lesson.checked_plan(request())
    assert cloud.await_count==2


def test_expired_bitrot_lru_and_byte_budget_are_bounded(tmp_path):
    store=CatalogStore(tmp_path/'state.sqlite3',max_entries=2,max_audio_bytes=6)
    store.put('plan','owner','a','v',b'one');store.put('plan','owner','b','v',b'two')
    assert store.get('plan','owner','a','v')==b'one'
    store.put('plan','owner','c','v',b'three');assert store.get('plan','owner','b','v') is None
    store.put('audio','owner','a','v',b'1234');store.put('audio','owner','b','v',b'5678')
    assert store.get('audio','owner','a','v') is None
    assert store.audit()['groups'][0]['bytes']<=6
    from contextlib import closing
    with closing(sqlite3.connect(store.path)) as db,db:
        db.execute("UPDATE entries SET expires=0 WHERE key='a'")
        db.execute("UPDATE entries SET digest='broken' WHERE key='c'")
    assert store.get('plan','owner','a','v') is None
    assert store.get('plan','owner','c','v') is None


@pytest.mark.asyncio
async def test_unexpected_sql_payload_type_is_removed_without_breaking_generation(enabled,monkeypatch):
    from contextlib import closing
    scope,key=catalog.identity('pupil-a',catalog.normalized_source(SOURCE))
    enabled.put('plan',scope,key,catalog.policy('plan'),b'checked')
    with closing(sqlite3.connect(enabled.path)) as db,db:
        db.execute("UPDATE entries SET payload='damaged-text-column'")
    assert enabled.audit()['corrupt']==1
    mock_generation(monkeypatch,garden_candidate())
    assert await lesson.checked_plan(request())
    assert enabled.audit()['corrupt']==0
