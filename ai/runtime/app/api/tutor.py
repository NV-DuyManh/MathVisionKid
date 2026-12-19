"""Internal tutoring boundary; public student authentication remains in business-api."""

import secrets
import logging
from math import ceil
from time import monotonic
import hashlib
import os
import re
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import Response, JSONResponse

from app.config import settings
from app.tutoring.service import MAX_IMAGE_BYTES, GuideRequest, GuideResponse, ReadResponse, TutorUnavailable, guide_student, read_problem
from app.tutoring.notebook import NotebookRead, CoachRequest, inspect_notebook, coach_notebook
from app.tutoring.lesson import LessonRequest, TurnRequest, PreparationRequest, LessonResponse, LessonExpired, StaleTurn, start_lesson, answer_lesson, ready_for_answer, lesson_preparation
from app.tutoring.source_clarification import SourceNeedsReview
from app.tutoring.work_review import WorkReviewRequest, WorkReviewResponse, review_work
from app.tutoring.conversation import AskRequest, AskResponse, ExampleAskRequest, Transcript, MAX_AUDIO_BYTES, ask_example, ask_question, transcribe_question
from app.tutoring import narration, media_preparation, quiz_narration, plan_preparation
from app.tutoring import lesson as lesson_module
from app.integrations.gemini.key_pool import get_gemini_pool
from app.tutoring.lesson_followup import ResumeRequest, CheckRequest, resume, comprehension_check
from app.tutoring.quiz_variants import VariantRequest, generate as generate_quiz_variant

router = APIRouter()
logger = logging.getLogger(__name__)
_LOADED_SOURCE_HASH = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
_LOADED_LESSON_HASH = hashlib.sha256(Path(lesson_module.__file__).read_bytes()).hexdigest()


async def require_internal_key(request: Request):
    provided = request.headers.get("X-Internal-API-Key", "")
    if not provided or not secrets.compare_digest(provided.encode(), settings.internal_api_key.encode()):
        raise HTTPException(status_code=401, detail="Không được phép thực hiện yêu cầu này.")


@router.post('/quiz/variant', dependencies=[Depends(require_internal_key)])
async def quiz_variant_endpoint(request: VariantRequest):
    try:
        return await generate_quiz_variant(request)
    except TutorUnavailable:
        raise HTTPException(status_code=503, detail='Đang chuẩn bị câu luyện tập theo bài học.') from None
    except (ValueError, ArithmeticError, SyntaxError, TypeError):
        raise HTTPException(status_code=422, detail='Cần kiểm tra lại dữ kiện để tạo câu luyện tập.') from None


@router.get('/runtime', dependencies=[Depends(require_internal_key)])
def runtime_identity():
    return {
        'pid': os.getpid(),
        'tutorSourceHash': _LOADED_SOURCE_HASH,
        'lessonSourceHash': _LOADED_LESSON_HASH,
        'workflowVersion': 'retained-reading-v1',
        'groq': {'enabled': settings.groq_enabled,
                 'keyCount': len([key for key in settings.groq_api_keys.split(',') if key.strip()]),
                 'model': settings.groq_primary_vision_model},
        'gemini': {'enabled': settings.gemini_enabled,
                   'keyCount': len([key for key in settings.gemini_api_keys.split(',') if key.strip()]),
                   'model': settings.gemini_model},
        'geminiPool': {'state': get_gemini_pool().provider_status, 'activeKeys': get_gemini_pool().active_keys,
                       'uniqueKeys': get_gemini_pool().unique_keys_count} if get_gemini_pool() else None,
    }


@router.post('/quiz/narration', dependencies=[Depends(require_internal_key)])
def quiz_narration_endpoint(request: quiz_narration.QuizNarrationRequest):
    try:
        return Response(quiz_narration.narrate(request), media_type='audio/wav', headers={'Cache-Control': 'no-store'})
    except quiz_narration.SpeechBusy:
        raise HTTPException(status_code=429, detail='Giọng đọc đang bận. Em thử lại sau nhé.') from None
    except Exception:
        raise HTTPException(status_code=503, detail='Em vẫn có thể đọc cách giải bằng chữ nhé.') from None
