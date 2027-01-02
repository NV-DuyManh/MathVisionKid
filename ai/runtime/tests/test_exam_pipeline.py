from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.exam.service import crop_to_page_box, evaluate_question_submission, parse_exam_spec
from app.api.exam import router

app = FastAPI()
app.include_router(router, prefix="/internal/v1/exam")
client = TestClient(app)


def test_parse_exam_spec_detects_discrepancy_and_variants():
    prompt = """
    Mã đề A
    Câu 1: 47 + 28 (2 điểm)
    Câu 2: 52 - 27 (2 điểm)
    Mã đề B
    Câu 1: 35 + 46 (2 điểm)
    """
    answer_key = """
    Mã đề A
    Câu 1: 65
    Câu 2: 25
    Mã đề B
    Câu 1: 81
    """
    parsed = parse_exam_spec(prompt, answer_key)
    assert len(parsed["questions"]) == 3
    assert len(parsed["discrepancies"]) == 1
    q1a = parsed["questions"][0]
    assert q1a["variantCode"] == "A"
    assert q1a["questionCode"] == "Q1"
    assert q1a["discrepancyResolved"] is False
    assert "75" in q1a["discrepancyNote"]
    assert parsed["questions"][2]["variantCode"] == "B"
    assert parsed["questions"][2]["discrepancyResolved"] is True


def test_evaluate_question_submission_rules():
    # Known alignment can justify partial credit, but transcript text cannot locate image pixels.
    r1 = evaluate_question_submission({
        "expectedExpression": "47 + 28",
        "observedTranscript": "47 + 28 = 65",
        "maxScore": 2.0,
        "validAlignment": True,
        "templateRegion": {"x": 0.1, "y": 0.2, "w": 0.8, "h": 0.3},
    })
    assert r1["status"] == "MATCHED"
    assert r1["aiProposedScore"] == "1.00"
    assert r1["boxes"] == []

    # 2. Wrong question worked (38 + 25 = 63 instead of 47 + 28) -> NEEDS_QUESTION_CHECK
    r2 = evaluate_question_submission({
        "expectedExpression": "47 + 28",
        "observedTranscript": "38 + 25 = 63",
        "maxScore": 2.0,
    })
    assert r2["status"] == "NEEDS_QUESTION_CHECK"
    assert r2["aiProposedScore"] is None

    # 3. Unreadable image -> UNREADABLE, score None (never auto 0)
    r3 = evaluate_question_submission({
        "expectedExpression": "47 + 28",
        "observedTranscript": "",
        "unreadable": True,
        "maxScore": 2.0,
    })
    assert r3["status"] == "UNREADABLE"
    assert r3["aiProposedScore"] is None

    # 4. Crop to page box stays clamped in [0..1]
    px, py, pw, ph = crop_to_page_box((0.5, 0.5, 0.2, 0.2), {"x": 0.1, "y": 0.2, "w": 0.8, "h": 0.4})
    assert round(px, 2) == 0.50
    assert round(py, 2) == 0.40
    assert pw > 0 and ph > 0


def test_exam_fastapi_endpoints():
    resp = client.post("/internal/v1/exam/parse-spec", json={
        "promptText": "Câu 1: 47 + 28 (2 điểm)",
        "answerKeyText": "Câu 1: 65",
    })
    assert resp.status_code == 200
    assert len(resp.json()["discrepancies"]) == 1

    grade_resp = client.post("/internal/v1/exam/grade-question", json={
        "jobId": "job-1",
        "examPeriodId": "ep-1",
        "examSubmissionId": "sub-1",
        "questionId": "q-1",
        "pageId": "p-1",
        "pageVersion": 2,
        "specVersionId": "sv-1",
        "expectedExpression": "52 - 27",
        "observedTranscript": "52 - 27 = 25",
        "validAlignment": True,
        "maxScore": 2.0,
    })
    assert grade_resp.status_code == 200
    assert grade_resp.json()["aiProposedScore"] == "2.0"
    assert grade_resp.json()["pageVersion"] == 2

    for missing_evidence in ({"imageReference": "local-test/page.jpg"}, {"observedTranscript": "52 - 27 = 25"}):
        response = client.post("/internal/v1/exam/grade-question", json={
            "jobId": "job-2", "examPeriodId": "ep-1", "examSubmissionId": "sub-1",
            "questionId": "q-1", "pageId": "p-2", "pageVersion": 3, "specVersionId": "sv-1",
            "expectedExpression": "52 - 27", **missing_evidence,
        })
        assert response.status_code == 200
        assert response.json()["pageId"] == "p-2"
        assert response.json()["aiProposedScore"] is None
        assert response.json()["boxes"] == []
