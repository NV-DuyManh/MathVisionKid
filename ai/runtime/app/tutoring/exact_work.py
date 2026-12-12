"""Check complete written equations against a plan proved from the confirmed source."""
import ast
from dataclasses import dataclass
from fractions import Fraction
from itertools import product
import re

from app.tutoring.lesson import calculate_exact, expression_at, Plan, written_calculation_sides
from app.tutoring.math_knowledge import normalized_units, quantity_unit
from app.tutoring.short_math import _measurement_expression
from app.tutoring.work_review import (
    _ANSWER_LABEL, _DOTTED_GROUP, _DOT_CLARIFICATION, _fallback, _written_comparison_rows,
    ReviewedRow, WorkReviewResponse,
)


_OPERATOR = str.maketrans('×÷:−–⁄∕', '*//--//')
# Strict labels for equations that contain an ordinal. Other prose labels may
# contain letters, but their numbers cannot be mistaken for operands.
_LABEL = re.compile(r'^([^\W\d_][^\d=+*/×÷:：−-]*?|sau (?:khi )?giam lan [12])\s*[:：]\s*(?=[\d(+−-])', re.I)
_NUMBER = r'[+−-]?\d+(?:[.,]\d+)?(?:\s*/\s*[1-9]\d*)?'
_UNIT = r'[^\W\d_]+[²³]?(?:\s*/\s*[^\W\d_]+|\s+[a-z]+){0,2}|%'
_AMOUNT = re.compile(fr'\s*({_NUMBER})\s*(?:\(\s*({_UNIT})\s*\)|({_UNIT}))?\s*[.。．]?')
_SPLIT_ANSWER = re.compile(r'\s+va\s+|;\s*|,\s+(?=(?:o to|xe may)\b)')
_VEHICLE_ANSWER = re.compile(r'^(o to|xe may)\s*(?:[:：]\s*)?(?=\d)')
_ARITHMETIC = re.compile(r'[\d.,+*/()\-×÷:−–\s]+')
_PERCENT = re.compile(r'(?<![\d.,])(\d+(?:[.,]\d+)?)\s*%')
_MAX_GROUPED_NUMBERS = 4
_QUANTITY_LABEL = re.compile(r'^(?:do dai )?(chieu rong|chieu dai|chieu cao|day be|day lon|day [a-z]{2}|'
                             r'nua chu vi|dien tich|the tich|tong van toc)\b')


@dataclass(frozen=True)
class _Operation:
    expression: str
    value: Fraction
    unit: str
    title: str
    dependencies: tuple[int, ...] = ()


def _expression(text):
    text = text.strip().replace(',', '.')
    if ':' in text or '÷' in text:
        text = re.sub(r'(?<![\d.])(\d+(?:\.\d+)?)\s*/\s*(\d+(?:\.\d+)?)(?![\d.])', r'(\1/\2)', text)
    return text.translate(_OPERATOR).strip()


def _form(node, expression, earned, *, inner=False, fractions=False):
    if isinstance(node, ast.Constant):
        return Fraction(ast.get_source_segment(expression, node))
    if isinstance(node, ast.UnaryOp):
        value = _form(node.operand, expression, earned, inner=True, fractions=fractions)
        if isinstance(value, Fraction):
            return -value if isinstance(node.op, ast.USub) else value
        return type(node.op).__name__, value
    if inner:
        value = calculate_exact(ast.get_source_segment(expression, node))
        if value in earned or (fractions and isinstance(node.op, ast.Div)
                               and isinstance(node.left, ast.Constant)
                               and isinstance(node.right, ast.Constant)):
            return value
    operator = type(node.op).__name__
    left = _form(node.left, expression, earned, inner=True, fractions=fractions)
    right = _form(node.right, expression, earned, inner=True, fractions=fractions)
    if operator == 'Add':
        terms = [x for term in (left, right) for x in
                 (term[1] if isinstance(term, tuple) and term[0] == 'Add' else (term,))]
        return 'Add', tuple(sorted(terms, key=repr))
    if operator in {'Mult', 'Div'}:
        numerator, denominator = [], []
        for term, inverse in ((left, False), (right, operator == 'Div')):
            if isinstance(term, tuple) and term[0] == 'Product':
                a, b = term[1:]
                numerator.extend(b if inverse else a)
                denominator.extend(a if inverse else b)
            else:
                (denominator if inverse else numerator).append(term)
        return 'Product', tuple(sorted(numerator, key=repr)), tuple(sorted(denominator, key=repr))
    return operator, left, right


