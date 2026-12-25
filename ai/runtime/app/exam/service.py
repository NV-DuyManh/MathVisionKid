from __future__ import annotations

import math
import re
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Optional

from app.schemas.core import ParsedExercise, Token
from app.validation.addition import VerticalAdditionValidator
from app.validation.subtraction import VerticalSubtractionValidator

ARITH_RE = re.compile(r"(\d{1,6})\s*([+\-−])\s*(\d{1,6})(?:\s*=\s*(\d{1,7}))?")
QUESTION_RE = re.compile(r"(?:câu|cau|bài|bai)\s*(\d+)\s*[:.)-]?", re.IGNORECASE)
VARIANT_RE = re.compile(r"(?:mã\s*đề|ma\s*de)\s*[:\-]?\s*([A-Z0-9]{1,8})", re.IGNORECASE)
SCORE_RE = re.compile(r"(\d+(?:[.,]\d+)?)\s*điểm", re.IGNORECASE)

_add_validator = VerticalAdditionValidator()
_sub_validator = VerticalSubtractionValidator()


def _detect_variant(text: str, fallback: str = "DEFAULT") -> str:
    m = VARIANT_RE.search(text or "")
    return m.group(1).upper() if m else fallback


def _parse_answer_map(answer_text: str) -> dict[str, str]:
    out: dict[str, str] = {}
    variant = "DEFAULT"
    for raw in (answer_text or "").splitlines():
        line = raw.strip()
        if not line:
            continue
        variant = _detect_variant(line, variant)
        qm = QUESTION_RE.search(line)
        if qm:
            q_code = f"Q{qm.group(1)}"
            tail = line[qm.end():].strip()
            ans_m = re.search(r"(?:=|đáp án|kết quả)?\s*[:=]?\s*(-?\d+(?:[.,]\d+)?)\s*$", tail, re.IGNORECASE)
            if ans_m:
                out[f"{variant}:{q_code}"] = ans_m.group(1).replace(",", ".")
    return out


def parse_exam_spec(prompt_text: str, answer_key_text: str = "") -> dict[str, Any]:
    answer_map = _parse_answer_map(answer_key_text)
    questions: list[dict[str, Any]] = []
    discrepancies: list[dict[str, Any]] = []
    variant = _detect_variant(prompt_text, "DEFAULT")
    order = 0

    for raw in (prompt_text or "").splitlines():
        line = raw.strip()
        if not line:
            continue
        variant = _detect_variant(line, variant)
        qm = QUESTION_RE.search(line)
        am = ARITH_RE.search(line)
        if not qm and not am:
            continue
        order += 1
        q_code = f"Q{qm.group(1)}" if qm else f"Q{order}"
        expr = None
        computed = None
        if am:
            a, op_raw, b = am.group(1), am.group(2), am.group(3)
            op = "-" if op_raw == "−" else op_raw
            expr = f"{a} {op} {b}"
            computed = str(int(a) + int(b) if op == "+" else int(a) - int(b))

        key_ans = answer_map.get(f"{variant}:{q_code}", answer_map.get(f"DEFAULT:{q_code}"))
        ref_ans = key_ans if key_ans is not None else computed

        score_m = SCORE_RE.search(line)
        max_score = float(score_m.group(1).replace(",", ".")) if score_m else 2.0
        half = round(max_score / 2.0, 2)
        rem = round(max_score - half, 2)

        discrepancy_note = None
        resolved = True
        if computed is not None and key_ans is not None and key_ans.strip() != computed:
            discrepancy_note = (
                f"Đáp án tham chiếu ghi {key_ans} nhưng phép tính {expr} = {computed}. Cô cần xác nhận."
            )
            resolved = False
            discrepancies.append({
                "questionCode": q_code,
                "variantCode": variant,
                "expression": expr,
                "keyAnswer": key_ans,
                "computedAnswer": computed,
                "note": discrepancy_note,
            })

        questions.append({
            "questionCode": q_code,
            "displayOrder": order,
            "variantCode": variant,
            "promptText": line,
            "normalizedExpression": expr,
            "referenceAnswer": ref_ans,
            "maxScore": max_score,
            "criteria": [
                {"label": "Đặt tính đúng", "maxPoints": half},
                {"label": "Kết quả đúng", "maxPoints": rem},
            ],
            "discrepancyNote": discrepancy_note,
            "discrepancyResolved": resolved,
        })

    return {"questions": questions, "discrepancies": discrepancies}


def crop_to_page_box(
    crop_box: tuple[float, float, float, float],
    template_region: Optional[dict[str, Any]],
) -> tuple[float, float, float, float]:
    """Map normalized [0..1] crop-relative box into normalized full-page [0..1] upright coordinates."""
    rx = float((template_region or {}).get("x", 0.0))
    ry = float((template_region or {}).get("y", 0.0))
    rw = float((template_region or {}).get("w", 1.0))
    rh = float((template_region or {}).get("h", 1.0))
    cx, cy, cw, ch = crop_box
    px = max(0.0, min(1.0, rx + cx * rw))
    py = max(0.0, min(1.0, ry + cy * rh))
    pw = max(0.02, min(1.0 - px, cw * rw))
    ph = max(0.02, min(1.0 - py, ch * rh))
    return (round(px, 5), round(py, 5), round(pw, 5), round(ph, 5))


def _clamp_box(box: dict[str, Any]) -> bool:
    return all(math.isfinite(float(box[k])) for k in ("x", "y", "w", "h")) and 0.0 <= box["x"] <= 1.0 and 0.0 <= box["y"] <= 1.0 and box["w"] > 0 and box["h"] > 0


