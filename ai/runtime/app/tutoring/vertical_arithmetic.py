"""Deterministic grading and layout checks for Vietnamese vertical arithmetic (đặt tính).

Preserves the student's written column rows verbatim, never repairs wrong
results, and requires confirmation whenever the problem or layout is missing
or ambiguous.
"""
import ast
from dataclasses import dataclass
from fractions import Fraction
import re

from app.tutoring.service import _fold


_NUM = r'\d{1,9}(?:[.,]\d{1,9})?'
_OP = r'[+\-−–×xX*]'
_OP_MAP = {'+': '+', '-': '-', '−': '-', '–': '-', '×': '*', 'x': '*', 'X': '*', '*': '*'}

_VERTICAL_HEADING = re.compile(
    r'^(?:bai lam|bai giai|loi giai|dat tinh(?: roi tinh)?|tinh)\s*[:：.]?$'
)
_RULE_LINE = re.compile(r'^[-−–—_=─━\s]{2,}$')
_BARE_NUMBER = re.compile(fr'^\s*({_NUM})\s*$')
_LEADING_OP_NUMBER = re.compile(fr'^\s*({_OP})\s*({_NUM})\s*$')
_TRAILING_OP_NUMBER = re.compile(fr'^\s*({_NUM})\s*({_OP})\s*$')
_ONLY_OP = re.compile(fr'^\s*({_OP})\s*$')
_ANSWER_PREFIX = re.compile(r'^(?:đáp số|đáp án|kết quả)\s*[:：]\s*(.+)$', re.I)
_ANSWER_VALUE = re.compile(fr'^\s*({_NUM})\s*[.。．]?\s*$')
_AMBIGUOUS_DOT = re.compile(r'^[1-9]\d{0,2}(?:\.\d{3})+$')
_COLUMN_TOKEN = re.compile(fr'^[\d.,\s+\-−–×xX*_─━=]+$')


@dataclass(frozen=True)
class VerticalColumn:
    first_index: int
    first_raw: str
    first_value: Fraction
    op_index: int
    op: str
    second_index: int
    second_raw: str
    second_value: Fraction
    result_index: int
    result_raw: str
    result_value: Fraction


def _parse_number(raw: str) -> Fraction | None:
    text = raw.strip()
    if not re.fullmatch(_NUM, text):
        return None
    if _AMBIGUOUS_DOT.fullmatch(text):
        return None
    return Fraction(text.replace(',', '.'))


def _norm_op(raw: str) -> str:
    return _OP_MAP[raw]


def _is_rule_line(text: str) -> bool:
    stripped = text.strip()
    return bool(stripped) and not re.search(r'\d', stripped) and bool(_RULE_LINE.fullmatch(stripped)) and any(
        ch in '-−–—_=─━' for ch in stripped
    )


def _is_heading_line(text: str) -> bool:
    return bool(_VERTICAL_HEADING.fullmatch(_fold(text.strip())))


def parse_vertical_problem(problem_text: str) -> tuple[str, str, str] | None:
    """Parse an unambiguous 2-operand vertical prompt without an answer.

    Accepts forms like ``38\\n+ 47`` or ``Đặt tính rồi tính:\\n38\\n+ 47``
    (or ``38\\n+\\n47`` / ``38 +\\n47``). Rejects missing operators, extra
    rows, ambiguous dots, or completed 3-row answers.
    """
    raw_lines = [line.strip() for line in problem_text.splitlines() if line.strip()]
    if len(raw_lines) < 2 or len(raw_lines) > 5:
        return None
    core = []
    for line in raw_lines:
        if _is_heading_line(line) or _is_rule_line(line):
            continue
        core.append(line)
    if len(core) == 2:
        if (m1 := _BARE_NUMBER.fullmatch(core[0])) and (m2 := _LEADING_OP_NUMBER.fullmatch(core[1])):
            a, op, b = m1[1], _norm_op(m2[1]), m2[2]
        elif (m1 := _TRAILING_OP_NUMBER.fullmatch(core[0])) and (m2 := _BARE_NUMBER.fullmatch(core[1])):
            a, op, b = m1[1], _norm_op(m1[2]), m2[1]
        else:
            return None
    elif len(core) == 3:
        m1 = _BARE_NUMBER.fullmatch(core[0])
        mop = _ONLY_OP.fullmatch(core[1])
        m2 = _BARE_NUMBER.fullmatch(core[2])
        if not (m1 and mop and m2):
            return None
        a, op, b = m1[1], _norm_op(mop[1]), m2[1]
    else:
        return None
    if _parse_number(a) is None or _parse_number(b) is None:
        return None
    return a.replace(',', '.'), op, b.replace(',', '.')


