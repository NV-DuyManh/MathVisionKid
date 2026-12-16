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
    _ANSWER_LABEL, _DOTTED_GROUP, _DOT_CLARIFICATION, _fallback, _written_comparison_rows, _written_quantity,
    ReviewedRow, WorkReviewResponse,
)


_OPERATOR = str.maketrans('×÷:−–⁄∕', '*//--//')
# Strict labels for equations that contain an ordinal. Other prose labels may
# contain letters, but their numbers cannot be mistaken for operands.
_LABEL = re.compile(r'^([^\W\d_][^\d=+*/×÷:：−-]*?|sau (?:khi )?giam lan [12]|dien tich \d{1,2} cua (?:ra vao|so))\s*[:：]\s*(?=[\d(+−-])', re.I)
_NUMBER = r'[+−-]?\d+(?:[.,]\d+)?(?:\s*/\s*[1-9]\d*)?'
_UNIT = r'[^\W\d_]+[²³]?(?:\s*/\s*[^\W\d_]+|\s+[a-z]+){0,2}|%'
_AMOUNT = re.compile(fr'\s*({_NUMBER})\s*(?:\(\s*({_UNIT})\s*\)|({_UNIT}))?\s*[.。．]?')
_PERCENT_CONVERSION = re.compile(fr'({_NUMBER})(?:\s*[*×]\s*100)?\s*=\s*(.+(?:%|phan tram)\s*\)?)\s*\.?')
_SPLIT_ANSWER = re.compile(r'\s+va\s+|;\s*|,\s+(?=(?:o to|xe may|xe thu (?:nhat|hai|ba))\b)')
_PART_ANSWER = re.compile(r'^([ab])[.)]\s*')
_TRUCK_RESULT = re.compile(r'^xe thu (nhat|hai|ba) (?:cho|cho duoc)$')
_VEHICLE_ANSWER = re.compile(r'^(o to|xe may|xe thu (?:nhat|hai|ba))\s*(?:[:：]\s*)?(?=\d)')
_ARITHMETIC = re.compile(r'[\d.,+*/()\-×÷:−–\s]+')
_PERCENT = re.compile(r'(?<![\d.,])(\d+(?:[.,]\d+)?)\s*%')
_MAX_GROUPED_NUMBERS = 4
_QUANTITY_LABEL = re.compile(r'^(?:do dai )?(chieu rong|chieu dai|chieu cao|day be|day lon|day [a-z]{2}|'
                             r'nua chu vi|dien tich|the tich|tong van toc|gia ban dau|gia moi)\b')
_PERCENT_BASE_FEEDBACK = {
    'Tìm tỉ số phần trăm giảm giá': 'Em chia phần chênh lệch cho giá ban đầu để tính phần trăm giảm nhé.',
    'Tìm tỉ lệ vượt kế hoạch': 'Em chia phần vượt cho số sản phẩm theo kế hoạch nhé.',
    'Tìm tỉ lệ nước': 'Em chia thể tích nước đang có cho thể tích cả bể nhé.',
}


@dataclass(frozen=True)
class _Operation:
    expression: str
    value: Fraction
    unit: str
    title: str
    dependencies: tuple[int, ...] = ()


def _expression(text, fractions=False):
    text = text.strip().replace(',', '.')
    if fractions or ':' in text or '÷' in text:
        text = ''.join(f'({part.strip()})' if re.fullmatch(r'\s*\d+(?:\.\d+)?\s*/\s*\d+(?:\.\d+)?\s*', part)
                       else part for part in re.split(r'([()+*×÷:−–-])', text))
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


def _expanded_sum(form):
    if not form or form[0] != 'Product' or form[2] or len(form[1]) != 2:
        return None
    for factor, bracket in (form[1], form[1][::-1]):
        if (isinstance(factor, Fraction) and isinstance(bracket, tuple)
                and bracket[0] == 'Add' and all(isinstance(term, Fraction) for term in bracket[1])):
            terms = [factor if term == 1 else ('Product', tuple(sorted((factor, term), key=repr)), ())
                     for term in bracket[1]]
            return 'Add', tuple(sorted(terms, key=repr))
    return None