def _signature(expression, earned, fractions=False):
    calculate_exact(expression)
    node = ast.parse(expression, mode='eval').body
    if not isinstance(node, ast.BinOp):
        return None
    return _form(node, expression, earned, fractions=fractions)


def _same_unit(actual, expected):
    actual, expected = normalized_units(actual), normalized_units(expected)
    if actual == expected or {actual, expected} == {'que', 'que tinh'}:
        return True
    return bool(actual and expected and (unit := quantity_unit(actual)) is not None
                and unit == quantity_unit(expected))


def _amount(text):
    value = _AMOUNT.fullmatch(text)
    if not value:
        return None
    return Fraction(value[1].replace(' ', '').replace(',', '.').replace('−', '-')), value[2] or value[3] or ''


def _groupings(text):
    numbers = {match[1] for match in _DOTTED_GROUP.finditer(text) if not match[2]}
    yield text
    if len(numbers) > _MAX_GROUPED_NUMBERS:
        return
    for choices in product((False, True), repeat=len(numbers)):
        grouped = {number for number, selected in zip(sorted(numbers), choices) if selected}
        if grouped:
            yield _DOTTED_GROUP.sub(
                lambda match: match[1].replace('.', '') if not match[2] and match[1] in grouped else match[0], text)


def _answer(text, finals):
    parts = _SPLIT_ANSWER.split(text)
    if len(parts) != len(finals):
        return None
    matched = set()
    for index, part in enumerate(parts):
        part = part.strip()
        expected = finals[index]
        if label := _VEHICLE_ANSWER.match(part):
            expected = next((item for item in finals if normalized_units(item.title).endswith(label[1])), None)
            if expected is None:
                return 'EXPLANATION'
            part = part[label.end():]
        if expected in matched:
            return 'EXPLANATION'
        matched.add(expected)
        interpretations = [amount for option in _groupings(part) if (amount := _amount(option)) is not None]
        if not interpretations:
            return None
        if not any(value == expected.value for value, _ in interpretations):
            return 'EXPLANATION'
        if not any(value == expected.value and _same_unit(unit, expected.unit) for value, unit in interpretations):
            return 'UNIT'
    return 'NONE'


def _equation(text, operation, earned, fractions):
    """Match the actual operation first, then check every written equality."""
    target = normalized_units(operation.unit)
    text = normalized_units(text)
    label = _LABEL.match(text)
    mislabeled = False
    if label:
        name = label[1].strip()
        title = normalized_units(operation.title)
        quantity = _QUANTITY_LABEL.match(name)
        if quantity:
            role = quantity[1]
            if role == 'dien tich be khong nap':
                role = 'dien tich toan phan'
            elif re.fullmatch(r'day [a-z]{2}', role) and role != 'day be':
                role = 'day'
            mislabeled = not re.search(r'\b' + re.escape(role) + r'\b', title)
        direction = re.fullmatch(r'(?:khoang )?cach (a|b)', name)
        if direction and f'từ {direction[1].upper()} ' not in operation.title:
            return None
        if name.startswith('sau giam lan ') and (
                (name.endswith('1') and 'lần giảm đầu' not in operation.title)
                or (name.endswith('2') and 'lần giảm thứ hai' not in operation.title)):
            return None
        text = text[label.end():]
    sides = re.split(r'\s*([=＝≈])\s*', text)
    if len(sides) < 3 or (amount := _amount(sides[-1])) is None:
        return None
    lhs = sides[0]
    value, unit = amount
    percent = target == '%'
    # Some lessons present percentages as points, others use ratios in an
    # equality chain. The written LHS must match the proved operation either way.
    calculation = _measurement_expression(lhs, target) if quantity_unit(target) else None
    if calculation is None:
        parsed = _PERCENT.sub(r'(\1/100)', lhs) if not percent else lhs
        if percent and '%' in lhs:
            parsed = _PERCENT.sub(r'\1', lhs)
            # Point notation can only be added/subtracted directly.
            if re.search(r'[×*/÷:]', parsed):
                return None
        if not _ARITHMETIC.fullmatch(parsed):
            return None
        calculation = _expression(parsed)
    expected_forms = {_signature(operation.expression, prior, fractions=fractions)
                      for prior in (earned, set())}
    expected_forms.discard(None)
    equivalent = _signature(calculation, set(), fractions=fractions) in expected_forms
    ratio = percent and '%' not in lhs and not equivalent and _signature(
        f'({calculation})*100', set(), fractions=fractions) in expected_forms
    if not equivalent and not ratio:
        # A relative price change divides by the original price. Diagnose a
        # wrong base even if the pupil's rounded quotient is internally valid.
        if percent and 'giảm giá' in operation.title:
            wrong_base = re.fullmatch(r'(\d+(?:\.\d+)?)/(\d+(?:\.\d+)?)(?:\*100)?', ''.join(calculation.split()))
            correct_base = re.fullmatch(r'(\d+(?:\.\d+)?)/(\d+(?:\.\d+)?)\*100', operation.expression)
            if wrong_base and correct_base and wrong_base[1] == correct_base[1] and wrong_base[2] != correct_base[2]:
                return 'OPERAND'
        return None
    if '≈' in sides[1::2]:
        return None
    for part in sides[2::2]:
        written = _amount(part)
        if written is None:
            return None
        number, symbol = written
        if percent and ratio and not symbol:
            number *= 100
        if number != operation.value:
            return 'CALCULATION'
        if symbol and not _same_unit(symbol, target):
            return 'UNIT'
    if not _same_unit(unit, target) and unit:
        return 'UNIT'
    if percent and not unit:
        return None
    return 'LABEL' if mislabeled else 'NONE'