def _parse_column_rows(core: list[tuple[int, str]]) -> tuple[VerticalColumn | None, str | None]:
    """Parse stripped non-heading, non-rule, non-answer rows as a vertical calculation.

    Returns ``(column, None)`` when unambiguous, ``(None, reason)`` when the
    rows look like vertical arithmetic but are incomplete/missing a sign/ambiguous,
    or ``(None, None)`` when the rows are not vertical arithmetic at all.
    """
    if not core:
        return None, None
    # Any horizontal equality or prose text stays on the standard review path.
    if any('=' in text or '＝' in text or not _COLUMN_TOKEN.fullmatch(text) for _, text in core):
        return None, None

    if len(core) == 3:
        (i0, t0), (i1, t1), (i2, t2) = core
        # Standard Vietnamese layout: 38 / + 47 / 85
        if (m0 := _BARE_NUMBER.fullmatch(t0)) and (m1 := _LEADING_OP_NUMBER.fullmatch(t1)) and (m2 := _BARE_NUMBER.fullmatch(t2)):
            a, b, r = _parse_number(m0[1]), _parse_number(m1[2]), _parse_number(m2[1])
            if a is None or b is None or r is None:
                return None, 'ambiguous_number'
            return VerticalColumn(i0, m0[1], a, i1, _norm_op(m1[1]), i1, m1[2], b, i2, m2[1], r), None
        # Trailing operator on first operand: 38 + / 47 / 85
        if (m0 := _TRAILING_OP_NUMBER.fullmatch(t0)) and (m1 := _BARE_NUMBER.fullmatch(t1)) and (m2 := _BARE_NUMBER.fullmatch(t2)):
            a, b, r = _parse_number(m0[1]), _parse_number(m1[1]), _parse_number(m2[1])
            if a is None or b is None or r is None:
                return None, 'ambiguous_number'
            return VerticalColumn(i0, m0[1], a, i0, _norm_op(m0[2]), i1, m1[1], b, i2, m2[1], r), None
        # Three bare numbers without any operator sign -> missing sign, never guess!
        if all(_BARE_NUMBER.fullmatch(text) for _, text in core):
            return None, 'missing_operator'
        return None, 'ambiguous_layout'

    if len(core) == 4:
        (i0, t0), (i1, t1), (i2, t2), (i3, t3) = core
        # Operator on its own line between operands: 38 / + / 47 / 85
        if ((m0 := _BARE_NUMBER.fullmatch(t0)) and (mop := _ONLY_OP.fullmatch(t1))
                and (m2 := _BARE_NUMBER.fullmatch(t2)) and (m3 := _BARE_NUMBER.fullmatch(t3))):
            a, b, r = _parse_number(m0[1]), _parse_number(m2[1]), _parse_number(m3[1])
            if a is None or b is None or r is None:
                return None, 'ambiguous_number'
            return VerticalColumn(i0, m0[1], a, i1, _norm_op(mop[1]), i2, m2[1], b, i3, m3[1], r), None
        return None, 'ambiguous_layout'

    if len(core) == 2:
        # Incomplete column setup (e.g. "38\n+ 47" without a written result)
        return None, 'incomplete_layout'

    # 1 lone number or 5+ stacked numeric lines without "=": require confirmation.
    if len(core) >= 5:
        return None, 'ambiguous_layout'
    return None, None