def _fraction_division_review(calculation, operation, earned):
    expected, submitted = (ast.parse(text, mode='eval').body for text in (operation.expression, calculation))
    if not isinstance(expected, ast.BinOp) or not isinstance(submitted, ast.BinOp):
        return None
    if not isinstance(expected.op, ast.Div) or not isinstance(submitted.op, ast.Mult):
        return None

    def operands(node, text):
        return [_form(side, text, earned, inner=True, fractions=True)
                for side in (node.left, node.right)]

    numerator, divisor = operands(expected, operation.expression)
    factors = sorted(operands(submitted, calculation), key=repr)
    if isinstance(divisor, Fraction) and divisor and factors == sorted((numerator, 1 / divisor), key=repr):
        return 'RECIPROCAL'
    if factors == sorted((numerator, divisor), key=repr):
        return 'DIVISION'
    return None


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
    unit = value[2] or value[3] or ''
    number = Fraction(value[1].replace(' ', '').replace(',', '.').replace('−', '-'))
    return number, '%' if unit == 'phan tram' else unit


def _time_expression(text, unit):
    terms = re.split(r'(?<=[a-z])\s*([+−-])\s*(?=\d)', text)
    operands = [_measurement_expression(term, unit) for term in terms[::2]]
    if all(operands):
        operands = [operand.removeprefix('0+') for operand in operands]
        expression = f'({operands[0]})'
        for operator, operand in zip(terms[1::2], operands[1:]):
            expression += f'{operator.translate(_OPERATOR)}({operand})'
        return expression
    return None


def _equation_amount(text, target, *, allow_expression=False):
    amount = _amount(text)
    target_unit = quantity_unit(target)
    if target_unit and target_unit[0] == 'time':
        measured = _written_quantity(text)
        if measured and measured.quantity[0] == 'time':
            return measured.quantity[1] / target_unit[1], target
    if amount is None and allow_expression and not target and _ARITHMETIC.fullmatch(text):
        return calculate_exact(_expression(text)), ''
    return amount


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


def _answer(text, finals, *, lettered=False):
    parts = _SPLIT_ANSWER.split(text)
    if len(parts) != len(finals):
        return None
    matched = set()
    for index, part in enumerate(parts):
        part = part.strip()
        expected = finals[index]
        if lettered and (label := _PART_ANSWER.match(part)):
            expected = finals['ab'.index(label[1])]
            part = part[label.end():]
        if label := _VEHICLE_ANSWER.match(part):
            expected = next((item for item in finals if normalized_units(item.title).endswith(label[1])), None)
            if expected is None:
                return 'EXPLANATION'
            part = part[label.end():]
        if expected in matched:
            return 'EXPLANATION'
        matched.add(expected)
        interpretations = [amount for option in _groupings(part)
                           if (amount := _equation_amount(option, normalized_units(expected.unit))) is not None]
        if not interpretations:
            return None
        if not any(value == expected.value for value, _ in interpretations):
            return 'EXPLANATION'
        if not any(value == expected.value and _same_unit(unit, expected.unit) for value, unit in interpretations):
            return 'UNIT'
    return 'NONE'


def _wrong_percentage_basis(calculation, operation, final_unit):
    if operation.title not in _PERCENT_BASE_FEEDBACK:
        return False
    quotient = r'(\([^()]+\)|\d+(?:\.\d+)?)/(\d+(?:\.\d+)?)'
    proposed = re.fullmatch(quotient + r'(\*100)?', ''.join(calculation.split()))
    expected = re.fullmatch(quotient + r'\*100', operation.expression)
    if not proposed or not expected or not (proposed[3] or final_unit == '%'):
        return False
    part, total = map(calculate_exact, expected.groups())
    written_part, written_total = map(calculate_exact, proposed.groups()[:2])
    if written_part == part and written_total != total:
        return True
    return (operation.title == 'Tìm tỉ lệ nước' and written_total == total
            and written_part == total - part and written_part != part)