def _operations(plan):
    prior = []
    operations = []
    for step in plan.steps:
        expression = expression_at(step, prior)
        value = calculate_exact(expression)
        prior.append(str(value))
        dependencies = tuple(int(index) for index in re.findall(r'\{s(\d+)\}', step.expression))
        operations.append(_Operation(expression, value, step.unit, step.title, dependencies))
    indices = plan.finalAnswerSteps or (plan.finalAnswerStep,)
    return operations, [operations[index] for index in indices]


def _source_conflict(request, rows, texts, plan, finals):
    """Flag an explicit wrong result for a known quantity before cloud review."""
    if plan.topic == 'Diện tích và dung tích bể không nắp':
        expected = next(step for step in finals if step.title == 'Tìm diện tích toàn phần')
        labels = {'dien tich toan phan', 'dien tich be khong nap'}
        feedback = 'Bể không có nắp. Em chỉ cộng diện tích xung quanh với diện tích một mặt đáy nhé.'
    elif plan.topic == 'Giá vốn khi lãi theo giá bán':
        expected = finals[0]
        labels = {'gia von'}
        feedback = 'Đề tính tiền lãi theo giá bán. Em lấy giá bán nhân với tỉ lệ lãi, rồi trừ tiền lãi khỏi giá bán nhé.'
    else:
        return None
    for row, text in zip(rows, texts):
        normalized = normalized_units(text)
        if (label := _LABEL.match(normalized)) and label[1].strip() in labels:
            sides = re.split(r'[=＝]', normalized[label.end():])
            if len(sides) < 2:
                continue
            answer = sides[-1]
        elif len(finals) == 1 and _ANSWER_LABEL.match(row.sourceText):
            answer = re.split(r'[:：]', normalized, maxsplit=1)[-1]
        else:
            continue
        values = {amount[0] for variant in _groupings(answer)
                  if (amount := _amount(variant)) and (not amount[1] or _same_unit(amount[1], expected.unit))}
        if values and expected.value not in values:
            revised = rows.copy()
            revised[row.lineIndex] = row.model_copy(update={'status': 'FIX', 'errorKind': 'OPERAND',
                                                           'feedback': feedback, 'hints': []})
            return _fallback(request, revised)
    return None


def _pure_arithmetic(source):
    text = normalized_units(source).rstrip(' .?')
    match = re.fullmatch(r'tinh(?: nhanh)?\s*:?\s*(.+)', text)
    return match is not None and _ARITHMETIC.fullmatch(match[1]) is not None