def is_vertical_work_lines(lines: list[str]) -> bool:
    """Return True when OCR lines form a completed vertical calculation."""
    core: list[tuple[int, str]] = []
    for index, raw in enumerate(lines):
        text = raw.strip()
        if not text or _is_heading_line(text) or _is_rule_line(text):
            continue
        if _ANSWER_PREFIX.match(text):
            continue
        core.append((index, text))
    column, _ = _parse_column_rows(core)
    return column is not None


def _expected_problem_operation(problem_text: str) -> tuple[Fraction, str, Fraction] | None:
    """Extract a single verified binary operation from problemText, or None."""
    from app.tutoring.short_math import verified_plan

    plan = verified_plan(problem_text)
    if not plan or len(plan.get('steps', ())) != 1:
        return None
    step = plan['steps'][0]
    expression = step.get('expression', '')
    if not expression or step.get('unit') or step.get('choices'):
        return None
    try:
        node = ast.parse(expression, mode='eval').body
    except SyntaxError:
        return None
    if not isinstance(node, ast.BinOp) or type(node.op) not in {ast.Add, ast.Sub, ast.Mult}:
        return None
    if not (isinstance(node.left, ast.Constant) and isinstance(node.right, ast.Constant)):
        return None
    left_src = ast.get_source_segment(expression, node.left)
    right_src = ast.get_source_segment(expression, node.right)
    if not left_src or not right_src:
        return None
    op = {ast.Add: '+', ast.Sub: '-', ast.Mult: '*'}[type(node.op)]
    return Fraction(left_src), op, Fraction(right_src)


def _apply_op(a: Fraction, op: str, b: Fraction) -> Fraction:
    if op == '+':
        return a + b
    if op == '-':
        return a - b
    return a * b


def _carry_missed_addition(a: Fraction, b: Fraction, written: Fraction) -> bool:
    """Detect common forgotten-carry errors on positive integer addition."""
    if a.denominator != 1 or b.denominator != 1 or written.denominator != 1:
        return False
    ia, ib, iw = int(a), int(b), int(written)
    if ia < 0 or ib < 0 or iw < 0:
        return False
    expected = ia + ib
    if iw >= expected:
        return False
    diff = expected - iw
    # Forgotten carry of 1 into tens, hundreds, ... gives a power-of-10 shortfall
    # while the units digit still matches when carrying from the ones column.
    return diff in {10, 100, 1000, 110} and (ia % 10 + ib % 10 >= 10)


def _calculation_hint(op: str, a: Fraction, b: Fraction, written: Fraction) -> tuple[str, list[str]]:
    if op == '+':
        if _carry_missed_addition(a, b, written):
            return (
                'Kết quả phép cộng theo cột chưa đúng. Em kiểm tra lại phần nhớ khi cộng sang hàng tiếp theo nhé.',
                ['Em cộng từng cột từ phải sang trái và nhớ cộng thêm phần nhớ sang hàng liền trước.'],
            )
        return (
            'Kết quả phép cộng theo cột chưa đúng. Em cộng lại từng cột từ phải sang trái nhé.',
            ['Đặt các chữ số cùng hàng thẳng cột, cộng từ hàng đơn vị sang trái và kiểm tra phần nhớ.'],
        )
    if op == '-':
        return (
            'Kết quả phép trừ theo cột chưa đúng. Em trừ lại từng cột từ phải sang trái và kiểm tra phần mượn nhé.',
            ['Đặt các chữ số cùng hàng thẳng cột, trừ từ hàng đơn vị sang trái và nhớ trả phần mượn.'],
        )
    return (
        'Kết quả phép nhân theo cột chưa đúng. Em kiểm tra lại từng tích riêng và phần nhớ nhé.',
        ['Nhân lần lượt từ phải sang trái, chú ý phần nhớ khi chuyển sang hàng kế tiếp.'],
    )