def _equation(text, operation, earned, fractions, *, arithmetic=False):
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
        truck = _TRUCK_RESULT.fullmatch(name)
        if truck and title.startswith('tim luong hang xe thu '):
            mislabeled = not title.endswith('xe thu ' + truck[1])
        direction = re.fullmatch(r'(?:khoang )?cach (a|b)', name)
        if direction and f'từ {direction[1].upper()} ' not in operation.title:
            return None
        if name.startswith('sau giam lan ') and (
                (name.endswith('1') and 'lần giảm đầu' not in operation.title)
                or (name.endswith('2') and 'lần giảm thứ hai' not in operation.title)):
            return None
        text = text[label.end():]
    if not mislabeled and (edge_witness := _cube_edge_witness(text, operation)):
        return edge_witness
    sides = re.split(r'\s*([=＝≈])\s*', text)
    if len(sides) < 3 or (amount := _equation_amount(sides[-1], target)) is None:
        return None
    lhs = sides[0]
    value, unit = amount
    percent = target == '%'
    # Some lessons present percentages as points, others use ratios in an
    # equality chain. The written LHS must match the proved operation either way.
    calculation = (_time_expression(lhs, target) if target == 'gio'
                   else _measurement_expression(lhs, target) if quantity_unit(target) else None)
    if calculation is None:
        parsed = _PERCENT.sub(r'(\1/100)', lhs) if not percent else lhs
        if percent and '%' in lhs:
            parsed = _PERCENT.sub(r'\1', lhs)
            # Point notation can only be added/subtracted directly.
            if re.search(r'[×*/÷:]', parsed):
                return None
        if not _ARITHMETIC.fullmatch(parsed):
            return None
        calculation = _expression(parsed, fractions)
    expected_forms = {_signature(operation.expression, prior, fractions=fractions)
                      for prior in (earned, set())}
    expected_forms.discard(None)
    actual_form = _signature(calculation, set(), fractions=fractions)
    equivalent = actual_form in expected_forms or (
        target == 'gio' and _signature(calculation, earned, fractions=fractions) in expected_forms)
    expanded = _expanded_sum(actual_form) if arithmetic and not equivalent else None
    division = _fraction_division_review(calculation, operation, earned) if fractions and not equivalent else None
    equivalent = equivalent or expanded in expected_forms or division == 'RECIPROCAL'
    ratio = percent and '%' not in lhs and not equivalent and _signature(
        f'({calculation})*100', set(), fractions=fractions) in expected_forms
    if not equivalent and not ratio:
        if percent and _wrong_percentage_basis(calculation, operation, unit):
            return 'OPERAND'
        if division == 'DIVISION':
            return 'DIVISION'
        if expanded and any(form[0] == 'Add' and len(expanded[1]) < len(form[1])
                            and all(expanded[1].count(term) <= form[1].count(term) for term in expanded[1])
                            for form in expected_forms):
            return 'FACTORS'
        return None
    if '≈' in sides[1::2]:
        return None
    for part in sides[2::2]:
        written = _equation_amount(part, target, allow_expression=True)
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
    elif plan.topic == 'Giảm rồi tăng giá':
        expected = finals[1]
        labels = {'gia moi', 'gia sau khi tang'}
        feedback = 'Em cộng số tiền tăng thêm vào giá đã giảm nhé.'
    elif plan.topic == 'Lượng dầu còn lại':
        expected = finals[0]
        labels = {'so lit con lai', 'luong dau con lai'}
        feedback = 'Đề hỏi lượng dầu còn lại. Em trừ lượng đã bán khỏi lượng ban đầu nhé.'
    elif plan.topic == 'Chiều cao hình thang':
        expected = finals[0]
        labels = {'chieu cao', 'chieu cao hinh thang'}
        feedback = 'Em nhân diện tích với hai rồi chia cho tổng độ dài hai đáy nhé.'
    elif plan.topic == 'Đuổi kịp xe đi trước':
        expected = finals[0]
        labels = {'thoi gian duoi kip'}
        feedback = 'Hai xe đi cùng chiều. Em chia quãng đường đi trước cho hiệu hai vận tốc nhé.'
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