@router.post('/lesson/resume', response_model=LessonResponse, dependencies=[Depends(require_internal_key)])
def resume_lesson_endpoint(request: ResumeRequest):
    try: return resume(request)
    except LessonExpired as exc: raise HTTPException(status_code=410, detail=str(exc)) from None
    except ValueError: raise HTTPException(status_code=400, detail='Đề bài đã thay đổi. Em mở lại bài nhé.') from None


@router.post('/lesson/checkpoint', dependencies=[Depends(require_internal_key)])
def lesson_checkpoint_endpoint(request: CheckRequest):
    try: return comprehension_check(request)
    except LessonExpired as exc: raise HTTPException(status_code=410, detail=str(exc)) from None
    except StaleTurn as exc: raise HTTPException(status_code=409, detail=str(exc)) from None
    except (ValueError, ArithmeticError, SyntaxError): raise HTTPException(status_code=400, detail='Bước này chưa có bài thử nhanh phù hợp.') from None


@router.post('/lesson/narration', dependencies=[Depends(require_internal_key)])
def narration_endpoint(request: narration.NarrationRequest):
    # Synchronous speech/encoder work runs in FastAPI's thread pool, not its event loop.
    try:
        return Response(narration.narrate(request), media_type='audio/wav', headers={'Cache-Control':'no-store'})
    except LessonExpired as exc:
        raise HTTPException(status_code=410, detail=str(exc)) from None
    except StaleTurn as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from None
    except narration.NarrationBusy:
        raise HTTPException(status_code=429, detail='Đang chuẩn bị lời giảng. Em thử lại sau một chút nhé.', headers={'Retry-After': '1'}) from None
    except ValueError:
        raise HTTPException(status_code=400, detail='Em mở lại lời giảng của bài đang học nhé.') from None
    except Exception:
        raise HTTPException(status_code=503, detail='Chưa chuẩn bị được âm thanh. Em thử lại hoặc đọc phần chữ nhé.') from None


@router.post('/lesson/narration/status', dependencies=[Depends(require_internal_key)])
def narration_status_endpoint(request: narration.NarrationRequest):
    try:
        return JSONResponse(narration.narration_status(request), headers={'Cache-Control': 'no-store'})
    except LessonExpired as exc:
        raise HTTPException(status_code=410, detail=str(exc)) from None
    except StaleTurn as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from None
    except ValueError:
        raise HTTPException(status_code=400, detail='Em mở lại lời giảng nhé.') from None


@router.post('/lesson/narration/prepare', dependencies=[Depends(require_internal_key)])
def narration_prepare_endpoint(request: narration.NarrationRequest):
    try:
        return JSONResponse(narration.prepare_narration(request),headers={'Cache-Control':'no-store'})
    except LessonExpired as exc:
        raise HTTPException(status_code=410,detail=str(exc)) from None
    except StaleTurn as exc:
        raise HTTPException(status_code=409,detail=str(exc)) from None
    except narration.NarrationBusy:
        raise HTTPException(status_code=429,detail='Đang chuẩn bị lời giảng. Em chờ một chút nhé.',headers={'Retry-After':'1'}) from None
    except ValueError:
        raise HTTPException(status_code=400,detail='Em mở lại lời giảng của bài đang học nhé.') from None










@router.post("/work-review", response_model=WorkReviewResponse, dependencies=[Depends(require_internal_key)])
async def work_review_endpoint(request: WorkReviewRequest, http_request: Request):
    started = monotonic()
    trace = _trace_request_id(http_request)
    try:
        result = await review_work(request)
        logger.info('Work review finished request=%s status=%s elapsed_ms=%d',
                    trace, result.status, (monotonic() - started) * 1000)
        return result
    except TutorUnavailable as exc:
        logger.info('Work review failed request=%s category=%s elapsed_ms=%d',
                    trace, exc.reason, (monotonic() - started) * 1000)
        raise HTTPException(status_code=503, detail="Chưa kiểm tra được bài lúc này. Em giữ bài đã viết và thử lại nhé.",
                            headers={'X-Tutor-Failure': exc.reason}) from None


@router.post('/lesson/prepare', dependencies=[Depends(require_internal_key)])
async def prepare_lesson_endpoint(request: plan_preparation.SourceDraft):
    return JSONResponse(await plan_preparation.prepare(request), headers={'Cache-Control': 'no-store'})