def evaluate_question_submission(payload: dict[str, Any]) -> dict[str, Any]:
    """
    Deterministic multi-question vertical arithmetic evaluator preserving MathVisionKids safety rules:
    - Mismatched prompt expression -> NEEDS_QUESTION_CHECK, score=None
    - Unreadable / missing -> UNREADABLE, score=None (never auto-0)
    - Aligned work with carry/borrow mistake -> partial placement score + localized bounding box
    """
    max_score = Decimal(str(payload.get("maxScore", "2.00")))
    expected_expr = (payload.get("expectedExpression") or "").strip()
    transcript = (payload.get("observedTranscript") or "").strip()
    valid_alignment = bool(payload.get("validAlignment", True))
    only_final_answer = bool(payload.get("onlyFinalAnswer", False))
    template_region = payload.get("templateRegion")

    if not transcript or payload.get("unreadable"):
        return {
            "status": "UNREADABLE",
            "ocrTranscript": transcript or None,
            "aiProposedScore": None,
            "aiReason": "Không đọc rõ bài làm — cần cô xác nhận hoặc chấm tay.",
            "boxes": [],
        }

    exp_m = ARITH_RE.search(expected_expr)
    obs_m = ARITH_RE.search(transcript)

    if exp_m and obs_m:
        exp_a, exp_op_raw, exp_b = exp_m.group(1), exp_m.group(2), exp_m.group(3)
        obs_a, obs_op_raw, obs_b = obs_m.group(1), obs_m.group(2), obs_m.group(3)
        exp_op = "-" if exp_op_raw == "−" else exp_op_raw
        obs_op = "-" if obs_op_raw == "−" else obs_op_raw
        if (exp_a, exp_op, exp_b) != (obs_a, obs_op, obs_b):
            return {
                "status": "NEEDS_QUESTION_CHECK",
                "ocrTranscript": transcript,
                "aiProposedScore": None,
                "aiReason": f"Cần kiểm tra đúng câu: đề là {exp_a} {exp_op} {exp_b} nhưng bài làm ghi {obs_a} {obs_op} {obs_b}.",
                "boxes": [],
            }

    if only_final_answer and exp_m:
        exp_a, exp_op_raw, exp_b = exp_m.group(1), exp_m.group(2), exp_m.group(3)
        exp_op = "-" if exp_op_raw == "−" else exp_op_raw
        expected_val = str(int(exp_a) + int(exp_b) if exp_op == "+" else int(exp_a) - int(exp_b))
        ans_num_m = re.search(r"(-?\d+)", transcript)
        if ans_num_m and ans_num_m.group(1) == expected_val:
            return {
                "status": "MATCHED",
                "ocrTranscript": transcript,
                "aiProposedScore": str(max_score),
                "aiReason": "Kết quả khớp đáp án.",
                "boxes": [],
            }
        return {
            "status": "MATCHED",
            "ocrTranscript": transcript,
            "aiProposedScore": None,
            "aiReason": "Chỉ có đáp số và kết quả chưa đúng — cần cô xem cách tính.",
            "boxes": [],
        }

    if obs_m and obs_m.group(4) is not None and valid_alignment:
        a, op_raw, b, res = obs_m.group(1), obs_m.group(2), obs_m.group(3), obs_m.group(4)
        op = "-" if op_raw == "−" else op_raw
        tokens = [
            Token(tokenId=f"d_{col}", tokenClass="digit", value=ch, row=2, column=len(res) - 1 - col,
                  confidence=0.95, boundingBox=[0.35 + col * 0.08, 0.55, 0.07, 0.14])
            for col, ch in enumerate(res)
        ]
        parsed = ParsedExercise(
            operationType="VERTICAL_ADDITION" if op == "+" else "VERTICAL_SUBTRACTION",
            operands=[a, b],
            result=res,
            tokens=tokens,
            status="VALID_STRUCTURE",
        )
        validation = _add_validator.validate(parsed) if op == "+" else _sub_validator.validate(parsed)
        if validation.get("is_valid"):
            return {
                "status": "MATCHED",
                "ocrTranscript": transcript,
                "aiProposedScore": str(max_score),
                "aiReason": "Đặt tính và kết quả đúng.",
                "boxes": [],
            }

        placement_score = (max_score / Decimal("2")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        evidence_list = validation.get("evidence") or []
        boxes: list[dict[str, Any]] = []
        reason = "Đặt tính đúng nhưng sai bước tính — kiểm tra số nhớ/mượn."
        for ev in evidence_list:
            col_idx = int(ev.get("columnIndex", 0))
            crop_x = max(0.1, min(0.75, 0.65 - col_idx * 0.15))
            px, py, pw, ph = crop_to_page_box((crop_x, 0.50, 0.20, 0.22), template_region)
            box = {
                "x": px,
                "y": py,
                "w": pw,
                "h": ph,
                "commentText": ev.get("description") or reason,
            }
            if _clamp_box(box):
                boxes.append(box)
            if ev.get("description"):
                reason = ev["description"]
        return {
            "status": "MATCHED",
            "ocrTranscript": transcript,
            "aiProposedScore": str(placement_score),
            "aiReason": reason,
            "boxes": boxes,
        }

    return {
        "status": "OUT_OF_SCOPE",
        "ocrTranscript": transcript or None,
        "aiProposedScore": None,
        "aiReason": "Dạng bài chưa đủ căn cứ chấm tự động — cần giáo viên chấm theo tiêu chí.",
        "boxes": [],
    }