def review_vertical_work(request, rows):
    """Grade confirmed vertical column arithmetic; return None for non-vertical work."""
    from app.tutoring.work_review import WorkReviewResponse

    core: list[tuple[int, str]] = []
    heading_indices: set[int] = set()
    rule_indices: set[int] = set()
    answer_rows: list[tuple[int, str]] = []

    for row in rows:
        text = row.sourceText.strip()
        if row.rowKind == 'HEADING' or _is_heading_line(text):
            heading_indices.add(row.lineIndex)
        elif _is_rule_line(text):
            rule_indices.add(row.lineIndex)
        elif _ANSWER_PREFIX.match(text):
            answer_rows.append((row.lineIndex, text))
        else:
            core.append((row.lineIndex, text))

    column, issue = _parse_column_rows(core)
    if column is None and issue is None:
        return None

    updated = rows.copy()
    for idx in heading_indices:
        updated[idx] = updated[idx].model_copy(update={
            'rowKind': 'HEADING', 'status': 'OK', 'errorKind': 'NONE',
            'arithmeticCorrect': None, 'feedback': 'Đây là tiêu đề phần đặt tính.', 'hints': [],
        })
    for idx in rule_indices:
        updated[idx] = updated[idx].model_copy(update={
            'rowKind': 'HEADING', 'status': 'OK', 'errorKind': 'NONE',
            'arithmeticCorrect': None, 'feedback': 'Đây là gạch ngang của phép đặt tính.', 'hints': [],
        })

    def needs_confirmation(summary: str, row_feedback: str, next_action: str) -> WorkReviewResponse:
        for idx, _ in core:
            updated[idx] = updated[idx].model_copy(update={
                'rowKind': 'UNVERIFIABLE', 'status': 'UNSURE', 'errorKind': 'NONE',
                'arithmeticCorrect': None, 'feedback': row_feedback, 'hints': [],
            })
        for idx, _ in answer_rows:
            updated[idx] = updated[idx].model_copy(update={
                'rowKind': 'ANSWER', 'status': 'UNSURE', 'errorKind': 'NONE',
                'arithmeticCorrect': None, 'feedback': row_feedback, 'hints': [],
            })
        return WorkReviewResponse(
            sourceId=request.sourceId,
            status='NEEDS_REVIEW',
            arithmeticVerified=False,
            complete=None,
            summary=summary,
            praise='',
            alternative='',
            nextAction=next_action,
            missingPart='',
            rows=updated,
        )

    if issue == 'missing_operator':
        return needs_confirmation(
            'Phép đặt tính đang thiếu dấu phép tính nên chưa thể chấm tự động.',
            'Thiếu dấu phép tính giữa các dòng đặt tính. Em đối chiếu ảnh và bổ sung dấu trước khi kiểm tra lại nhé.',
            'Em bổ sung dấu phép tính rồi xác nhận lại bài làm nhé.',
        )
    if issue == 'incomplete_layout':
        return needs_confirmation(
            'Phép đặt tính chưa có dòng kết quả để kiểm tra.',
            'Phép đặt tính còn thiếu dòng kết quả bên dưới. Em kiểm tra lại bố cục rồi xác nhận nhé.',
            'Em bổ sung đầy đủ các dòng của phép đặt tính rồi gửi lại nhé.',
        )
    if issue == 'ambiguous_number':
        return needs_confirmation(
            'Có số dùng dấu chấm chưa rõ hàng nghìn hay phần thập phân.',
            'Em viết lại số cho rõ dấu phân cách trước khi kiểm tra nhé.',
            'Em kiểm tra lại cách viết số rồi gửi lại bài nhé.',
        )
    if issue is not None:
        return needs_confirmation(
            'Bố cục phép đặt tính chưa rõ ràng nên cần em xác nhận lại trước khi chấm.',
            'Chưa xác định chắc chắn thứ tự số và dấu trong cột đặt tính. Em kiểm tra lại từng dòng rồi xác nhận nhé.',
            'Em sắp xếp rõ dòng số trên, dòng có dấu phép tính và dòng kết quả rồi gửi lại nhé.',
        )

    assert column is not None
    expected = _expected_problem_operation(request.problemText)
    if expected is None:
        return needs_confirmation(
            'Chưa có đề bài đầy đủ để đối chiếu phép đặt tính.',
            'Cần đề bài rõ ràng có đủ phép tính để đối chiếu với cột đặt tính em đã viết.',
            'Em nhập hoặc xác nhận lại đề bài gốc rồi kiểm tra lại nhé.',
        )

    exp_a, exp_op, exp_b = expected
    exp_result = _apply_op(exp_a, exp_op, exp_b)
    written_calc_result = _apply_op(column.first_value, column.op, column.second_value)
    arithmetic_matches_written = (column.result_value == written_calc_result)

    op_matches = (column.op == exp_op)
    if exp_op in {'+', '*'}:
        operands_match = (
            (column.first_value == exp_a and column.second_value == exp_b)
            or (column.first_value == exp_b and column.second_value == exp_a)
        )
    else:
        operands_match = (column.first_value == exp_a and column.second_value == exp_b)

    has_operand_or_op_error = not (op_matches and operands_match)

    # Annotate operand and operator rows while preserving exact line order.
    if has_operand_or_op_error:
        # Determine which operand(s)/operator row do not match the problem.
        first_ok = column.first_value in ({exp_a, exp_b} if exp_op in {'+', '*'} else {exp_a})
        second_ok = column.second_value in ({exp_a, exp_b} if exp_op in {'+', '*'} else {exp_b})
        if exp_op in {'+', '*'} and column.first_value == column.second_value and exp_a != exp_b:
            second_ok = False
        if column.op_index == column.first_index:
            if not first_ok or not op_matches:
                msg = ('Dấu phép tính chưa đúng với yêu cầu của đề bài.' if first_ok else
                       'Số ở dòng trên chưa khớp với đề bài. Em đối chiếu lại đề trước khi tính nhé.' if op_matches else
                       'Số ở dòng trên và dấu phép tính chưa khớp với đề bài.')
                updated[column.first_index] = updated[column.first_index].model_copy(update={
                    'rowKind': 'CALCULATION', 'status': 'FIX', 'errorKind': 'OPERAND', 'arithmeticCorrect': None,
                    'feedback': msg,
                    'hints': ['Em đối chiếu lại số ở dòng trên và dấu phép tính với đề bài gốc.'],
                })
            else:
                updated[column.first_index] = updated[column.first_index].model_copy(update={
                    'rowKind': 'CALCULATION', 'status': 'OK', 'errorKind': 'NONE', 'arithmeticCorrect': None,
                    'feedback': 'Số ở dòng trên và dấu phép tính khớp với đề bài.', 'hints': [],
                })
        elif not first_ok:
            updated[column.first_index] = updated[column.first_index].model_copy(update={
                'rowKind': 'CALCULATION', 'status': 'FIX', 'errorKind': 'OPERAND', 'arithmeticCorrect': None,
                'feedback': 'Số ở dòng trên chưa khớp với đề bài. Em đối chiếu lại đề trước khi tính nhé.',
                'hints': ['Em nhìn kỹ từng chữ số của số hạng đầu tiên trong đề bài.'],
            })
        else:
            updated[column.first_index] = updated[column.first_index].model_copy(update={
                'rowKind': 'CALCULATION', 'status': 'OK', 'errorKind': 'NONE', 'arithmeticCorrect': None,
                'feedback': 'Số ở dòng trên khớp với đề bài.', 'hints': [],
            })

        if column.op_index == column.second_index:
            if not op_matches or not second_ok:
                msg = ('Dấu phép tính chưa đúng với yêu cầu của đề bài.' if not op_matches and second_ok else
                       'Số ở dòng dưới chưa khớp với đề bài. Em đối chiếu lại đề nhé.' if op_matches else
                       'Dấu phép tính và số ở dòng dưới chưa khớp với đề bài.')
                updated[column.second_index] = updated[column.second_index].model_copy(update={
                    'rowKind': 'CALCULATION', 'status': 'FIX', 'errorKind': 'OPERAND', 'arithmeticCorrect': None,
                    'feedback': msg,
                    'hints': ['Em đối chiếu lại dấu phép tính và số ở dòng dưới với đề bài gốc.'],
                })
            else:
                updated[column.second_index] = updated[column.second_index].model_copy(update={
                    'rowKind': 'CALCULATION', 'status': 'OK', 'errorKind': 'NONE', 'arithmeticCorrect': None,
                    'feedback': 'Dấu phép tính và số ở dòng dưới khớp với đề bài.', 'hints': [],
                })
        else:
            if column.op_index != column.first_index:
                if not op_matches:
                    updated[column.op_index] = updated[column.op_index].model_copy(update={
                        'rowKind': 'CALCULATION', 'status': 'FIX', 'errorKind': 'OPERAND', 'arithmeticCorrect': None,
                        'feedback': 'Dấu phép tính chưa khớp với yêu cầu của đề bài.',
                        'hints': ['Em xem lại đề bài yêu cầu cộng, trừ hay nhân nhé.'],
                    })
                else:
                    updated[column.op_index] = updated[column.op_index].model_copy(update={
                        'rowKind': 'CALCULATION', 'status': 'OK', 'errorKind': 'NONE', 'arithmeticCorrect': None,
                        'feedback': 'Dấu phép tính khớp với đề bài.', 'hints': [],
                    })
            if not second_ok:
                updated[column.second_index] = updated[column.second_index].model_copy(update={
                    'rowKind': 'CALCULATION', 'status': 'FIX', 'errorKind': 'OPERAND', 'arithmeticCorrect': None,
                    'feedback': 'Số ở dòng dưới chưa khớp với đề bài. Em đối chiếu lại đề nhé.',
                    'hints': ['Em kiểm tra lại từng chữ số của số hạng ở dòng dưới theo đề bài.'],
                })
            else:
                updated[column.second_index] = updated[column.second_index].model_copy(update={
                    'rowKind': 'CALCULATION', 'status': 'OK', 'errorKind': 'NONE', 'arithmeticCorrect': None,
                    'feedback': 'Số ở dòng dưới khớp với đề bài.', 'hints': [],
                })

        # Result row when operands/operator are wrong
        if arithmetic_matches_written:
            updated[column.result_index] = updated[column.result_index].model_copy(update={
                'rowKind': 'CALCULATION', 'status': 'FIX', 'errorKind': 'DEPENDENT', 'arithmeticCorrect': True,
                'feedback': 'Kết quả tính đúng theo các số em viết, nhưng cần sửa số hoặc dấu ở trên rồi tính lại theo đúng đề nhé.',
                'hints': ['Em sửa lại dòng đặt tính theo đúng đề bài rồi tính lại kết quả.'],
            })
        else:
            feedback, hints = _calculation_hint(column.op, column.first_value, column.second_value, column.result_value)
            updated[column.result_index] = updated[column.result_index].model_copy(update={
                'rowKind': 'CALCULATION', 'status': 'FIX', 'errorKind': 'CALCULATION', 'arithmeticCorrect': False,
                'feedback': feedback, 'hints': hints,
            })
    else:
        # Both operands and operator match the problem!
        updated[column.first_index] = updated[column.first_index].model_copy(update={
            'rowKind': 'CALCULATION', 'status': 'OK', 'errorKind': 'NONE', 'arithmeticCorrect': None,
            'feedback': 'Số ở dòng trên khớp với đề bài.', 'hints': [],
        })
        if column.op_index != column.second_index and column.op_index != column.first_index:
            updated[column.op_index] = updated[column.op_index].model_copy(update={
                'rowKind': 'CALCULATION', 'status': 'OK', 'errorKind': 'NONE', 'arithmeticCorrect': None,
                'feedback': 'Dấu phép tính khớp với đề bài.', 'hints': [],
            })
        updated[column.second_index] = updated[column.second_index].model_copy(update={
            'rowKind': 'CALCULATION', 'status': 'OK', 'errorKind': 'NONE', 'arithmeticCorrect': None,
            'feedback': 'Dấu phép tính và số ở dòng dưới khớp với đề bài.'
            if column.op_index == column.second_index else 'Số ở dòng dưới khớp với đề bài.',
            'hints': [],
        })
        if column.result_value == exp_result:
            updated[column.result_index] = updated[column.result_index].model_copy(update={
                'rowKind': 'CALCULATION', 'status': 'OK', 'errorKind': 'NONE', 'arithmeticCorrect': True,
                'feedback': 'Kết quả phép đặt tính đúng theo từng hàng.', 'hints': [],
            })
        else:
            feedback, hints = _calculation_hint(column.op, column.first_value, column.second_value, column.result_value)
            updated[column.result_index] = updated[column.result_index].model_copy(update={
                'rowKind': 'CALCULATION', 'status': 'FIX', 'errorKind': 'CALCULATION', 'arithmeticCorrect': False,
                'feedback': feedback, 'hints': hints,
            })

    # Optional trailing Đáp số row
    for idx, text in answer_rows:
        match = _ANSWER_PREFIX.match(text)
        val_match = _ANSWER_VALUE.fullmatch(match[1]) if match else None
        ans_val = _parse_number(val_match[1]) if val_match else None
        if ans_val is None:
            updated[idx] = updated[idx].model_copy(update={
                'rowKind': 'ANSWER', 'status': 'UNSURE', 'errorKind': 'NONE', 'arithmeticCorrect': None,
                'feedback': 'Chưa đọc rõ giá trị ở dòng kết luận. Em kiểm tra lại nhé.', 'hints': [],
            })
        elif ans_val == exp_result and not has_operand_or_op_error and column.result_value == exp_result:
            updated[idx] = updated[idx].model_copy(update={
                'rowKind': 'ANSWER', 'status': 'OK', 'errorKind': 'NONE', 'arithmeticCorrect': None,
                'feedback': 'Dòng kết luận khớp với kết quả phép đặt tính.', 'hints': [],
            })
        elif has_operand_or_op_error or column.result_value != exp_result:
            updated[idx] = updated[idx].model_copy(update={
                'rowKind': 'ANSWER', 'status': 'FIX', 'errorKind': 'DEPENDENT', 'arithmeticCorrect': None,
                'feedback': 'Em sửa phép đặt tính ở trên rồi cập nhật lại dòng kết luận cho khớp nhé.',
                'hints': ['Sau khi tính lại cột đặt tính, em kiểm tra lại số ghi ở dòng kết luận.'],
            })
        else:
            updated[idx] = updated[idx].model_copy(update={
                'rowKind': 'ANSWER', 'status': 'FIX', 'errorKind': 'EXPLANATION', 'arithmeticCorrect': None,
                'feedback': 'Dòng kết luận chưa khớp với kết quả phép đặt tính ở trên. Em đối chiếu lại nhé.',
                'hints': ['Em ghi lại đúng kết quả vừa tính được ở dòng cuối cột đặt tính.'],
            })

    if all(row.status == 'OK' for row in updated):
        return WorkReviewResponse(
            sourceId=request.sourceId,
            status='CORRECT',
            arithmeticVerified=True,
            complete=True,
            summary='Phép đặt tính và kết quả đều đúng với đề bài.',
            praise='Em đã đặt tính thẳng cột và tính chính xác.',
            nextAction='Em đối chiếu lại từng hàng để ghi nhớ cách làm nhé.',
            alternative='',
            missingPart='',
            rows=updated,
        )

    has_fix = any(row.status == 'FIX' for row in updated)
    return WorkReviewResponse(
        sourceId=request.sourceId,
        status='NEEDS_REVISION' if has_fix else 'NEEDS_REVIEW',
        arithmeticVerified=False,
        complete=True if has_fix else None,
        summary='Em xem dòng cần sửa trong phép đặt tính bên dưới nhé.' if has_fix
                else 'Cần kiểm tra lại dòng chưa rõ trong phép đặt tính.',
        praise='',
        nextAction='Em sửa lại dòng cần chỉnh trong phép đặt tính rồi gửi kiểm tra lại nhé.' if has_fix
                   else 'Em xác nhận lại các dòng trong bài rồi kiểm tra lại nhé.',
        alternative='',
        missingPart='',
        rows=updated,
    )