@router.post("/lesson", response_model=LessonResponse, dependencies=[Depends(require_internal_key)])
async def lesson_endpoint(request: LessonRequest, http_request: Request):
    started = monotonic()
    trace = _trace_request_id(http_request)
    try:
        result = await start_lesson(request)
        _trace_lesson(http_request, result, elapsed_ms=int((monotonic() - started) * 1000))
        try:
            media_preparation.schedule(media_preparation.PrepareRequest(owner=request.owner,sessionId=result.sessionId,revision=result.revision))
        except Exception as exc:
            # Optional preparation must never turn a valid lesson into a failed request.
            logger.info('Lesson preparation not scheduled category=%s', type(exc).__name__)
        return result
    except SourceNeedsReview as exc:
        logger.info('Tutor lesson failed request=%s category=source_review elapsed_ms=%d',
                    trace, (monotonic() - started) * 1000)
        raise HTTPException(status_code=422, detail='Em kiểm tra lại chỗ chưa rõ trong đề nhé.',
                            headers={'X-Tutor-Failure': 'source_' + exc.issue}) from None
    except ValueError:
        logger.info('Tutor lesson failed request=%s category=invalid_input elapsed_ms=%d',
                    trace, (monotonic() - started) * 1000)
        raise HTTPException(status_code=400, detail="Em kiểm tra lại đề bài nhé.") from None
    except TutorUnavailable as exc:
        logger.info('Tutor lesson failed request=%s category=%s elapsed_ms=%d',
                    trace, exc.reason, (monotonic() - started) * 1000)
        raise HTTPException(status_code=503, detail="Chưa tạo được các bước học. Em giữ đề và thử lại nhé.",
                            headers={"X-Tutor-Failure": exc.reason}) from None


@router.post('/lesson/media/prepare', dependencies=[Depends(require_internal_key)])
def prepare_media_endpoint(request: media_preparation.PrepareRequest):
    try:
        return JSONResponse(media_preparation.schedule(request),headers={'Cache-Control':'no-store'})
    except LessonExpired as exc:
        raise HTTPException(status_code=410,detail=str(exc)) from None
    except StaleTurn as exc:
        raise HTTPException(status_code=409,detail=str(exc)) from None


@router.post("/lesson/answer", response_model=LessonResponse, dependencies=[Depends(require_internal_key)])
async def lesson_answer_endpoint(request: TurnRequest, http_request: Request):
    try:
        await ready_for_answer(request)
        result=answer_lesson(request)
        _trace_lesson(http_request, result)
        narration.cancel_obsolete_prefetch(request.owner,request.sessionId,result.revision)
        return result
    except LessonExpired as exc:
        raise HTTPException(status_code=410, detail=str(exc)) from None
    except StaleTurn as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from None
    except TutorUnavailable as exc:
        raise HTTPException(status_code=503,detail='Chưa chuẩn bị xong phần giải. Em giữ bài và thử lại nhé.',
                            headers={'X-Tutor-Failure': exc.reason}) from None


@router.post('/lesson/preparation', response_model=LessonResponse, dependencies=[Depends(require_internal_key)])
async def lesson_preparation_endpoint(request: PreparationRequest, http_request: Request):
    try:
        result = lesson_preparation(request)
        _trace_lesson(http_request, result)
        return result
    except LessonExpired as exc:
        raise HTTPException(status_code=410, detail=str(exc)) from None
    except StaleTurn as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from None


def _trace_request_id(request: Request) -> str:
    # Match the Business API's forwarding allowlist. Do not log malformed IDs.
    value = request.headers.get('X-Request-ID', '')
    return value if re.fullmatch(r'[a-zA-Z0-9_-]{1,100}', value) else 'none'


def _trace_lesson(request: Request, result: LessonResponse, elapsed_ms: int | None = None):
    trace = _trace_request_id(request)
    if elapsed_ms is None:
        logger.info('Tutor response request=%s session=%s revision=%d step=%d status=%s preparing=%s',
                    trace, result.sessionId[:8], result.revision, result.stepIndex, result.status, result.preparingMath)
    else:
        logger.info('Tutor response request=%s session=%s revision=%d step=%d status=%s preparing=%s elapsed_ms=%d',
                    trace, result.sessionId[:8], result.revision, result.stepIndex, result.status, result.preparingMath, elapsed_ms)