_NAMED_RESULTS = {
    'Tìm diện tích phủ kem': (r'dien tich (?:phan banh )?(?:duoc |can )?phu kem',
        'Chỉ các mặt bên và mặt trên được phủ kem. Em đếm lại số mặt được phủ nhé.'),
    'Tìm tỉ số số lần xuất hiện': (r'ti so (?:can tim|so lan xuat hien)',
        'Em dùng số lần mặt được hỏi xuất hiện làm tử số và tổng số lần gieo làm mẫu số nhé.'),
    'Tìm diện tích cần quét vôi': (r'dien tich (?:can |phan )?quet voi',
        'Em kiểm tra tổng diện tích tường và trần, rồi trừ cả cửa ra vào lẫn cửa sổ nhé.'),
    'Tìm chiều dài đáy': (r'chieu dai day(?: hop)?',
        'Mỗi đầu đều bị cắt một góc. Em trừ hai lần cạnh hình vuông ở hai đầu chiều dài tấm bìa nhé.'),
    'Tìm chiều rộng đáy': (r'chieu rong day(?: hop)?',
        'Mỗi đầu đều bị cắt một góc. Em trừ hai lần cạnh hình vuông ở hai đầu chiều rộng tấm bìa nhé.'),
    'Tìm vận tốc trung bình': (r'van toc trung binh(?: ca quang duong)?',
        'Hai chiều mất thời gian khác nhau. Em lấy tổng quãng đường chia cho tổng thời gian nhé.'),
    'Tìm thể tích hình nhỏ': (r'the tich(?: hinh nho)?',
        'Em lấy cạnh hình nhỏ nhân với chính nó đủ ba thừa số. Kết quả dùng đơn vị khối nhé.'),
    'Tìm lượng hàng xe thứ hai': (r'xe thu hai (?:cho|cho duoc)',
        'Em cộng đúng phần chênh lệch giữa xe thứ hai và xe thứ ba nhé.'),
}


def _dice_source_fact(source, text, operation):
    fact = re.fullmatch(r'so lan mat ([1-6]) cham xuat hien la (\d+) trong (\d+) lan (?:gieo|tung)[.]?', text)
    face = re.search(r'\bmat ([1-6]) cham\b', normalized_units(source))
    return bool(fact and face and fact[1] == face[1] and operation.expression == f'{fact[2]}/{fact[3]}')


def _named_result_error(source, equality, label, plan, operations):
    """Give a targeted correction only when a named, known result conflicts."""
    if label is None:
        return None
    for operation in operations:
        rule = _NAMED_RESULTS.get(operation.title)
        if (operation.title in {'Tìm chiều dài đáy', 'Tìm chiều rộng đáy'}
                and plan.topic != 'Gấp hộp không nắp từ tấm bìa'):
            rule = None
        # Use the requested activity from the question, not a hard-coded label.
        if operation.title == 'Tìm số học sinh của nhóm được hỏi':
            question = re.search(r'\bb[.)]\s*co bao nhieu hoc sinh thich ([a-z ]{2,45}?) nhat', normalized_units(source))
            if question and label[1].strip() == 'so hoc sinh thich ' + question[1]:
                rule = (re.escape(label[1].strip()), 'Em nhân sĩ số với tỉ lệ của nhóm được hỏi nhé.')
        if rule is None or not re.fullmatch(rule[0], label[1].strip()):
            continue
        parts = re.split(r'[=＝]', equality)
        if len(parts) != 2:
            return None
        number = _equation_amount(parts[-1], normalized_units(operation.unit))
        if number is None or number[0] == operation.value:
            return None  # A different valid derivation may still be independently verified.
        return 'SOURCE_RESULT', rule[1]
    return None


_EQUAL_TRIP_DISTANCE = re.compile(
    rf'(?:xet|gia su(?: quang duong(?: a den b)? (?:la|bang))?) ({_NUMBER})\s*km (?:moi chieu|moi luot)[.]?')


def _cube_edge_witness(text, operation):
    if not operation.expression.startswith('sqrt('):
        return None
    value, unit = operation.value, normalized_units(operation.unit)
    shape = re.fullmatch(rf'({_NUMBER})\s*[×*x]\s*({_NUMBER})\s*=\s*(.+?)'
                         r'\s+nen\s+canh (?:dai|la) (.+)', text)
    if not shape:
        return None
    if (_amount(shape[1]) != (value, '') or _amount(shape[2]) != (value, '')
            or _amount(shape[3]) != (value * value, unit + '²')
            or _amount(shape[4]) != (value, unit)):
        return None
    return 'NONE'