def _review(request, rows):
    # Keep this path limited to complete source proofs. Other plans and
    # alternative derivations still use independent review.
    from app.tutoring.applied_tasks import verified_plan
    from app.tutoring.short_math import verified_plan as short_plan

    arithmetic = _pure_arithmetic(request.problemText)
    if arithmetic and (sum(row.rowKind == 'CALCULATION' for row in rows) < 2
                       or any(row.feedback == _DOT_CLARIFICATION for row in rows)):
        return None
    proof = short_plan(request.problemText) if arithmetic else verified_plan(request.problemText)
    if not proof:
        return None
    plan = Plan.model_validate(proof)
    operations, finals = _operations(plan)
    texts = _written_comparison_rows([row.sourceText for row in rows], request.problemText)
    if conflict := _source_conflict(request, rows, texts, plan, finals):
        return conflict
    if any(row.rowKind == 'EXPLANATION' for row in rows):
        return None

    fractions = arithmetic and '/' in request.problemText and ':' not in request.problemText
    subexpressions = []
    if arithmetic and len(operations) == 1:
        expression = operations[0].expression
        tree = ast.parse(expression, mode='eval').body
        subexpressions = [_Operation(part, calculate_exact(part), '', '')
            for node in ast.walk(tree) if isinstance(node, ast.BinOp) and node is not tree
            if (part := ast.get_source_segment(expression, node)) is not None]
    revised = rows.copy()
    earned = set()
    finished = set()
    answer_index = None
    with_unit = set()
    for row, text in zip(rows, texts):
        if row.rowKind == 'HEADING':
            continue
        if answer_index is not None:
            return None
        text = normalized_units(text)
        if _ANSWER_LABEL.match(row.sourceText):
            if not all(item in finished for item in finals):
                return None
            label = re.match(r'(?:dap so|dap an|ket qua)\s*[:：]', text)
            result = _answer(text[label.end():], finals) if label else None
            answer_index = row.lineIndex
        else:
            # Already earned values may replace subexpressions, such as the
            # bracketed sum of a calculation done on a preceding line.
            options = []
            for operation in (*operations, *subexpressions):
                if operation in finished or any(operations[index] not in finished for index in operation.dependencies):
                    continue
                current_earned = earned.copy()
                # The pupil may compute a percent multiplier mentally.
                if operation.unit == 'đồng' and (multiplier := re.search(r'\(100[+-][\d.]+\)', operation.expression)):
                    current_earned.add(calculate_exact(multiplier[0]))
                for interpretation in _groupings(text):
                    try:
                        outcome = _equation(interpretation, operation, current_earned, fractions)
                    except (ValueError, SyntaxError, ArithmeticError):
                        continue
                    if outcome is not None:
                        options.append((outcome, operation, interpretation))
            accepted = {(operation, interpretation) for result, operation, interpretation in options if result == 'NONE'}
            if len(accepted) > 1:
                return None
            if accepted:
                operation, interpretation = accepted.pop()
                finished.add(operation)
                earned.add(operation.value)
                amount = _amount(re.split(r'[=＝]', interpretation)[-1])
                if amount and _same_unit(amount[1], operation.unit):
                    with_unit.add(operation)
                result = 'NONE'
            elif options:
                result = options[0][0]
            elif fractions and (sides := written_calculation_sides(text)) and len(sides) == 2:
                values = [calculate_exact(side) for side in sides]
                if values[0] != values[1] or not any(values[0] == op.value for op in subexpressions):
                    return None
                result = 'NONE'
            else:
                return None
        kind = 'ANSWER' if answer_index == row.lineIndex else 'CALCULATION'
        if result is None:
            return None
        if result != 'NONE':
            feedback = {
                'CALCULATION': 'Em kiểm tra lại phép tính và đổi đơn vị ở dòng này nhé.',
                'UNIT': 'Em kiểm tra lại đơn vị của kết quả theo yêu cầu của đề nhé.',
                'OPERAND': 'Em chia phần chênh lệch cho giá ban đầu để tính phần trăm giảm nhé.',
                'EXPLANATION': 'Đáp số chưa khớp với phép tính. Em đối chiếu lại các kết quả nhé.',
                'LABEL': 'Em ghi lại tên của đại lượng mà phép tính vừa tìm được nhé.',
            }[result]
            revised[row.lineIndex] = row.model_copy(update={'rowKind': kind, 'status': 'FIX',
                'errorKind': 'EXPLANATION' if result == 'LABEL' else result, 'feedback': feedback, 'hints': [],
                'arithmeticCorrect': False if result == 'CALCULATION' and kind == 'CALCULATION' else None})
            return _fallback(request, revised)
        revised[row.lineIndex] = row.model_copy(update={'rowKind': kind, 'status': 'OK', 'errorKind': 'NONE',
            'feedback': 'Đáp số khớp với các phép tính.' if kind == 'ANSWER' else 'Phép tính khớp với dữ kiện của đề.',
            'hints': [], 'arithmeticCorrect': True if kind == 'CALCULATION' else None})
    if not all(item in finished for item in finals):
        return None
    if answer_index is None and not all(item in with_unit for item in finals):
        return None
    return WorkReviewResponse(sourceId=request.sourceId, status='CORRECT', complete=True, arithmeticVerified=True,
        rows=revised, summary='Các phép tính và đáp số khớp với dữ kiện của đề.',
        praise='Em đã hoàn thành các phép tính cần thiết.', nextAction='Em đọc lại kết quả và đơn vị nhé.')


def review_exact_work(request, rows: list[ReviewedRow]) -> WorkReviewResponse | None:
    try:
        return _review(request, rows)
    except (ValueError, SyntaxError, ArithmeticError, TypeError):
        return None
