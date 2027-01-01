from typing import Any, Optional
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
import secrets

from app.config import settings
from app.exam.service import evaluate_question_submission, parse_exam_spec

router = APIRouter()


async def require_internal_key_when_prod(request: Request):
    if settings.app_env.lower() not in {"production", "prod"}:
        return
    provided = request.headers.get("X-Internal-API-Key", "")
    if not provided or not secrets.compare_digest(provided.encode(), settings.internal_api_key.encode()):
        raise HTTPException(status_code=403, detail="Forbidden")


class ParseSpecRequest(BaseModel):
    promptText: str = ""
    answerKeyText: str = ""


class GradeQuestionRequest(BaseModel):
    jobId: str
    examPeriodId: str
    examSubmissionId: str
    questionId: str
    pageId: str
    pageVersion: int = 1
    specVersionId: str
    imageReference: str = ""
    expectedExpression: Optional[str] = None
    referenceAnswer: Optional[str] = None
    maxScore: float = 2.0
    templateRegion: Optional[dict[str, Any]] = None
    observedTranscript: Optional[str] = None
    validAlignment: bool = False
    onlyFinalAnswer: bool = False
    unreadable: bool = False


@router.post("/parse-spec", dependencies=[Depends(require_internal_key_when_prod)])
async def parse_spec(req: ParseSpecRequest):
    return parse_exam_spec(req.promptText, req.answerKeyText)


@router.post("/grade-question", dependencies=[Depends(require_internal_key_when_prod)])
async def grade_question(req: GradeQuestionRequest):
    result = evaluate_question_submission(req.model_dump())
    return {
        "jobId": req.jobId,
        "examPeriodId": req.examPeriodId,
        "examSubmissionId": req.examSubmissionId,
        "questionId": req.questionId,
        "pageId": req.pageId,
        "pageVersion": req.pageVersion,
        "specVersionId": req.specVersionId,
        **result,
    }