@router.post('/lesson/ask', response_model=AskResponse, dependencies=[Depends(require_internal_key)])
async def lesson_ask_endpoint(request: AskRequest):
    try:
        return await ask_question(request)
    except LessonExpired as exc:
        raise HTTPException(status_code=410, detail=str(exc)) from None
    except StaleTurn as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from None
    except TutorUnavailable:
        raise HTTPException(status_code=503, detail='Chưa trả lời được lúc này. Em giữ câu hỏi và thử lại nhé.') from None


@router.post('/lesson/example/ask', response_model=AskResponse, dependencies=[Depends(require_internal_key)])
async def example_ask_endpoint(request: ExampleAskRequest):
    try:
        return await ask_example(request)
    except TutorUnavailable:
        raise HTTPException(status_code=503, detail='Chưa trả lời được lúc này. Em giữ câu hỏi và thử lại nhé.') from None


@router.post('/transcribe', response_model=Transcript, dependencies=[Depends(require_internal_key)])
async def transcribe_endpoint(request: Request):
    audio = bytearray()
    async for chunk in request.stream():
        if len(audio) + len(chunk) > MAX_AUDIO_BYTES:
            raise HTTPException(status_code=413, detail='Em ghi câu hỏi ngắn hơn nhé.')
        audio.extend(chunk)
    try:
        return await transcribe_question(bytes(audio))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None
    except TutorUnavailable:
        raise HTTPException(status_code=503, detail='Chưa nghe được lúc này. Em có thể gõ câu hỏi nhé.') from None


async def image_body(request: Request) -> bytes:
    if request.headers.get("content-type", "").split(";", 1)[0].lower() not in {"image/jpeg", "image/png", "image/webp"}:
        raise HTTPException(status_code=415, detail="Em hãy chọn ảnh JPG, PNG hoặc WebP.")
    image_bytes = bytearray()
    async for chunk in request.stream():
        if len(image_bytes) + len(chunk) > MAX_IMAGE_BYTES:
            raise HTTPException(status_code=413, detail="Ảnh quá lớn. Em hãy chọn ảnh nhỏ hơn.")
        image_bytes.extend(chunk)
    return bytes(image_bytes)


@router.post("/read", response_model=ReadResponse, dependencies=[Depends(require_internal_key)])
async def read_endpoint(request: Request):
    try:
        return await read_problem(await image_body(request))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None
    except TutorUnavailable:
        raise HTTPException(status_code=503, detail="Chưa thể đọc đề lúc này. Em có thể tự nhập đề hoặc thử lại sau.") from None


@router.post("/guide", response_model=GuideResponse, dependencies=[Depends(require_internal_key)])
async def guide_endpoint(request: GuideRequest):
    try:
        return await guide_student(request)
    except TutorUnavailable:
        raise HTTPException(status_code=503, detail="Phần gợi ý đang bận. Em hãy giữ lại bài đã làm và thử lại sau.") from None


@router.post("/inspect", response_model=NotebookRead, dependencies=[Depends(require_internal_key)])
async def inspect_endpoint(request: Request):
    started = monotonic()
    trace = _trace_request_id(request)
    try:
        result = await inspect_notebook(await image_body(request))
        logger.info('Notebook inspection finished request=%s kind=%s elapsed_ms=%d',
                    trace, result.kind, (monotonic() - started) * 1000)
        return result
    except ValueError as exc:
        logger.info('Notebook inspection failed request=%s category=invalid_image elapsed_ms=%d',
                    trace, (monotonic() - started) * 1000)
        raise HTTPException(status_code=400, detail=str(exc)) from None
    except TutorUnavailable as exc:
        headers = {'X-Tutor-Failure': exc.reason}
        if exc.retry_after > 0:
            headers['Retry-After'] = str(ceil(exc.retry_after))
        logger.info('Notebook inspection failed request=%s category=%s elapsed_ms=%d',
                    trace, exc.reason, (monotonic() - started) * 1000)
        raise HTTPException(status_code=503, detail="Chưa đọc được bài. Em hãy giữ ảnh và thử lại nhé.",
                            headers=headers) from None


@router.post("/coach", response_model=GuideResponse, dependencies=[Depends(require_internal_key)])
async def coach_endpoint(request: CoachRequest):
    try:
        return await coach_notebook(request)
    except TutorUnavailable:
        raise HTTPException(status_code=503, detail="Chưa lấy được gợi ý. Bài của em vẫn được giữ.") from None