def _pure_arithmetic(source):
    text = normalized_units(source).rstrip(' .?')
    match = re.fullmatch(r'tinh(?: nhanh| bang cach thuan tien(?: nhat)?)?\s*:?\s*(.+)', text)
    return match is not None and _ARITHMETIC.fullmatch(match[1]) is not None


def _review(request, rows, proof=None):
    # Keep this path limited to complete source proofs. Other plans and
    # alternative derivations still use independent review.
    from app.tutoring.applied_tasks import round_trip_plan, verified_plan
    from app.tutoring.short_math import verified_plan as short_plan

    arithmetic = _pure_arithmetic(request.problemText)
    convenient = 'bang cach thuan tien' in normalized_units(request.problemText)
    if arithmetic and ((not convenient and sum(row.rowKind == 'CALCULATION' for row in rows) < 2)
                       or any(row.feedback == _DOT_CLARIFICATION for row in rows)):
        return None
    if proof is None:
        proof = short_plan(request.problemText) if arithmetic else verified_plan(request.problemText)
    if not proof:
        return None
    plan = Plan.model_validate(proof)
    operations, finals = _operations(plan)
    lettered = plan.topic in {'Giảm rồi tăng giá', 'Tỉ lệ nước trong bể', 'Tỉ số từ số liệu khảo sát',
                              'Gấp hộp không nắp từ tấm bìa'}
    texts = _written_comparison_rows([row.sourceText for row in rows], request.problemText)
    fruit = None
    if plan.topic == 'Gấp một số lên nhiều lần':
        fruit = re.search(r'\bhỏi (\w+) hái được bao nhiêu quả (\w+)', request.problemText, re.I)
    trip_fact = None
    if plan.topic == 'Vận tốc trung bình trên đường đi và về':
        first_row = next((row for row in rows if row.rowKind != 'HEADING'), None)
        if first_row and (match := _EQUAL_TRIP_DISTANCE.fullmatch(normalized_units(texts[first_row.lineIndex]))):
            distance = Fraction(match[1].replace(',', '.').replace('−', '-').replace(' ', ''))
            source = normalized_units(' '.join(request.problemText.split()))
            if (alternative := round_trip_plan(source, distance)) is not None:
                plan = Plan.model_validate(alternative)
                operations, finals = _operations(plan)
                trip_fact = first_row.lineIndex
    if conflict := _source_conflict(request, rows, texts, plan, finals):
        return conflict

    fractions = arithmetic and '/' in request.problemText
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
        if fruit:
            # Only the subject and fruit named in the verified question can label this step.
            if row.rowKind == 'EXPLANATION' and not finished:
                expected = f'Số quả {fruit[2]} {fruit[1]} hái được là'
                if text.rstrip(' :').casefold() in ('giải', expected.casefold()):
                    revised[row.lineIndex] = row.model_copy(update={
                        'status': 'OK', 'errorKind': 'NONE', 'feedback': 'Em đã xác định đúng bước cần làm.'})
                    continue
                return None
            text = re.sub(rf'\bquả\s+{re.escape(fruit[2])}\b', 'quả', text, flags=re.I)
        text = normalized_units(text).replace('％', '%')
        if row.lineIndex == trip_fact or row.rowKind == 'EXPLANATION':
            if row.lineIndex == trip_fact:
                feedback = 'Có thể chọn cùng một độ dài cho cả hai chiều để tính vận tốc trung bình.'
            elif plan.topic == 'Tỉ số số lần xuất hiện' and _dice_source_fact(request.problemText, text, operations[0]):
                feedback = 'Em đã ghi lại đúng số lần gieo.'
            else:
                return None
            revised[row.lineIndex] = row.model_copy(update={
                'status': 'OK', 'errorKind': 'NONE', 'feedback': feedback, 'hints': [],
            })
            continue
        if _ANSWER_LABEL.match(row.sourceText):
            if not all(item in finished for item in finals):
                return None
            label = re.match(r'(?:dap so|dap an|ket qua)\s*[:：]', text)
            result = _answer(text[label.end():], finals, lettered=lettered) if label else None
            answer_index = row.lineIndex
        else:
            label = _LABEL.match(text)
            equality = text[label.end():] if label else text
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
                if plan.topic == 'Diện tích các mặt phủ kem' and operation in finals:
                    current_earned.add(Fraction(5))  # Four side faces and the top.
                for interpretation in _groupings(text):
                    try:
                        outcome = _equation(interpretation, operation, current_earned, fractions, arithmetic=arithmetic)
                    except (ValueError, SyntaxError, ArithmeticError):
                        continue
                    if outcome is not None:
                        options.append((outcome, operation, interpretation))
            accepted = {(operation, interpretation) for result, operation, interpretation in options if result == 'NONE'}
            # A factored subtotal is a valid intermediate result. If it is
            # followed straight by the answer, the omitted term still matters.
            next_row = row.lineIndex + 1
            final_subtotal = (next((item for item in options if item[0] == 'FACTORS' and item[1] in finals), None)
                              if next_row < len(rows) and rows[next_row].rowKind == 'ANSWER' else None)
            if len(accepted) > 1:
                return None
            if final_subtotal:
                result, operation, _ = final_subtotal
            elif accepted:
                operation, interpretation = accepted.pop()
                finished.add(operation)
                earned.add(operation.value)
                amount = _equation_amount(re.split(r'[=＝]', interpretation)[-1], normalized_units(operation.unit))
                if amount and _same_unit(amount[1], operation.unit):
                    with_unit.add(operation)
                result = 'NONE'
            elif options:
                result, operation, _ = options[0]
            elif (conversion := _PERCENT_CONVERSION.fullmatch(equality)):
                ratio_value = _amount(conversion[1])
                amount = _amount(conversion[2])
                if ratio_value is None or amount is None or amount[1] != '%':
                    return None
                percent_step = next((item for item in finished if item.unit == '%'
                    and ratio_value[0] * 100 == item.value), None)
                if percent_step is None:
                    return None
                if amount[0] == percent_step.value:
                    with_unit.add(percent_step)
                result = 'NONE' if amount[0] == percent_step.value else 'CALCULATION'
            elif fractions and (sides := written_calculation_sides(text)) and len(sides) == 2:
                values = [calculate_exact(side) for side in sides]
                if values[0] != values[1] or not any(values[0] == op.value for op in subexpressions):
                    return None
                result = 'NONE'
            elif (named_error := _named_result_error(request.problemText, equality, label, plan, operations)):
                result, quantity_feedback = named_error
            else:
                return None
        kind = 'ANSWER' if answer_index == row.lineIndex else 'CALCULATION'
        if result is None:
            return None
        if result != 'NONE':
            feedback_by_error = {
                'CALCULATION': 'Em kiểm tra lại phép tính và đổi đơn vị ở dòng này nhé.',
                'UNIT': 'Em kiểm tra lại đơn vị của kết quả theo yêu cầu của đề nhé.',
                'EXPLANATION': 'Đáp số chưa khớp với phép tính. Em đối chiếu lại các kết quả nhé.',
                'LABEL': 'Em ghi lại tên của đại lượng mà phép tính vừa tìm được nhé.',
                'DIVISION': 'Đề yêu cầu chia cho phân số. Em nhân với phân số đảo ngược của số chia nhé.',
                'FACTORS': 'Em kiểm tra lại các số hạng đã đưa vào ngoặc để giữ đủ số hạng của đề nhé.',
            }
            if result == 'SOURCE_RESULT':
                feedback = quantity_feedback
            else:
                feedback = (_PERCENT_BASE_FEEDBACK[operation.title] if result == 'OPERAND'
                            else feedback_by_error[result])
            revised[row.lineIndex] = row.model_copy(update={'rowKind': kind, 'status': 'FIX',
                'errorKind': 'EXPLANATION' if result == 'LABEL' else 'OPERAND' if result in {'DIVISION', 'FACTORS', 'SOURCE_RESULT'} else result,
                'feedback': feedback, 'hints': [],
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
        result = _review(request, rows)
        if result is not None or 'dầu' not in request.problemText.lower():
            return result
        from app.tutoring.applied_tasks import remaining_oil_by_subtraction

        if alternative := remaining_oil_by_subtraction(request.problemText):
            return _review(request, rows, alternative)
    except (ValueError, SyntaxError, ArithmeticError, TypeError):
        return None
