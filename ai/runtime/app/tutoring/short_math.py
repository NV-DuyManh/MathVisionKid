"""Exact, whole-source proofs for short elementary exercises.

No fuzzy matching or answer guessing: unrecognized wording, extra conditions,
ambiguous choices and inconsistent units keep the independently reviewed path.
"""
import re
import ast
import unicodedata
from fractions import Fraction

from app.tutoring.choice_source import numeric_notation, split_choices
from app.tutoring.math_knowledge import average_quantities, normalized_units, unit_conversions
from app.tutoring.service import _fold


_NUMBER = r'\d{1,9}(?:[.,]\d{1,9})?'
_KM_PER_HOUR = r'km\s*/\s*(?:h|gio)'
_UNITS = r'(?:km|hm|dam|m|dm|cm|mm)(?:[²³])?|ha|kg|hg|dag|g|mg|tan|ta|yen|l|dl|cl|ml|dong|hoc sinh|%|tuan|ngay|gio|phut|giay'
_UNIT_LABELS = {'hoc sinh': 'học sinh', 'tan': 'tấn', 'ta': 'tạ', 'yen': 'yến', 'dong': 'đồng',
                'tuan': 'tuần', 'ngay': 'ngày', 'gio': 'giờ', 'phut': 'phút', 'giay': 'giây'}


def _number(text):
    text = text.strip()
    if not re.fullmatch(_NUMBER + r'(?:\s*/\s*\d{1,9})?', text):
        raise ValueError('Not one exact number')
    return Fraction(text.replace(',', '.').replace(' ', ''))


def _plan(title, why, how, *, expression='', unit='', options=(), selected='', fraction=False):
    return dict(topic=title, goal='Em tự tính hoặc chọn kết quả rồi kiểm tra lại.', finalAnswerStep=0,
                steps=[dict(title=title, explanation=why, question='Em chọn kết quả nào?' if options else 'Em tính được bao nhiêu?',
                            expression=expression, unit=_UNIT_LABELS.get(unit, unit), choices=list(options), correctChoice=selected,
                            solutionSentence='' if options else 'Kết quả là:', fractionNotation=fraction,
                            initialGuidance=[why, how], guidance=[why, how], hints=[why, how])])


def _result(title, why, how, expression, options, unit='', fraction=False, *, reading_first=False):
    from app.tutoring.lesson import calculate_exact
    value = calculate_exact(expression)
    if options:
        values = []
        for option in options:
            option = normalized_units(option)
            if unit and not re.fullmatch(_NUMBER + r'(?:\s*/\s*\d{1,9})?', option):
                suffix = re.fullmatch(r'(.+?)\s*(' + _UNITS + ')', option)
                if not suffix or suffix[2] != unit:
                    return None
                option = suffix[1]
            values.append(_number(option))
        if len(set(options)) != len(options) or values.count(value) != 1:
            return None
        plan = _plan(title, why, how, options=options, selected=options[values.index(value)], unit=unit, fraction=fraction)
    else:
        plan = _plan(title, why, how, expression=expression, unit=unit, fraction=fraction)
    if reading_first:
        plan['readingFirst'] = True
    return plan


def _measurement_expression(source, target):
    """One complete simple/compound measurement in a known compatible unit."""
    term = r'(' + _NUMBER + r')\s*(' + _UNITS + r')'
    source = normalized_units(source).strip()
    match = re.fullmatch(term + r'(?:\s*' + term + r')?', source)
    if not match:
        return None
    items = [match.groups()[:2]] + ([match.groups()[2:]] if match[3] is not None else [])
    if len({unit for _, unit in items}) != len(items):
        return None
    terms = []
    for amount, unit in items:
        expression = amount.replace(',', '.')
        if unit != target:
            relation = next((row for row in unit_conversions(f'{amount} {unit} sang {target}')
                if {normalized_units(row['fromUnit']), normalized_units(row['toUnit'])} == {unit, target}), None)
            if relation is None:
                return None
            expression += ('*' if unit == normalized_units(relation['fromUnit']) else '/') + relation['factor']
        terms.append(expression)
    return '+'.join(terms)


def _standalone_conversion(text):
    """Recognize one explicit conversion without ignoring extra conditions."""
    match = re.fullmatch(r'doi\s+(.+?)\s+(?:ra|sang|thanh)\s+(' + _UNITS + r')[.?]?', text)
    if not match:
        return None
    source, target = match.groups()
    expression = _measurement_expression(source, target)
    if expression is None:
        return None
    unit = _UNIT_LABELS.get(target, target)
    why = f'Đề yêu cầu viết số đo đã cho theo đơn vị {unit}.'
    if '+' in expression:
        how = f'Đổi từng phần về {unit}, rồi cộng các phần đã cùng đơn vị.'
    elif '*' in expression or '/' in expression:
        how = 'Đổi từ đơn vị lớn sang đơn vị bé thì nhân với hệ số đổi. Chiều ngược lại thì chia.'
    else:
        how = 'Số đo đã có đúng đơn vị cần tìm, em giữ nguyên giá trị.'
    return _result(f'Đổi sang {unit}', why, how, expression, (), target)


def unit_worksheet(text):
    """Require a complete set of labeled, independent measurement blanks."""
    instruction = re.fullmatch(
        r'(?:(?:cau|bai)\s+\d+\s*[.):]?\s*)?dien so thich hop vao cho (?:trong|cham)[.:]?\s+(.+)',
        ' '.join(normalized_units(numeric_notation(text)).split()))
    if not instruction:
        return None
    parts = re.split(r'(?<!\S)([a-h])[.)]\s*', instruction[1])
    labels = parts[1::2]
    if parts[0] or len(labels) < 2 or sorted(labels) != list('abcdefgh'[:len(labels)]):
        return None

    steps = []
    for label, row in sorted(zip(labels, parts[2::2])):
        blank = re.fullmatch(r'(.+?)\s*=\s*(?:[.…]{2,}|…|\?)\s*(' + _UNITS + r')\s*[.]?', row.strip())
        if not blank:
            return None
        measurement, target = blank.groups()
        expression = _measurement_expression(measurement, target)
        if expression is None:
            return None
        unit = _UNIT_LABELS.get(target, target)
        why = f'Đơn vị cần điền ở ý {label} là {unit}. Đổi đơn vị thì lượng ban đầu vẫn giữ nguyên.'
        instructions = []
        for term in expression.split('+'):
            operation = re.fullmatch(r'([0-9.]+)([*/])(\d+)', term)
            if operation:
                amount, sign, factor = operation.groups()
                action = 'nhân với' if sign == '*' else 'chia cho'
                instructions.append(f'Lấy {amount.replace(".", ",")} {action} {factor}.')
        if not instructions:
            instructions.append('Số đo đã cùng đơn vị với chỗ trống, em giữ nguyên số đã cho.')
        elif '+' in expression:
            instructions.append(f'Cộng các phần sau khi đưa về cùng đơn vị {unit}.')
        step = _plan(f'Ý {label} · Đổi sang {unit}', why, ' '.join(instructions),
                     expression=expression, unit=target)['steps'][0]
        step['intro'] = f'Tìm phần số đo cần đổi để điền vào chỗ trống theo đơn vị {unit}.'
        step['question'] = f'Viết số đo ở ý {label} theo đơn vị {unit} dưới dạng số thập phân.'
        step['solutionSentence'] = f'Số đo ở ý {label} theo đơn vị {unit} là:'
        step['hints'] = [
            f'Đọc đơn vị {unit} ở vế phải để biết cần viết số đo theo đơn vị nào.',
            'Đổi phần dùng đơn vị khác để các phần có cùng đơn vị. Khi đó em mới cộng chúng lại.' if '+' in expression else
            'Khi đổi từ đơn vị bé sang đơn vị lớn, chia cho hệ số đổi. Chiều ngược lại thì nhân với hệ số đổi.',
        ]
        steps.append(step)
    return dict(topic='Đổi đơn vị đo', goal='Đổi từng số đo về đơn vị ở bên phải rồi kiểm tra kết quả.',
                steps=steps, finalAnswerStep=None)


def rounded_value(value, place):
    scale = 10**{'hang phan muoi': 1, 'hang phan tram': 2, 'so tu nhien gan nhat': 0}[place]
    shifted = value * scale + Fraction(1, 2)
    return Fraction(shifted.numerator // shifted.denominator, scale)


def _truth_statement(text):
    """Only an explicit true/false task authorizes checking a printed assertion."""
    match = re.fullmatch(r'dung ghi d,? sai ghi s\s*:\s*(.+)', text)
    if not match:
        return None
    statement = normalized_units(match[1]).strip()
    value = None
    worked = ''
    rounding = re.fullmatch(r'(' + _NUMBER + r') lam tron den '
        r'(hang phan muoi|hang phan tram|so tu nhien gan nhat) la (' + _NUMBER + r')[.]?', statement)
    if rounding:
        value = rounded_value(_number(rounding[1]), rounding[2]) == _number(rounding[3])
        why = 'Xác định hàng cần làm tròn và chữ số ngay bên phải, rồi đối chiếu với số mà câu đã nêu.'
        how = 'Chữ số bên phải từ năm trở lên thì tăng hàng cần làm tròn. Nếu nhỏ hơn năm thì giữ nguyên; không tăng theo cảm tính.'
    elif statement.count('=') == 1:
        left, right = statement.rstrip('.').split('=')
        target = re.fullmatch(r'\s*' + _NUMBER + r'\s*(' + _UNITS + r')\s*', right)
        if not target:
            return None
        a, b = _measurement_expression(left, target[1]), _measurement_expression(right, target[1])
        if a is None or b is None:
            return None
        from app.tutoring.lesson import calculate_exact
        from app.tutoring.number_tasks import _decimal
        converted, given = calculate_exact(a), calculate_exact(b)
        value = converted == given
        why = 'Cần đổi hai vế về cùng đơn vị trước khi xét xem chúng có biểu diễn cùng một lượng hay không.'
        how = 'Đổi từng phần của vế trái về đơn vị vế phải, cộng lại rồi so sánh hai giá trị.'
        unit = _UNIT_LABELS.get(target[1], target[1])
        try:
            worked = f'Vế trái đổi được {_decimal(converted)} {unit}, vế phải là {_decimal(given)} {unit}. Hai vế ' + (
                'bằng nhau nên nhận định đúng.' if value else 'khác nhau nên nhận định sai.')
        except ValueError:
            pass  # Keep the exact check even when the decimal is too long for worked help.
    if value is None:
        return None
    plan = _plan('Kiểm tra nhận định', why, how, options=['Đúng', 'Sai'], selected='Đúng' if value else 'Sai')
    if worked:
        plan['steps'][0]['guidance'].insert(1, worked)
    return plan


_DAILY_GOODS = {
    'gao': 'gạo', 'duong': 'đường', 'thoc': 'thóc', 'ngo': 'ngô', 'bot': 'bột',
    'dau': 'đậu', 'dau xanh': 'đậu xanh', 'dau do': 'đậu đỏ',
}
_DAILY_GOODS_PATTERN = '|'.join(_DAILY_GOODS)


def _daily_sales_plan(text, options):
    # Prove the entire statement, including the constant-rate condition. Extra
    # discounts, different rates, missing conditions or units require review.
    match = re.fullmatch(
        r'mot cua hang trong (\d{1,3}) ngay ban duoc (' + _NUMBER + r') (kg|g) (' + _DAILY_GOODS_PATTERN + r')\. '
        r'hoi trong (\d{1,3}) ngay cua hang ban duoc bao nhieu (kg|g) \4\? '
        r'\(?biet so \4 moi ngay ban duoc la nhu nhau[.)]*', normalized_units(text))
    if not match:
        return None
    days, amount, unit, goods, target_days, target_unit = match.groups()
    if int(days) <= 0 or int(target_days) <= 0 or _number(amount) <= 0 or unit != target_unit:
        return None
    quantity = amount.replace(',', '.')
    checked = _result('Rút về đơn vị', '', '', f'{quantity}/{days}*{target_days}', options, unit)
    if checked is None:
        return None
    label = _DAILY_GOODS[goods]
    steps = []
    for title, why, how, expression, sentence in [
        (f'Tìm lượng {label} bán mỗi ngày',
         f'Cửa hàng bán đều mỗi ngày. Chia {amount} {unit} cho {days} ngày để tìm lượng bán trong một ngày.',
         'Lấy lượng đã bán chia cho số ngày đã bán, rồi kiểm tra lại bằng phép nhân.',
         f'{quantity}/{days}', f'Lượng {label} bán mỗi ngày là:'),
        (f'Tìm lượng {label} trong {target_days} ngày',
         f'Mỗi ngày bán cùng một lượng. Dùng lượng mỗi ngày vừa tính, nhân với {target_days} ngày mà đề hỏi.',
         'Lấy kết quả bước trước nhân với số ngày cần hỏi. Giữ đúng đơn vị của đề.',
         f'{{s0}}*{target_days}', f'Lượng {label} bán trong số ngày cần hỏi là:'),
    ]:
        steps.append(dict(title=title, explanation=why, question=title + ' được bao nhiêu?',
                          expression=expression, unit=unit, solutionSentence=sentence,
                          initialGuidance=[why, how], guidance=[why, how], hints=[why, how]))
    if options:
        steps.append(dict(title='Chọn đáp án', question='Em chọn phương án nào trong đề?',
                          explanation='Đối chiếu lượng vừa tính với từng phương án, giữ đúng đơn vị.',
                          choices=list(options), correctChoice=checked['steps'][0]['correctChoice'], unit=unit,
                          guidance=['So sánh kết quả vừa tính với từng đáp án trong đề.']))
    return dict(topic='Rút về đơn vị', goal=f'Tìm lượng {label} bán được theo số ngày.', finalAnswerStep=1, steps=steps)


def _one_step_count(source):
    match = re.fullmatch(
        r'(?P<child>[^\W\d_]+(?: [^\W\d_]+){0,2}) có (?P<start>\d{1,6}) (?P<item>[^.\d?!]{2,20})\. '
        r'(?:(?:Mẹ cho thêm|Bé nhặt thêm|(?P=child) nhặt thêm) (?P<added>\d{1,6})|'
        r'(?P=child) cho bạn (?P<removed>\d{1,6})) (?P=item)\. '
        r'Hỏi (?P=child) (?P<question>có tất cả|còn lại) bao nhiêu (?P=item)\?', source.strip(), re.I)
    if not match or bool(match['added']) != (match['question'].lower() == 'có tất cả'):
        return None
    if match['added']:
        return _result('Tìm số lượng có tất cả', 'Đề cho số lượng ban đầu và số lượng được thêm vào.',
            'Lấy số lượng có lúc đầu cộng với số lượng được thêm để biết có tất cả bao nhiêu.',
            f"{match['start']}+{match['added']}", (), match['item'].strip(), reading_first=True)
    if int(match['removed']) <= int(match['start']):
        return _result('Tìm số lượng còn lại', 'Sau khi cho bạn, số lượng còn lại sẽ giảm đi.',
            'Lấy số lượng có lúc đầu trừ số lượng đã cho. Giữ nguyên đơn vị của đề.',
            f"{match['start']}-{match['removed']}", (), match['item'].strip(), reading_first=True)
    return None


def _sum_animal_counts(text):
    match = re.fullmatch(
        r'co (\d{1,6}) con ([a-z]{2,16}) va (\d{1,6}) con ([a-z]{2,16})\. '
        r'hoi ca \2 va \4 co (?:tat ca )?bao nhieu con\s*\?', text)
    if not match or match[2] == match[4]:
        return None
    return _result('Tính số con có tất cả', 'Đề cho số con của hai nhóm riêng.',
                   'Cộng số con của hai nhóm rồi ghi kết quả theo đơn vị con.',
                   f'{match[1]}+{match[3]}', (), 'con', reading_first=True)


def _class_fraction(text):
    match = re.fullmatch(
        r'(?:mot )?lop(?: hoc)? co ([1-9]\d{0,4}) hoc sinh, trong do co '
        r'(\d{1,4}/[1-9]\d{0,3}) so hoc sinh duoc xep loai (gioi|kha|trung binh)\. '
        r'(?:tinh so hoc sinh xep loai \3(?: cua lop(?: hoc)? do)?[.?]|'
        r'hoi lop co bao nhieu hoc sinh xep loai \3\?)', text)
    if not match:
        return None
    total, share = match.groups()[:2]
    fraction = Fraction(share)
    if not 0 <= fraction <= 1 or (int(total) * fraction).denominator != 1:
        return None
    return _result('Tính số học sinh trong nhóm', 'Phân số trong đề chỉ một phần số học sinh của cả lớp.',
                   'Nhân số học sinh cả lớp với phân số của nhóm cần tìm.',
                   f'{total}*({share})', (), 'học sinh', reading_first=True)


def _warehouse_ratio(text):
    match = re.fullmatch(
        r'hai kho gao, kho thu nhat nhieu hon kho thu hai ([1-9]\d{0,6}) tan\. '
        r'biet (\d{1,3}/[1-9]\d{0,2}) so gao kho thu nhat bang (\d{1,3}/[1-9]\d{0,2}) so gao kho thu hai\. '
        r'a\) tinh so gao moi kho[.?] b\) tinh tong so gao cua hai kho[.?]', text)
    if not match:
        return None
    difference, first, second = match.groups()
    if not 0 < Fraction(first) < Fraction(second) <= 1:
        return None
    rows = [
        ('Tìm tỉ số hai kho', 'Hai phân số của hai kho cho cùng một lượng gạo.',
         'Lấy phân số của kho thứ hai chia cho phân số của kho thứ nhất để tìm tỉ số.',
         f'({second})/({first})', ''),
        ('Tìm số gạo ứng với một phần', 'Hiệu hai kho ứng với hiệu số phần bằng nhau.',
         'Chia số tấn chênh lệch cho hiệu giữa tử số và mẫu số của tỉ số đã rút gọn.',
         f'{difference}/({{s0_numerator}}-{{s0_denominator}})', 'tấn'),
        ('Tìm lượng gạo kho thứ nhất', 'Tử số là số phần của kho thứ nhất.',
         'Lấy lượng gạo của một phần nhân với số phần của kho thứ nhất.',
         '{s1}*{s0_numerator}', 'tấn'),
        ('Tìm lượng gạo kho thứ hai', 'Mẫu số là số phần của kho thứ hai.',
         'Lấy lượng gạo của một phần nhân với số phần của kho thứ hai.',
         '{s1}*{s0_denominator}', 'tấn'),
        ('Tìm tổng lượng gạo', 'Câu cuối hỏi lượng gạo của cả hai kho.',
         'Cộng số tấn gạo hai kho vừa tính.',
         '{s2}+{s3}', 'tấn'),
    ]
    plan = _word_problem_plan('Tìm hai số khi biết hiệu và tỉ số', 'Tìm lượng gạo của từng kho và tổng hai kho.', rows)
    plan.pop('finalAnswerStep')
    plan['finalAnswerSteps'] = (2, 3, 4)
    return plan


def _speed_from_duration(text):
    match = re.fullmatch(
        rf'(?P<subject>[a-z]{{2,20}}(?: [a-z]{{2,20}}){{0,2}})'
        rf'(?: khi can co the)? (?:chay|di) duoc ({_NUMBER})\s*(km|m) trong ({_NUMBER}) (gio|phut|giay)\. '
        r'tinh van toc(?: (?:chay|di))? cua (?:con |chiec )?(?P=subject)[.?]',
        re.sub(r'^(?:mot )?(?:con |chiec )?', '', normalized_units(text)))
    if not match:
        return None
    _, distance, length_unit, duration, time_unit = match.groups()
    if _number(duration) <= 0:
        return None
    return _result('Tính vận tốc', 'Đề cho quãng đường và thời gian di chuyển.',
                   'Chia quãng đường cho thời gian, giữ nguyên các đơn vị của đề.',
                   f'{distance.replace(",", ".")}/{duration.replace(",", ".")}', (),
                   f'{length_unit}/{_UNIT_LABELS[time_unit]}', reading_first=True)


def tank_after_removals_plan(text):
    text = _fold(re.sub(r'\s+', ' ', text)).strip()
    match = re.fullmatch(
        rf'(?:mot )?be (?:dang )?chua (?:mot )?luong nuoc\. '
        r'buoi sang lay ra (\d{1,3}/[1-9]\d{0,2}) luong nuoc ban dau\. '
        r'buoi chieu lay ra (\d{1,3}/[1-9]\d{0,2}) luong nuoc con lai sau buoi sang\. '
        rf'trong be con ({_NUMBER}) l\. hoi luc dau be co bao nhieu l nuoc\?', normalized_units(text))
    if not match:
        return None
    first, second, litres = match.groups()
    litres = litres.replace(',', '.')
    if not all(0 < Fraction(value) < 1 for value in (first, second)) or Fraction(litres) <= 0:
        return None
    return _word_problem_plan('Rút nước theo phân số', 'Tìm lượng nước ban đầu từ phần còn lại.', [
        ('Tìm phần còn sau buổi sáng', 'Buổi sáng lấy một phần của lượng ban đầu.',
         'Coi lượng nước ban đầu là một đơn vị rồi trừ phần đã lấy.', f'1-({first})', 'phần'),
        ('Tìm phần còn sau buổi chiều', 'Tỉ lệ buổi chiều tính trên lượng còn sau buổi sáng.',
         'Tìm phần giữ lại so với lượng có trước buổi chiều.', f'1-({second})', 'phần'),
        ('Tìm phần nước cuối ngày', 'Phần còn buổi chiều chỉ tính trên phần còn từ buổi sáng.',
         'Nhân hai phân số để đổi về cùng lượng nước ban đầu.', '{s0}*{s1}', 'phần'),
        ('Tìm lượng nước ban đầu', 'Số lít còn cuối ngày ứng với phân số vừa tìm.',
         'Chia số lít còn lại cho phân số của lượng ban đầu.', f'{litres}/{{s2}}', 'lít'),
    ])


def rice_sales_plan(text):
    text = normalized_units(_fold(re.sub(r'\s+', ' ', text)).strip())
    text = re.sub(r'(?<=\d)(?=kg\b|ngay\b)', ' ', text)
    text = re.sub(r' +([.,?])', r'\1', text)
    consumption = re.fullmatch(
        rf'(?:mot )?gia dinh an het ({_NUMBER}) kg gao trong ([1-9]\d{{0,3}}) ngay\. '
        r'moi ngay gia dinh an so gao (?:nhu nhau|bang nhau)\. '
        r'(?:vay )?hoi trong ([1-9]\d{0,3}) ngay gia dinh an het bao nhieu kg gao\s*[.?]?',
        text,
    )
    match = re.fullmatch(
        rf'mot cua hang(?: ban gao| gao)? trong ([1-9]\d{{0,3}}) ngay ban duoc ({_NUMBER}) kg gao[.,]? '
        r'(?:vay )?hoi trong ([1-9]\d{0,3}) ngay,? (?:thi )?cua hang (?:do )?(?:(?:da|se) )?ban duoc bao (?:nhieu )?kg gao\?? '
        r'biet so kg gao (?:ban (?:duoc )?moi ngay|moi ngay ban(?: duoc)?) (?:la )?(?:nhu nhau|bang nhau)\.?',
        text,
    )
    if consumption:
        mass, days, target = (value.replace(',', '.') for value in consumption.groups())
    elif match:
        days, mass, target = (value.replace(',', '.') for value in match.groups())
    else:
        return None
    if Fraction(mass) <= 0:
        return None
    action = 'ăn' if consumption else 'bán'
    topic = 'Lượng gạo theo số ngày' if consumption else 'Lượng gạo bán được'
    plan = _word_problem_plan(topic, f'Tính lượng gạo {action} trong {target} ngày.', [
        (f'Tìm lượng gạo {action} mỗi ngày', f'Mỗi ngày {action} cùng một lượng gạo.',
         f'Hãy hình dung {mass.replace(".", ",")} kg gạo được chia thành {days} phần bằng nhau, mỗi ngày một phần. '
         f'Em dùng phép chia để tìm một phần. Sau đó thử nhân lượng vừa tìm với {days} để kiểm tra có quay về tổng ban đầu không.',
         f'{mass}/{days}', 'kg'),
        (f'Tìm lượng gạo {action} trong {target} ngày', f'Đề bài hỏi lượng gạo {action} trong {target} ngày.',
         f'Dùng lượng gạo một ngày em vừa tìm. Ta có {target} ngày, nghĩa là có {target} phần bằng nhau. '
         f'Thay vì cộng lặp, em lấy lượng một phần nhân với {target}, rồi ghi đơn vị ki-lô-gam gạo.',
         f'{{s0}}*{target}', 'kg'),
    ])
    subject = 'gia đình ăn' if consumption else 'cửa hàng bán được'
    intros = (
        f'Đề cho lượng gạo {action} và số ngày tương ứng. Vì lượng gạo mỗi ngày bằng nhau, em hãy tìm lượng gạo {action} mỗi ngày trước.',
        f'Kết quả bước trước là lượng gạo {action} mỗi ngày. Em dùng lượng này để tìm tổng cho số ngày đề hỏi.',
    )
    for step, period, intro in zip(plan['steps'], ('mỗi ngày', f'trong {target} ngày'), intros):
        step['question'] = f'{period.capitalize()}, {subject} bao nhiêu ki-lô-gam gạo?'
        step['solutionSentence'] = f'Số ki-lô-gam gạo {subject} {period} là:'
        step['intro'] = intro
    return plan


def _staggered_meeting(text):
    text = re.sub(r'\b(\d{1,2})\s*(?:gio|h)(?:\s*(\d{1,2})(?:\s*phut)?)?'
                  r'(?=\s*(?:(?:ve|den) [ab]\s+)?[,;]?\s*(?:voi )?van toc)',
                  lambda match: f'{match[1]}:{int(match[2] or 0):02d}', normalized_units(text))
    clock = r'([01]?\d|2[0-3])\s*:\s*([0-5]\d)'
    speed = rf'\s*[,;]?\s+(?:voi )?van toc ({_NUMBER})\s*km\s*/\s*(?:h|gio)'
    match = re.fullmatch(
        rf'(?:quang duong |doan duong )?a\s*[-––]?\s*b dai ({_NUMBER})\s*km[.,] '
        rf'xe a (?:di|xuat phat) (?:tu a (?:(?:ve|den) b )?)?luc {clock}\s*[,;]?\s+(?:voi )?van toc ({_NUMBER})\s*km\s*/\s*(?:h|gio)[.,] '
        rf'xe b (?:di|xuat phat) tu b (?:ve|den) a luc {clock}\s*[,;]?\s+(?:voi )?van toc ({_NUMBER})\s*km\s*/\s*(?:h|gio)\. '
        r'(?:hoi|tinh) (?:hai xe )?(?:gap nhau )?luc (?:may|bao nhieu) gio'
        r'(?:,? va|\? (?:cho|diem|vi tri) gap(?: nhau)?) cach a (?:bao xa|bao nhieu km)\s*[.?]?',
        text)
    if not match:
        match = re.fullmatch(
            rf'hai dia diem a va b cach nhau ({_NUMBER})\s*km[.,] '
            rf'xe thu nhat (?:di|xuat phat|khoi hanh) tu a luc {clock} (?:ve|den) b{speed}[.,] '
            rf'xe thu hai (?:di|xuat phat|khoi hanh) tu b luc {clock} (?:ve|den) a{speed}\. '
            r'hoi hai xe gap nhau luc (?:may|bao nhieu) gio(?:,? va) cach a (?:bao xa|bao nhieu km)\s*[.?]?',
            text)
    if not match:
        return None
    length, early_hour, early_minute, first, late_hour, late_minute, second = (
        value.replace(',', '.') for value in match.groups())
    distance, speed_a, speed_b = map(Fraction, (length, first, second))
    early = 60 * int(early_hour) + int(early_minute)
    late = 60 * int(late_hour) + int(late_minute)
    if not 0 <= early < late or min(distance, speed_a, speed_b) <= 0:
        return None
    gap = distance - speed_a * (late - early) / 60
    meeting = late + 60 * gap / (speed_a + speed_b)
    if gap <= 0 or not late < meeting < 1440 or meeting.denominator != 1:
        return None
    # Use exact same-day minutes to keep the clock separate from elapsed time.
    early_hour, early_minute, late_hour, late_minute = (
        str(int(value)) for value in (early_hour, early_minute, late_hour, late_minute))
    early_clock = f'{early_hour}*60' + (f'+{early_minute}' if early_minute != '0' else '')
    late_clock = f'{late_hour}*60' + (f'+{late_minute}' if late_minute != '0' else '')
    plan = _word_problem_plan('Hai xe đi ngược chiều', 'Tìm giờ gặp nhau và vị trí gặp tính từ A.', [
        ('Tìm thời gian xe A đi trước', 'Xe A khởi hành trước xe B.', 'Đổi hai mốc giờ sang phút rồi lấy hiệu.',
         f'({late_clock})-({early_clock})', 'phút'),
        ('Tìm quãng đường xe A đi trước', 'Vận tốc xe A tính theo ki-lô-mét mỗi giờ.',
         'Đổi thời gian đi trước sang giờ, rồi nhân với vận tốc xe A.', f'{first}*{{s0}}/60', 'km'),
        ('Tìm khoảng cách khi xe B xuất phát', 'Xe A đã đi được một phần đường trước khi xe B xuất phát.',
         'Trừ quãng đường xe A đi trước khỏi độ dài đoạn đường.', f'{length}-{{s1}}', 'km'),
        ('Tìm thời gian hai xe cùng đi', 'Hai xe tiến lại gần nhau với tổng hai vận tốc.',
         'Chia khoảng cách còn lại cho tổng hai vận tốc, rồi đổi ra phút.', f'{{s2}}/({first}+{second})*60', 'phút'),
        ('Tìm giờ gặp nhau', 'Mốc gặp tính từ khi xe B xuất phát.',
         'Đổi giờ xe B xuất phát ra phút tính từ nửa đêm rồi cộng thời gian cùng đi.',
         f'{late_clock}+{{s3}}', 'phút'),
        ('Tìm khoảng cách từ A đến chỗ gặp', 'Xe A đi cả thời gian đi trước và thời gian cùng đi.',
         'Cộng hai khoảng thời gian, đổi về giờ rồi nhân với vận tốc xe A.', f'{first}*({{s0}}+{{s3}})/60', 'km'),
    ])
    plan.pop('finalAnswerStep')
    plan['finalAnswerSteps'] = (4, 5)
    plan['steps'][4]['clockTime'] = True
    plan['steps'][4]['question'] = 'Hai xe gặp nhau lúc mấy giờ? Em nhập số phút tính từ nửa đêm.'
    return plan


def _simultaneous_meeting(text):
    match = re.fullmatch(
        rf'(?:hai thanh pho cach nhau|(?:quang duong|doan duong) a\s*[-–]?\s*b dai) ({_NUMBER})\s*km[.,] '
        r'(?:mot )?xe may (?:roi a(?: va di)? (?:ve|den) b|(?:di|xuat phat) tu (?:thanh pho )?a (?:ve|den) (?:thanh pho )?b)'
        rf' voi van toc (?:la )?({_NUMBER})\s*{_KM_PER_HOUR}\. '
        r'(?:cung luc(?: do)?,? (?:mot )?o to (?:roi b (?:ve|den) a|di tu b (?:ve|den) a)|'
        r'(?:mot )?o to khoi hanh cung luc voi xe may di tu (?:thanh pho )?b (?:ve|den) (?:thanh pho )?a)'
        rf' voi van toc (?:la )?({_NUMBER})\s*{_KM_PER_HOUR}\. '
        r'(?:hoi )?(?:(?:hai xe|xe may va o to|o to va xe may) gap nhau sau (?:may|bao nhieu) gio|'
        r'sau (?:may|bao nhieu) gio (?:hai xe|xe may va o to|o to va xe may) gap nhau)\s*[.?]?',
        normalized_units(text),
    )
    if match is None:
        match = re.fullmatch(
            rf'(?:quang duong|doan duong) a\s*[-–]?\s*b dai ({_NUMBER})\s*km\. '
            r'hai o to khoi hanh cung (?:mot )?luc,? mot xe di tu a (?:ve|den) b'
            rf' voi van toc (?:la )?({_NUMBER})\s*{_KM_PER_HOUR}[,;.] '
            r'(?:mot|xe con lai la mot) xe di tu b (?:ve|den) a'
            rf' voi van toc (?:la )?({_NUMBER})\s*{_KM_PER_HOUR}\. '
            r'hoi (?:ke tu luc bat dau di,? )?sau (?:may|bao nhieu) gio hai (?:o to|xe) gap nhau\s*[.?]?',
            normalized_units(text),
        )
    if not match or min(map(_number, match.groups())) <= 0:
        return None
    distance, first, second = (value.replace(',', '.') for value in match.groups())
    return _word_problem_plan('Hai xe xuất phát cùng lúc', 'Tìm thời gian đi đến khi hai xe gặp nhau.', [
        ('Tìm tổng vận tốc hai xe', 'Hai xe đi ngược chiều nên cùng làm khoảng cách ban đầu giảm đi.',
         'Cộng hai vận tốc cùng đơn vị ki-lô-mét mỗi giờ.', f'{first}+{second}', 'km/giờ'),
        ('Tìm thời gian đến khi gặp nhau', 'Hai xe xuất phát cùng lúc và đi hết khoảng cách ban đầu khi gặp nhau.',
         'Chia khoảng cách ban đầu cho tổng vận tốc.', f'{distance}/{{s0}}', 'giờ'),
    ])


def _catch_up_time(text):
    duration = rf'(?:{_NUMBER}|mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi)'
    match = re.fullmatch(
        r'(?:mot )?(?:nguoi di )?xe dap (?:di |chay )?tu a (?:den|ve) b'
        rf' voi van toc (?:la )?(?P<bicycle>{_NUMBER})\s*{_KM_PER_HOUR}\. '
        rf'(?:(?P<before>{duration}) gio sau|sau (?P<after>{duration}) gio),? '
        r'(?:mot )?xe may cung (?:di|xuat phat|khoi hanh) tu a(?: (?:den|ve) b)?'
        rf' voi van toc (?:la )?(?P<motorbike>{_NUMBER})\s*{_KM_PER_HOUR}\. '
        r'(?:hoi )?(?:tinh tu|ke tu|tu) luc xe may (?:bat dau di|khoi hanh|xuat phat),? '
        r'(?:sau )?bao lau (?:thi )?xe may duoi kip xe dap\s*[.?]?',
        normalized_units(text),
    )
    if not match:
        return None
    duration_text = match['before'] or match['after']
    hours = str(_spoken_integer(duration_text)) if duration_text.isalpha() else duration_text.replace(',', '.')
    bicycle, motorbike = (match[key].replace(',', '.') for key in ('bicycle', 'motorbike'))
    if _number(hours) <= 0 or not 0 < _number(bicycle) < _number(motorbike):
        return None
    return _word_problem_plan('Hai xe đi cùng chiều', 'Tìm thời gian xe máy đi đến khi đuổi kịp xe đạp.', [
        ('Tìm quãng đường xe đạp đi trước', 'Khi xe máy khởi hành, xe đạp đã đi được một đoạn đường.',
         'Nhân vận tốc xe đạp với thời gian đi trước.', f'{bicycle}*{hours}', 'km'),
        ('Tìm hiệu vận tốc hai xe', 'Hai xe đi cùng chiều nên khoảng cách giảm theo hiệu hai vận tốc.',
         'Lấy vận tốc xe máy trừ vận tốc xe đạp.', f'{motorbike}-{bicycle}', 'km/giờ'),
        ('Tìm thời gian đuổi kịp', 'Xe máy cần rút ngắn hết khoảng cách ban đầu kể từ lúc khởi hành.',
         'Chia khoảng cách ban đầu cho hiệu vận tốc.', '{s0}/{s1}', 'giờ'),
    ])


def _remaining_amount(text):
    grouped = re.fullmatch(r'(?:mot )?thung co (\d{1,6}) tui bi, moi tui (\d{1,6}) vien\. '
                           r'[a-z ]+ lay ra (\d{1,6}) vien\. hoi trong thung con bao nhieu vien bi\?', text)
    if grouped:
        bags, per_bag, removed = grouped.groups()
        if int(removed) > int(bags) * int(per_bag):
            return None
        unit = 'viên bi'
        steps = [
            _plan('Tìm tổng số viên bi', 'Mỗi túi có cùng một số viên bi.',
                  'Nhân số túi với số viên bi trong mỗi túi.', expression=f'{bags}*{per_bag}', unit=unit)['steps'][0],
            _plan('Tìm số viên bi còn lại', 'Số viên còn lại giảm đi đúng bằng số viên được lấy ra.',
                  'Lấy tổng số viên ở bước trước trừ số viên đã lấy.', expression=f'{{s0}}-{removed}', unit=unit)['steps'][0],
        ]
    else:
        poured = re.fullmatch(r'(?:mot )?binh co (' + _NUMBER + r') l nuoc\. '
                             r'rot ra (\d{1,6}) coc, moi coc (' + _NUMBER + r') ml\. '
                             r'hoi binh con bao nhieu ml nuoc\?', normalized_units(text))
        if not poured:
            return None
        volume, cups, per_cup = (value.replace(',', '.') for value in poured.groups())
        if _number(volume) * 1000 < int(cups) * _number(per_cup):
            return None
        unit = 'ml'
        steps = [
            _plan('Tính lượng nước ban đầu theo mi-li-lít', 'Cần dùng cùng đơn vị trước khi lấy lượng ban đầu trừ đi lượng đã rót.',
                  'Một lít bằng một nghìn mi-li-lít. Nhân số lít với một nghìn.', expression=f'{volume}*1000', unit=unit)['steps'][0],
            _plan('Tính lượng nước đã rót', 'Các cốc chứa cùng một lượng nước.',
                  'Nhân số cốc với số mi-li-lít trong mỗi cốc.', expression=f'{cups}*{per_cup}', unit=unit)['steps'][0],
            _plan('Tính lượng nước còn trong bình', 'Cả hai lượng đã cùng tính theo mi-li-lít.',
                  'Lấy lượng ban đầu ở bước đầu trừ lượng đã rót ở bước tiếp theo.', expression='{s0}-{s1}', unit=unit)['steps'][0],
        ]
    for step in steps:
        step['solutionSentence'] = step['title'].removeprefix('Tìm ').removeprefix('Tính ') + ' là:'
    return dict(topic='Tìm lượng còn lại', goal='Tính cả lượng ban đầu và lượng đã bớt.',
                finalAnswerStep=len(steps) - 1, steps=steps, readingFirst=True)


def _context_steps(text):
    ballot = re.fullmatch(
        r'mot lop bau lop truong\. (\d{1,3}/[1-9]\d{0,2}) so hoc sinh bau cho ([a-z]{1,20})\. '
        r'([1-9]\d{0,4}) hoc sinh con lai bau cho ([a-z]{1,20})\. hoi lop co bao nhieu hoc sinh\?', text)
    if ballot:
        share, first, count, last = ballot.groups()
        remaining = 1 - Fraction(share)
        if first == last or remaining <= 0 or Fraction(count) / remaining % 1:
            return None
        steps = [
            ('Tìm phân số chỉ nhóm còn lại', 'Cả lớp là một đơn vị.', 'Lấy một đơn vị trừ phần đã nêu trước.', f'1-{share}', 'phần'),
            ('Tìm số học sinh của cả lớp', 'Biết cả số học sinh và phân số của nhóm còn lại.',
             'Chia số học sinh còn lại cho phân số tìm được ở bước trước.', f'{count}/{{s0}}', 'học sinh'),
        ]
    else:
        seats = re.fullmatch(
            r'mot hoi truong co (\d{1,6}) ghe\. luc (\d{1,2}) gio co (\d{1,6}) ghe da co nguoi ngoi\. '
            r'luc (\d{1,2}) gio con (\d{1,6}) ghe trong\. hoi tu \2 gio den \4 gio co them bao nhieu ghe duoc lap day\?', text)
        cash = re.fullmatch(
            rf'([a-z]{{1,20}}) mua (?:bon|4) mon voi (?:ba|3) gia da biet la ({_NUMBER}) bang, ({_NUMBER}) bang va ({_NUMBER}) bang\. '
            rf'mon con lai la ([a-z]{{1,20}}(?: [a-z]{{1,20}}){{0,2}})\. \1 dua ({_NUMBER}) bang va nhan lai ({_NUMBER}) bang\. '
            r'hoi gia cua \5 la bao nhieu bang\?', text)
        if seats:
            total, start, occupied, end, empty = map(int, seats.groups())
            if not (0 <= start < end < 24 and 0 <= occupied <= total - empty):
                return None
            steps = [
                ('Tìm số ghế có người ngồi lúc sau', 'Ghế có người ngồi và ghế trống cộng lại bằng tổng số ghế.',
                 'Lấy tổng số ghế trừ số ghế trống ở mốc sau.', f'{total}-{empty}', 'ghế'),
                ('Tìm số ghế có thêm người ngồi', 'Cần so số ghế có người ở hai mốc giờ.',
                 'Lấy số ghế có người lúc sau trừ số ghế có người lúc đầu.', f'{{s0}}-{occupied}', 'ghế'),
            ]
        elif cash:
            a, b, c, paid, change = (cash[i].replace(',', '.') for i in (2, 3, 4, 6, 7))
            if any((_number(amount) * 100).denominator != 1 for amount in (a, b, c, paid, change)):
                return None
            if _number(paid) - _number(change) < sum(map(_number, (a, b, c))):
                return None
            steps = [
                ('Tìm số tiền thực trả', 'Tiền thừa được trả lại nên không tính vào số tiền đã mua hàng.',
                 'Lấy tiền đưa cho người bán trừ tiền thừa.', f'{paid}-{change}', 'bảng'),
                ('Tính tổng giá đã biết', 'Các giá đã cho đều dùng cùng đơn vị.',
                 'Cộng riêng các giá đã biết.', f'{a}+{b}+{c}', 'bảng'),
                ('Tìm giá món còn thiếu', 'Tổng tiền thực trả gồm cả món chưa biết giá.',
                 'Lấy tiền thực trả trừ tổng các giá đã biết.', '{s0}-{s1}', 'bảng'),
            ]
        else:
            return None
    plan_steps = []
    for title, why, how, expression, unit in steps:
        step = _plan(title, why, how, expression=expression, unit=unit, fraction=unit == 'phần')['steps'][0]
        step['solutionSentence'] = title.removeprefix('Tìm ').removeprefix('Tính ') + ' là:'
        plan_steps.append(step)
    return dict(topic=steps[-1][0], goal='Dùng dữ kiện trong đề để tìm kết quả qua từng bước.',
                steps=plan_steps, finalAnswerStep=len(plan_steps) - 1, readingFirst=True)


_DIGITS = dict(zip('khong mot hai ba bon nam sau bay tam chin'.split(), range(10)))
_DIGITS.update({str(digit): digit for digit in range(10)})


def _spoken_integer(words):
    """Bounded standard Vietnamese integer reading, not arbitrary word arithmetic."""
    words = words.split()
    if not words:
        return None
    if len(words) == 1 and words[0] in _DIGITS:
        return _DIGITS[words[0]]
    hundreds = 0
    if len(words) >= 2 and words[0] in _DIGITS and words[1] == 'tram':
        hundreds = _DIGITS[words[0]] * 100
        words = words[2:]
        if not words:
            return hundreds
        if words[0] in {'linh', 'le'}:
            return hundreds + _DIGITS[words[1]] if len(words) == 2 and words[1] in _DIGITS else None
    tens = None
    if words[0] == 'muoi':
        tens, rest = 10, words[1:]
    elif len(words) >= 2 and words[0] in _DIGITS and _DIGITS[words[0]] >= 2 and words[1] == 'muoi':
        tens, rest = _DIGITS[words[0]] * 10, words[2:]
    if tens is None:
        return None
    if not rest:
        return hundreds + tens
    units = {**_DIGITS, 'tu': 4, 'lam': 5}
    return hundreds + tens + units[rest[0]] if len(rest) == 1 and rest[0] in units and units[rest[0]] else None


_SPOKEN_OPERATORS = {
    'cong': '+', 'tru': '-', 'nhan': '*', 'chia': '/',
    '+': '+', '-': '-', '−': '-', '–': '-', '×': '*', 'x': '*', '*': '*', '÷': '/', ':': '/',
}


def _spoken_operand(value):
    value = value.strip()
    if re.fullmatch(_NUMBER, value):
        whole, dot, fraction = value.replace(',', '.').partition('.')
        return int(whole) if not dot else f'{int(whole)}.{fraction}'
    whole, separator, fractional_words = value.partition(' phay ')
    integer = _spoken_integer(whole)
    if integer is None or not separator:
        return integer
    words = fractional_words.split()
    if words and len(words) <= 9 and all(word in _DIGITS for word in words):
        fractional = ''.join(str(_DIGITS[word]) for word in words)
    elif (fractional_number := _spoken_integer(fractional_words)) is not None:
        fractional = str(fractional_number)
    else:
        return None
    return f'{integer}.{fractional}'


_SPOKEN_OPERATOR = re.compile(
    r'((?<![a-z])(?:cong(?: voi)?|tru(?: di)?|nhan(?: voi)?|chia(?: cho)?|x)(?![a-z])|[+−–×*÷:\-])'
)
_SPOKEN_RESULT = re.compile(r'(\s*=| (?:bang|la|duoc|con))(?: (?:may|bao nhieu))?$')


def spoken_expression(source):
    """Return the complete, bounded sequence of operands/operators, or no match."""
    if len(source) > 200:
        return None
    text = ' '.join(_fold(source).split())
    text = re.sub(r'^tinh\b\s*:?\s*', '', text)
    text = re.sub(r'\s*(?:[?.？]|\.{2,}|…+)$', '', text).rstrip()
    marker = _SPOKEN_RESULT.search(text)
    if marker:
        text = text[:marker.start()]
    tokens = [token.strip() for token in _SPOKEN_OPERATOR.split(text)]
    if not 3 <= len(tokens) <= 15:
        return None
    operators = [token.split()[0] for token in tokens[1::2]]
    if (all(re.fullmatch(_NUMBER, token) for token in tokens[::2])
            and all(operator in '+-−–×x*÷:' for operator in operators)
            and not (marker and marker[1].strip().isalpha())):
        # Numeric-only sources retain the original solver and preparation path.
        return None
    operands = [_spoken_operand(token) for token in tokens[::2]]
    if any(operand is None for operand in operands):
        return None
    return tuple(
        operands[index // 2] if index % 2 == 0 else _SPOKEN_OPERATORS[operators[index // 2]]
        for index in range(len(tokens))
    )


def spoken_calculation(source):
    expression = spoken_expression(source)
    return expression if expression and len(expression) == 3 else None


def is_open_calculation_row(source):
    if spoken_expression(source) is not None or is_open_binary_calculation(source):
        return True
    # A line that contains multiple numeric operations needs an explicit blank result.
    return bool(re.fullmatch(
        rf'\s*(?:Tính\s*:?\s*)?{_NUMBER}(?:\s*[+−–×x*÷:\-]\s*{_NUMBER}){{2,7}}'
        r'\s*(?:=\s*(?:[?？]|\.{2,}|…+)?|[?？])\s*', source, flags=re.I,
    ))


def is_open_binary_calculation(source):
    return spoken_calculation(source) is not None or bool(re.fullmatch(
        rf'\s*(?:Tính\s*:?\s*)?{_NUMBER}\s*(?:[+−\-×x*÷:]\s*{_NUMBER}\s*=?|'
        rf'/\s*{_NUMBER}\s*=)\s*(?:\?|\.{2,}|…+)?\s*', source, flags=re.I))


def _word_problem_plan(topic, goal, rows, *, final_steps=()):
    steps = []
    for title, why, how, expression, unit in rows:
        step = _plan(title, why, how, expression=expression, unit=unit, fraction=not unit)['steps'][0]
        step['solutionSentence'] = title.removeprefix('Tìm ').removeprefix('Đổi ') + ' là:'
        steps.append(step)
    return dict(topic=topic, goal=goal, finalAnswerStep=None if final_steps else len(steps) - 1,
                finalAnswerSteps=final_steps, steps=steps, readingFirst=True)


def _remaining_water_percentage(text):
    match = re.fullmatch(
        rf'(?:mot )?be nuoc(?: ngam)?(?: cua mot toa nha)? co(?: chua)? (?P<amount>{_NUMBER})\s*'
        r'(?P<unit>m³|dm³|cm³|l|ml) nuoc\. '
        r'(?:nguoi ta (?:dang )?hut(?: toan bo| bot)? nuoc tu be ra ngoai\. )?'
        r'(?:sau mot thoi gian(?: ke tu khi bat dau hut)?,? |sau khi hut bot nuoc,? )'
        rf'luong nuoc trong be giam (?:di )?(?P<rate>{_NUMBER})\s*%\. '
        r'(?:hoi|tinh) (?:trong )?be con lai bao nhieu (?P=unit)(?: nuoc)?\s*[.?]?',
        normalized_units(text),
    )
    if not match:
        return None
    amount, rate = (match[key].replace(',', '.') for key in ('amount', 'rate'))
    if _number(amount) <= 0 or not 0 < _number(rate) <= 100:
        return None
    unit = match['unit']
    return _word_problem_plan('Lượng nước còn lại', 'Tính lượng nước còn lại trong bể sau khi hút.', [
        ('Tìm lượng nước đã giảm', 'Tỉ lệ giảm được tính theo lượng nước lúc đầu.',
         'Nhân lượng nước lúc đầu với số phần trăm giảm, rồi chia cho một trăm.', f'{amount}*{rate}/100', unit),
        ('Tìm lượng nước còn trong bể', 'Lượng nước ban đầu gồm phần đã hút và phần còn lại.',
         'Lấy lượng nước lúc đầu trừ phần nước đã giảm.', f'{amount}-{{s0}}', unit),
    ])


def _production_percentage(text):
    match = re.fullmatch(
        r'theo ke hoach, nam vua qua mot xuong phai san xuat ([1-9]\d{0,8}) chiec [a-z ]{2,30}\. '
        r'den het nam xuong do da san xuat duoc ([1-9]\d{0,8}) chiec\. hoi\s*:\s*'
        r'a[.)] den het nam, xuong do da thuc hien duoc bao nhieu phan tram ke hoach ca nam\s*\? '
        r'b[.)] den het nam, xuong do da thuc hien vuot muc ke hoach bao nhieu phan tram\s*[.?]?', text)
    if not match:
        return None
    target, actual = match.groups()
    if int(actual) < int(target):
        return None
    return _word_problem_plan('Tỉ lệ hoàn thành kế hoạch', 'Tính tỉ lệ hoàn thành và phần trăm vượt kế hoạch.', [
        ('Tìm tỉ lệ đã hoàn thành', 'Kế hoạch là mốc để so với số sản phẩm thực tế.',
         'Chia số đã sản xuất cho số theo kế hoạch rồi nhân với một trăm.', f'{actual}/{target}*100', '%'),
        ('Tìm tỉ lệ vượt kế hoạch', 'Hoàn thành đúng kế hoạch tương ứng với một trăm phần trăm.',
         'Lấy tỉ lệ đã hoàn thành trừ một trăm phần trăm.', '{s0}-100', '%'),
    ], final_steps=(0, 1))


def _canoe_round_trip(text):
    match = re.fullmatch(
        rf'mot ca no xuoi dong tu a den b het ({_NUMBER}) gio va nguoc dong tu b ve a het ({_NUMBER}) gio\. '
        rf'tinh khoang cach ab biet van toc dong nuoc la ({_NUMBER}) km/gio\s*[.?]?', normalized_units(text))
    if not match:
        return None
    downstream, upstream, current = (value.replace(',', '.') for value in match.groups())
    if not 0 < Fraction(downstream) < Fraction(upstream) or Fraction(current) <= 0:
        return None
    return _word_problem_plan('Quãng đường ca nô', 'Tính quãng đường chung của hai lượt đi.', [
        ('Tìm thời gian đi ngược dòng lâu hơn', 'Hai lượt đi cùng quãng đường. Ca nô đi ngược dòng chậm hơn.',
         'Lấy thời gian ngược dòng trừ thời gian xuôi dòng.', f'{upstream}-{downstream}', 'giờ'),
        ('Tìm vận tốc ngược dòng', 'Vận tốc xuôi dòng hơn vận tốc ngược dòng hai lần vận tốc dòng nước.',
         'Nhân hiệu vận tốc với thời gian xuôi dòng rồi chia cho thời gian đi lâu hơn.',
         f'2*{current}*{downstream}/{{s0}}', 'km/giờ'),
        ('Tìm quãng đường', 'Vận tốc vừa tìm và thời gian ngược dòng ứng với cùng một lượt đi.',
         'Nhân vận tốc ngược dòng với thời gian ngược dòng.', f'{{s1}}*{upstream}', 'km'),
    ])


def _harvest_share(text):
    match = re.fullmatch(
        rf'(?:\d{{1,3}}[.)]?\s+)?bac [a-z]{{1,20}} thu hoach duoc ({_NUMBER} tan\s+{_NUMBER} kg) ([a-z]{{2,18}})\. '
        r'so \2 do duoc chia thanh \2 loai i va \2 loai ii\. biet rang so \2 loai i chiem '
        r'(\d{1,6}/[1-9]\d{0,5}) tong so \2 thu hoach\. tinh so kg \2 moi loai\s*[.?]?', normalized_units(text))
    if not match:
        return None
    amount, _, share = match.groups()
    total = _measurement_expression(amount, 'kg')
    if total is None or not 0 < Fraction(share) < 1:
        return None
    return _word_problem_plan('Khối lượng thu hoạch theo loại', 'Tìm khối lượng mỗi loại từ tổng và phân số đã cho.', [
        ('Đổi tổng khối lượng sang ki-lô-gam', 'Khối lượng được cho theo tấn và ki-lô-gam.',
         'Đổi phần tấn sang ki-lô-gam rồi cộng với phần ki-lô-gam.', total, 'kg'),
        ('Tìm khối lượng loại I', 'Phân số trong đề chỉ phần loại I so với cả lượng thu hoạch.',
         'Nhân tổng khối lượng với phân số đã cho.', f'{{s0}}*({share})', 'kg'),
        ('Tìm khối lượng loại II', 'Hai loại cộng lại bằng toàn bộ khối lượng đã thu hoạch.',
         'Trừ khối lượng loại I khỏi tổng khối lượng.', '{s0}-{s1}', 'kg'),
    ], final_steps=(1, 2))


def _sales_percentage(text):
    match = re.fullmatch(
        r'luc dau cua hang co ([1-9]\d{0,8}) ([a-z ]{2,35})\. '
        r'cua hang da ban duoc (\d{1,9}) \2(?: do)?\. '
        r'hoi ti so phan tram cua so ([a-z ]{2,25}) da ban duoc va so \4 cua hang co luc dau la bao nhieu\s*[.?]?',
        text,
    )
    if match:
        total, item, sold, question_item = match.groups()
        sold_item = item
    else:
        match = re.fullmatch(
            r'mot cua hang co ([1-9]\d{0,8}) ([a-z ]{2,35})\. '
            r'cua hang da ban(?: duoc)? (\d{1,9}) ([a-z ]{2,35})\. '
            r'hoi cua hang da ban bao nhieu phan tram so ([a-z ]{2,35}) co luc dau\s*[.?]?',
            text,
        )
        if not match:
            return None
        total, item, sold, sold_item, question_item = match.groups()
    if int(sold) > int(total) or any(
            label != item and not item.startswith(label + ' ') for label in (sold_item, question_item)):
        return None
    return _result('Tìm tỉ số phần trăm đã bán', 'Số đã bán là một phần của số hàng có lúc đầu.',
                   'Chia số đã bán cho số có lúc đầu, rồi nhân với một trăm để viết theo phần trăm.',
                   f'{sold}/{total}*100', [], '%', reading_first=True)


def price_before_discount_plan(source):
    text = ' '.join(_fold(source).split())
    money = r'([1-9]\d{0,2}(?:[. ]\d{3}){1,2}|[1-9]\d{0,8})\s*(?:dong|vnd|₫)'
    item = r'(?:mot )?((?:chiec |cai )?[a-z ]{2,32}?)'
    question = (r'hoi gia (?:ban dau|luc chua giam|truoc khi giam)(?: cua ([a-z ]{2,32}?))?'
                r' (?:la )?bao nhieu(?: dong)?\s*[.?]?')
    match = re.fullmatch(
        rf'(?:{item} giam gia ({_NUMBER})% thi con {money}|'
        rf'sau khi giam ({_NUMBER})%, gia {item} con {money})\. {question}',
        text,
    )
    if not match:
        return None
    if match[1] is not None:
        product, rate, amount = match.groups()[:3]
    else:
        rate, product, amount = match.groups()[3:6]
    if match[7] and match[7] != product:
        return None
    rate = rate.replace(',', '.')
    amount = amount.replace('.', '').replace(' ', '')
    rate_value = Fraction(rate)
    if not 0 < rate_value < 100:
        return None
    price = Fraction(amount) * 100 / (100 - rate_value)
    if price.denominator != 1 or price > 10**12:
        return None
    return _word_problem_plan('Giá trước khi giảm', 'Tìm giá ban đầu dựa trên giá sau khi giảm.', [
        ('Tìm tỉ lệ giá còn lại', 'Giá ban đầu tương ứng với 100%.', 'Lấy 100% trừ tỉ lệ giảm.',
         f'100-{rate}', '%'),
        ('Tìm giá ban đầu', 'Giá sau khi giảm bằng giá ban đầu nhân với tỉ lệ còn lại.',
         'Chia giá sau khi giảm cho tỉ lệ còn lại.', f'{amount}*100/{{s0}}', 'đồng'),
    ])


def _shopping_change(text):
    match = re.fullmatch(
        r'mot ([a-z ]{2,30}) gia ([1-9]\d{0,8}) dong, mot ([a-z ]{2,30}) gia ([1-9]\d{0,8}) dong\. '
        r'([a-z]{1,20}) mua ([1-9]\d{0,5}) \1 va ([1-9]\d{0,5}) \3\. '
        r'\5 dua cho (?:co|chu|nguoi) ban hang (?:to tien|so tien) ([1-9]\d{0,8}) dong\. '
        r'hoi (?:co|chu|nguoi) ban hang tra lai \5 bao nhieu tien\s*[.?]?',
        text,
    )
    if not match:
        return None
    first, first_price, second, second_price, _, first_quantity, second_quantity, paid = match.groups()
    if first == second or int(paid) < int(first_price)*int(first_quantity) + int(second_price)*int(second_quantity):
        return None
    return _word_problem_plan('Tính tiền trả lại', 'Tính tiền từng loại hàng rồi tìm tiền thừa.', [
        ('Tìm tiền mua loại hàng thứ nhất', 'Mỗi món loại thứ nhất có cùng đơn giá.',
         'Nhân đơn giá loại thứ nhất với số món đã mua.', f'{first_price}*{first_quantity}', 'đồng'),
        ('Tìm tiền mua loại hàng thứ hai', 'Mỗi món loại thứ hai có cùng đơn giá.',
         'Nhân đơn giá loại thứ hai với số món đã mua.', f'{second_price}*{second_quantity}', 'đồng'),
        ('Tìm tiền trả lại', 'Tiền đưa gồm tiền mua cả hai loại hàng và tiền thừa.',
         'Lấy tiền đã đưa trừ tổng tiền mua hai loại hàng.', f'{paid}-({{s0}}+{{s1}})', 'đồng'),
    ])


def _mass_difference(text):
    match = re.fullmatch(
        rf'hop thu nhat nang (\d{{1,6}}) (\d{{1,6}})/([1-9]\d{{0,5}}) kg\. '
        rf'hop thu hai nang ({_NUMBER}) kg\. hoi khoi luong hai hop chenh nhau bao nhieu kg\?',
        normalized_units(text),
    )
    if not match:
        return None
    whole, numerator, denominator = map(int, match.groups()[:3])
    other = match[4].replace(',', '.')
    if not 0 < numerator < denominator or _number(other) <= 0:
        return None
    difference = f'{other}-{{s0}}' if _number(other) >= whole + Fraction(numerator, denominator) else f'{{s0}}-{other}'
    return _word_problem_plan('So sánh khối lượng', 'Tìm phần khối lượng chênh lệch giữa hai hộp.', [
        ('Đổi khối lượng hộp thứ nhất',
         'Số đo của hộp thứ nhất gồm phần nguyên và phần phân số.',
         'Cộng phần nguyên với phân số đã cho để biểu diễn toàn bộ khối lượng.',
         f'{whole}+{numerator}/{denominator}', 'kg'),
        ('Tìm chênh lệch khối lượng hai hộp',
         'Cả hai số đo đều dùng cùng đơn vị. Hiệu giữa số lớn và số bé cho biết phần chênh lệch.',
         'Dùng khối lượng hộp thứ nhất vừa tìm và khối lượng hộp thứ hai. Lấy số lớn trừ số bé.',
         difference, 'kg'),
    ])


def _tower_height(text):
    match = re.fullmatch(
        rf'[a-z]{{1,20}} dung cac khoi go cung kich thuoc de xep hai thap\. '
        rf'thap cao gom ([1-9]\d{{0,5}}) khoi va cao ({_NUMBER}) (mm|cm|dm|m)\. '
        r'thap thap gom ([1-9]\d{0,5}) khoi\. hoi thap thap cao bao nhieu \3\?',
        normalized_units(text),
    )
    if not match:
        return None
    tall, height, unit, short = match.groups()
    if int(short) >= int(tall) or _number(height) <= 0:
        return None
    return _word_problem_plan('Chiều cao của tháp', 'Tìm chiều cao tháp thấp từ kích thước một khối.', [
        ('Tìm chiều cao một khối gỗ', 'Các khối gỗ có cùng kích thước.',
         'Chia chiều cao của tháp cao cho số khối gỗ trong tháp đó.', f'{height.replace(",", ".")}/{tall}', unit),
        ('Tìm chiều cao tháp thấp', 'Mỗi khối đóng góp cùng một chiều cao.',
         'Nhân chiều cao một khối với số khối gỗ trong tháp thấp.', f'{{s0}}*{short}', unit),
    ])


def _school_trip_cost(text):
    match = re.fullmatch(
        rf'mot chuyen di cua truong cho ([1-9]\d{{0,5}}) hoc sinh het tong cong ({_NUMBER}) bang anh, '
        rf'gom tien di lai, an uong va khach san\. tien di lai cua moi hoc sinh la ({_NUMBER}) bang anh '
        rf'va tien an cua moi hoc sinh la ({_NUMBER}) bang anh\. '
        r'hoi tien khach san cho mot hoc sinh la bao nhieu bang anh\?', text,
    )
    if not match:
        return None
    count, total, transport, meals = (part.replace(',', '.') for part in match.groups())
    remainder = _number(total) - int(count) * (_number(transport) + _number(meals))
    if remainder < 0 or (remainder * 100 / int(count)).denominator != 1:
        return None
    unit = 'bảng Anh'
    return _word_problem_plan('Chi phí chuyến đi', 'Tìm tiền khách sạn cho mỗi học sinh.', [
        ('Tìm tiền đi lại của cả nhóm', 'Chi phí đi lại được cho cho mỗi học sinh.',
         'Nhân tiền đi lại của mỗi học sinh với số học sinh.', f'{transport}*{count}', unit),
        ('Tìm tiền ăn của cả nhóm', 'Chi phí ăn uống cũng được cho theo từng học sinh.',
         'Nhân tiền ăn của mỗi học sinh với số học sinh.', f'{meals}*{count}', unit),
        ('Tìm tiền khách sạn của cả nhóm', 'Tổng chi phí gồm đúng ba khoản đã nêu.',
         'Trừ tiền đi lại và tiền ăn của cả nhóm khỏi tổng chi phí.', f'{total}-{{s0}}-{{s1}}', unit),
        ('Tìm tiền khách sạn cho mỗi học sinh', 'Cần chia tiền khách sạn của cả nhóm để tìm phần mỗi bạn.',
         'Chia tiền khách sạn ở bước trước cho số học sinh.', f'{{s2}}/{count}', unit),
    ])


def _weekly_cycling_distance(text):
    weekdays = r'thu (?:hai|ba|tu|nam|sau|bay)|chu nhat'
    day_group = rf'(?:{weekdays})(?:(?:, | va )(?:{weekdays}))*'
    match = re.fullmatch(
        rf'[a-z]{{1,20}} dap xe trong tuan truoc\. tu nha toi truong dai ({_NUMBER}) dam; '
        rf'tu truong ve nha dai ({_NUMBER}) dam; tu truong toi san quan vot dai ({_NUMBER}) dam; '
        rf'tu san quan vot ve nha dai ({_NUMBER}) dam\. '
        rf'({day_group}), ban di tu nha toi truong roi ve thang nha\. '
        rf'({day_group}), ban di tu nha toi truong, tu truong toi san quan vot roi ve nha\. '
        r'hoi tong quang duong ban dap trong tuan la bao nhieu dam\?', text,
    )
    if not match:
        return None
    outbound, inbound, to_court, from_court = (part.replace(',', '.') for part in match.groups()[:4])
    if any(_number(part) <= 0 for part in (outbound, inbound, to_court, from_court)):
        return None
    direct_days, court_days = (re.findall(weekdays, group) for group in match.groups()[4:])
    days = direct_days + court_days
    if len(set(days)) != len(days):
        return None
    total = '+'.join(['{s0}'] * len(direct_days) + ['{s1}'] * len(court_days))
    return _word_problem_plan('Quãng đường đạp xe trong tuần', 'Tính quãng đường của từng loại ngày rồi cộng lại.', [
        ('Tìm quãng đường một ngày về thẳng nhà', 'Ngày về thẳng nhà có hai chặng.',
         'Cộng quãng đường từ nhà đến trường và từ trường về nhà.', f'{outbound}+{inbound}', 'dặm'),
        ('Tìm quãng đường một ngày ghé sân quần vợt', 'Ngày ghé sân quần vợt có ba chặng.',
         'Cộng quãng đường từ nhà đến trường, từ trường đến sân và từ sân về nhà.',
         f'{outbound}+{to_court}+{from_court}', 'dặm'),
        ('Tìm tổng quãng đường cả tuần', 'Mỗi ngày được tính theo đúng lộ trình của ngày đó.',
         'Lấy quãng đường của mỗi lộ trình cho từng ngày có lộ trình đó, rồi cộng tất cả.',
         total, 'dặm'),
    ])


def _equal_value_coin_mass(text):
    match = re.fullmatch(
        rf'mot dong xu (?P<first>[1-9]\d{{0,2}}) penny nang (?P<first_mass>{_NUMBER}) gam\. '
        rf'mot dong xu (?P<second>[1-9]\d{{0,2}}) penny nang (?P<second_mass>{_NUMBER}) gam\. '
        r'biet 1 bang anh bang 100 penny\. co hai nhom tien deu tri gia 1 bang anh: '
        r'nhom thu nhat chi co xu (?P=first) penny, nhom thu hai chi co xu (?P=second) penny\. '
        r'hoi hai nhom chenh nhau bao nhieu gam\?', text,
    )
    if not match:
        return None
    first, second = int(match['first']), int(match['second'])
    first_mass, second_mass = (match[key].replace(',', '.') for key in ('first_mass', 'second_mass'))
    if first == second or 100 % first or 100 % second or min(_number(first_mass), _number(second_mass)) <= 0:
        return None
    difference = '{s0}-{s1}' if _number(first_mass) / first >= _number(second_mass) / second else '{s1}-{s0}'
    return _word_problem_plan('Khối lượng các nhóm tiền xu', 'Tìm chênh lệch khối lượng của hai nhóm có cùng giá trị.', [
        ('Tìm khối lượng nhóm thứ nhất', 'Mỗi đồng xu trong nhóm thứ nhất có cùng mệnh giá và khối lượng.',
         'Đổi giá trị nhóm sang penny. Chia cho mệnh giá một đồng để tìm số đồng rồi nhân với khối lượng một đồng.',
         f'100/{first}*{first_mass}', 'gam'),
        ('Tìm khối lượng nhóm thứ hai', 'Nhóm thứ hai có cùng tổng giá trị nhưng dùng loại xu khác.',
         'Chia giá trị nhóm theo penny cho mệnh giá loại xu thứ hai rồi nhân với khối lượng một đồng loại đó.',
         f'100/{second}*{second_mass}', 'gam'),
        ('Tìm chênh lệch khối lượng hai nhóm', 'Phần chênh lệch là hiệu của hai khối lượng.',
         'Lấy khối lượng nhóm nặng hơn trừ khối lượng nhóm nhẹ hơn.', difference, 'gam'),
    ])


def _floating_object(text, source):
    match = re.fullmatch(
        r'(?:mot )?ca no di xuoi het mot doan song trong (?P<down>' + _NUMBER + r') gio '
        r'va di nguoc doan do trong (?P<up>' + _NUMBER + r') gio(?: (?P<minutes>\d{1,2}) phut)?\. '
        r'van toc rieng cua ca no va van toc dong nuoc deu khong doi\. '
        r'hoi (?P<object>mot chiec phao|mot cai thung rong) troi theo dong nuoc mat bao nhieu gio de di het doan song\?',
        text,
    )
    if not match:
        return None
    # Accent folding would also accept the observed OCR error “thùng rồng”.
    normalized_source = unicodedata.normalize('NFC', source).lower()
    if match['object'] == 'mot cai thung rong' and not re.search(r'\bthùng\s+rỗng\s+trôi\b', normalized_source):
        return None
    down = _number(match['down'])
    up = _number(match['up'])
    minutes = int(match['minutes'] or 0)
    if not 0 <= minutes < 60 or not 0 < down < up + Fraction(minutes, 60):
        return None

    up_hours = match['up'].replace(',', '.')
    rows = []
    if match['minutes'] is not None:
        rows.append(('Đổi thời gian đi ngược dòng sang giờ',
                     'Các vận tốc phải được tính trong cùng một đơn vị thời gian.',
                     'Đổi số phút sang giờ rồi cộng vào số giờ đã cho.',
                     f"{up_hours}+{minutes}/60", 'giờ'))
        up_hours = '{s0}'
    first = len(rows)
    rows.extend([
        ('Tìm phần đoạn sông đi xuôi trong một giờ',
         'Coi độ dài cả đoạn sông là một đơn vị.',
         'Chia một đơn vị cho số giờ ca nô đi xuôi hết đoạn sông.',
         f"1/{match['down'].replace(',', '.')}", ''),
        ('Tìm phần đoạn sông đi ngược trong một giờ',
         'Ca nô đi đều khi ngược dòng nên mỗi giờ đi được một phần như nhau.',
         'Chia một đơn vị cho thời gian đi ngược đã tính theo giờ.',
         f'1/{up_hours}', ''),
        ('Tìm phần đoạn sông mà dòng nước đi được trong một giờ',
         'Dòng nước đẩy ca nô khi xuôi và cản ca nô khi ngược.',
         'Lấy vận tốc xuôi trừ vận tốc ngược rồi chia đôi hiệu để tìm vận tốc dòng nước.',
         f'({{s{first}}}-{{s{first+1}}})/2', ''),
        ('Tìm thời gian vật trôi hết đoạn sông',
         'Vật thả nổi trôi cùng vận tốc với dòng nước.',
         'Chia cả đoạn sông cho phần đoạn sông mà dòng nước đi được trong một giờ.',
         f'1/{{s{first+2}}}', 'giờ'),
    ])
    return _word_problem_plan('Chuyển động xuôi và ngược dòng', 'Tìm thời gian vật trôi hết đoạn sông.', rows)


def _future_age_ratio(text):
    match = re.fullmatch(
        r'(?P<ago>\d{1,2}|mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi) nam truoc, '
        r'tuoi me gap (?P<before>\d{1,2}) lan tuoi con va tong tuoi cua hai nguoi khi do la (?P<total>\d{1,3})\. '
        r'hoi ke tu nay con bao nhieu nam thi tuoi me bang (?P<target>hai|\d{1,2}) lan tuoi con\?',
        text,
    )
    if not match:
        return None
    ago = int(match['ago']) if match['ago'].isdigit() else _spoken_integer(match['ago'])
    before = int(match['before'])
    total = int(match['total'])
    target = 2 if match['target'] == 'hai' else int(match['target'])
    if not 0 < ago < 100 or not 1 < target < before or total <= 0 or total % (before + 1):
        return None
    child = total // (before + 1)
    difference = (before - 1) * child
    if difference % (target - 1) or difference // (target - 1) <= child + ago:
        return None
    return _word_problem_plan('Tìm tuổi theo tỉ số', 'Tìm thời gian từ hiện nay đến lúc hai tuổi có tỉ số đề hỏi.', [
        ('Tìm tuổi con vào thời điểm trước đây',
         'Khi đó tuổi con ứng với một phần, còn tuổi mẹ ứng với số phần theo tỉ số đã cho.',
         'Cộng số phần tuổi mẹ và tuổi con rồi chia tổng tuổi cho số phần ấy.',
         f'{total}/({before}+1)', 'tuổi'),
        ('Tìm tuổi mẹ vào thời điểm trước đây',
         'Để tìm tuổi mẹ khi đó, dùng tuổi con ở cùng thời điểm.',
         'Lấy tuổi con ở bước trước nhân với tỉ số tuổi lúc đó.',
         f'{{s0}}*{before}', 'tuổi'),
        ('Tìm hiệu tuổi của mẹ và con',
         'Mỗi năm cả mẹ và con đều thêm cùng một số tuổi nên hiệu tuổi giữ nguyên.',
         'Lấy tuổi mẹ trừ tuổi con ở cùng thời điểm.',
         '{s1}-{s0}', 'tuổi'),
        ('Tìm tuổi con hiện nay',
         'Tuổi con hiện nay lớn hơn tuổi con trước đây đúng bằng số năm đã qua.',
         'Cộng số năm đã qua vào tuổi con ở thời điểm trước đây.',
         f'{{s0}}+{ago}', 'tuổi'),
        ('Tìm số năm phải chờ',
         'Ở thời điểm cần tìm, hiệu tuổi ứng với số phần của mẹ bớt một phần của con.',
         'Chia hiệu tuổi cho số phần chênh lệch để tìm tuổi con khi đó rồi trừ tuổi con hiện nay.',
         f'{{s2}}/({target}-1)-{{s3}}', 'năm'),
    ])


def verified_plan(problem):
    try:
        return _verified_plan(problem)
    except (ValueError, SyntaxError, ArithmeticError, TypeError):
        return None


def _verified_plan(problem):
    if len(problem) > 4000 or '[?]' in problem:
        return None
    from app.tutoring.number_tasks import verified_plan as open_number_plan
    opened = open_number_plan(problem)
    if opened is not None:
        return opened
    worksheet = unit_worksheet(problem)
    if worksheet:
        return worksheet
    multiple = split_choices(problem, allow_statement=True)
    if not multiple:
        count = _one_step_count(problem)
        if count is not None:
            return count
    stem, options = multiple if multiple else (problem, [])
    # Blank working rows are page layout, not additional operands or tasks.
    stem = '\n'.join(row for row in stem.splitlines() if not re.fullmatch(r'[\s=. …]+', row))
    text = _fold(re.sub(r'\s+', ' ', numeric_notation(stem))).strip()
    options = [numeric_notation(option) for option in options]
    text = re.sub(r'^(?:cau|bai)\s+\d+\s*[.):]?\s*(?:\(\s*\d+(?:[.,]\d+)?\s*diem\s*\)\s*)?[.:]?\s*', '', text)
    text = re.sub(r'^[a-h][.)]\s*', '', text)
    text = re.sub(r'^\(\d+(?:[.,]\d+)?\s*diem\)\s*', '', text)
    text = re.sub(r'^(?:giai toan co loi van|hinh hoc) \(\d+(?:[.,]\d+)? diem\):\s*', '', text)
    text = re.sub(r'^khoanh vao chu cai truoc cau tra loi dung[.:]?\s*', '', text)
    text = re.sub(r'^van dung nang cao \(\d+(?:[.,]\d+)? diem\):\s*', '', text)
    text = re.sub(
        r'^(dat tinh roi tinh|tinh gia tri bieu thuc|tinh bang cach thuan tien nhat|tim [a-z])\s*'
        r'(?:\(\d+(?:[.,]\d+)? diem\))?\s*:\s*(?:[a-h][.)]\s+)?', r'\1: ', text)
    if not options:
        from app.tutoring.vertical_arithmetic import parse_vertical_problem
        if vertical := parse_vertical_problem(stem):
            a, op, b = vertical
            title, why, how = {
                '+': ('Cộng hai số', 'Phép cộng gộp hai số lại để tìm kết quả có tất cả.',
                      'Đặt các chữ số cùng hàng thẳng cột rồi cộng từ hàng đơn vị sang trái, nhớ cộng phần nhớ.'),
                '-': ('Trừ hai số', 'Phép trừ tìm phần còn lại khi bớt đi một lượng.',
                      'Đặt các chữ số cùng hàng thẳng cột rồi trừ từ hàng đơn vị sang trái, nhớ trả phần mượn.'),
                '*': ('Nhân hai số', 'Phép nhân gộp các nhóm có số lượng bằng nhau.',
                      'Đặt tính rồi nhân lần lượt từ phải sang trái và kiểm tra phần nhớ.'),
            }[op]
            return _result(title, why, how, f'{a}{op}{b}', ())
        from app.tutoring.applied_tasks import verified_plan as applied_plan
        if plan := applied_plan(stem):
            return plan
        conversion = _standalone_conversion(normalized_units(text))
        if conversion:
            return conversion
        word_problem = (_sum_animal_counts(text) or _class_fraction(text) or _warehouse_ratio(text) or _speed_from_duration(text)
                        or tank_after_removals_plan(text) or _staggered_meeting(text)
                        or _simultaneous_meeting(text) or _catch_up_time(text) or rice_sales_plan(text)
                        or _sales_percentage(text) or _shopping_change(text)
                        or _production_percentage(text) or _remaining_water_percentage(text)
                        or _canoe_round_trip(text) or _harvest_share(text)
                        or _floating_object(text, stem) or _future_age_ratio(text) or _context_steps(text))
        if word_problem:
            return word_problem
        for solve in (_mass_difference, _tower_height, _school_trip_cost, _weekly_cycling_distance, _equal_value_coin_mass):
            if plan := solve(text):
                return plan
    truth = _truth_statement(text) if not options else None
    if truth:
        return truth
    # Retain the whole task; remove only a worksheet instruction, never a condition.
    text = re.sub(r'^(?:dat tinh roi tinh|tinh gia tri (?:cua )?bieu thuc(?: sau bang cach thuan tien nhat)?|tinh bang cach thuan tien(?: nhat)?|'
                  r'viet (?:so|cac so do|so hoac so thap phan|so thap phan) thich hop vao cho (?:cham|trong)|'
                  r'dien so thich hop vao cho trong|dien so hoac don vi thich(?: hop)? vao cho cham)[.:]?\s*', '', text)

    from app.tutoring.elementary_choices import verified_choice
    concept = verified_choice(text, [_fold(option) for option in options]) if options else None
    if concept:
        # Numeric folding aids matching, but keep original Vietnamese option text.
        step = concept['steps'][-1]
        index = step['choices'].index(step['correctChoice'])
        step['choices'], step['correctChoice'] = options, options[index]
        return concept

    daily_sales = _daily_sales_plan(text, options)
    if daily_sales:
        return daily_sales
    from app.tutoring.worksheet_tasks import verified_plan as worksheet_plan
    if plan := worksheet_plan(text, options):
        return plan
    remaining = _remaining_amount(text) if not options else None
    if remaining:
        return remaining

    from app.tutoring.area_tasks import verified_plan as area_plan
    area = area_plan(text, options)
    if area is not None:
        return area

    percent = re.fullmatch(r'(?:tinh|tim)\s*:?\s*(' + _NUMBER + r')% cua (' + _NUMBER + r')(?:\s*(' + _UNITS + r'))?\.?', normalized_units(text))
    if percent:
        rate, amount, unit = percent.groups()
        return _result('Tìm giá trị phần trăm', 'Tỉ lệ phần trăm cho biết lấy bao nhiêu phần trong một trăm phần bằng nhau.',
            'Nhân lượng ban đầu với số phần trăm, sau đó chia cho một trăm. Đáp số dùng đơn vị của lượng ban đầu.',
            f'{amount.replace(",", ".")}*{rate.replace(",", ".")}/100', options, unit or '')

    percent_share = re.fullmatch(r'(?:mot )?lop co (\d{1,6}) hoc sinh, (\d{1,6}) em ([a-z ]{2,55}?)(?: den truong)?\. '
                                 r'hoi so em \3 chiem bao nhieu phan tram (?:cua )?lop\?', text)
    if percent_share:
        total, part = percent_share.groups()[:2]
        if 0 <= int(part) <= int(total) and int(total) > 0:
            return _result('Tìm tỉ số phần trăm', 'Số học sinh được hỏi là một phần của cả lớp. Cần so số em trong nhóm với tổng số học sinh.',
                'Chia số học sinh trong nhóm cho tổng số học sinh rồi nhân với một trăm để viết theo phần trăm.',
                f'{part}/{total}*100', options, '%', reading_first=True)

    average = average_quantities(stem)
    if average:
        amounts, unit = average
        return _result('Tìm trung bình cộng', 'Trung bình cộng là số lượng mỗi phần nhận được nếu chia đều tổng.',
            'Cộng tất cả các số trong đề rồi chia tổng cho số lượng số hạng.',
            f'({"+".join(amounts)})/{len(amounts)}', options, unit, reading_first=bool(unit))

    distance = re.fullmatch(r'(?:mot )?([a-z ]{2,50}) chay deu voi van toc (' + _NUMBER + r') km/gio trong (' +
                            _NUMBER + r') gio\. hoi \1 di duoc bao nhieu km\?', normalized_units(text))
    speed = re.fullmatch(r'(?:mot )?[a-z ]{2,50} di duoc (' + _NUMBER + r') km trong (' +
                         _NUMBER + r') gio\. hoi van toc la bao nhieu km/gio\?', normalized_units(text))
    movement = distance or speed
    if movement:
        length_or_speed, duration = movement.groups()[-2:]
        if _number(duration) > 0:
            return _result('Tính quãng đường' if distance else 'Tính vận tốc trung bình',
                'Nếu đi đều, mỗi giờ đi được một đoạn bằng vận tốc đã cho.' if distance else
                'Vận tốc trung bình cho biết mỗi giờ đi được bao nhiêu ki-lô-mét nếu chia đều quãng đường theo thời gian.',
                'Nhân vận tốc theo ki-lô-mét mỗi giờ với thời gian tính theo giờ.' if distance else
                'Chia quãng đường tính theo ki-lô-mét cho thời gian tính theo giờ.',
                length_or_speed.replace(',', '.') + ('*' if distance else '/') + duration.replace(',', '.'),
                options, 'km' if distance else 'km/giờ', reading_first=True)

    if spoken := spoken_expression(text):
        text = ''.join(map(str, spoken))
    # Exact arithmetic, including a single operation, decimals and fractions.
    arithmetic = re.fullmatch(r'(?:tinh(?: nhanh| gia tri bieu thuc sau bang cach thuan tien nhat)?\s*:?\s*|ket qua (?:cua )?(?:phep (?:tinh|nhan|chia) )?|phep (?:chia|nhan) )?'
                              r'(?:[a-z]\s*=\s*)?'
                              r'([\d\s.,()+*/×÷−–:\-x]+?)\s*(?:(?:=\s*(?:\?|\.{2,}|…+)?)|(?:co (?:ket qua|thuong) )?la\s*(?:bao nhieu\?|[:?]))?\s*[.?]?\s*', text)
    if arithmetic:
        expression = arithmetic[1].strip().replace(',', '.')
        expression = re.sub(r'\b(\d+)\s+(\d+)\s*/\s*([1-9]\d*)\b', r'(\1+\2/\3)', expression)
        if re.search(r'[:÷]', expression):
            # In school notation, 5/8 : 7/2 divides two complete fractions.
            # Group fraction operands before translating division signs; leave
            # ordinary slash chains (8/4/2) with their existing associativity.
            expression = ''.join(
                f'({part.strip()})' if re.fullmatch(r'\s*\d+(?:\.\d+)?\s*/\s*\d+(?:\.\d+)?\s*', part) else part
                for part in re.split(r'([()+*×÷:−–\-x])', expression))
        for old, new in [('×', '*'), ('x', '*'), ('÷', '/'), (':', '/'), ('−', '-'), ('–', '-')]:
            expression = expression.replace(old, new)
        # Reject lone numbers, implicit multiplication and malformed expressions.
        if re.search(r'[\d)]\s*[+*/-]\s*(?:\(|\d)', expression) and not re.search(r'\)\s*\(', expression):
            title, why, how = 'Tính giá trị phép tính', 'Nhìn dấu phép tính và dấu ngoặc để chọn việc cần làm trước.', 'Tính trong ngoặc trước, rồi nhân chia trước cộng trừ. Các phép tính cùng mức thực hiện từ trái sang phải.'
            tree = ast.parse(expression, mode='eval')
            operations = [node for node in ast.walk(tree) if isinstance(node, ast.BinOp)]
            if len(operations) == 1 and type(operations[0].op) in {ast.Add, ast.Sub, ast.Mult, ast.Div}:
                title, why, how = {
                    ast.Add: ('Cộng hai số', 'Phép cộng gộp hai số lại để tìm kết quả có tất cả.', 'Bắt đầu từ số đứng trước dấu cộng rồi đếm thêm số đứng sau. Với số lớn, đặt các chữ số cùng hàng thẳng cột rồi cộng.'),
                    ast.Sub: ('Trừ hai số', 'Phép trừ tìm phần còn lại khi bớt đi một lượng.', 'Bắt đầu từ số đứng trước dấu trừ rồi bớt số đứng sau. Khi đặt tính, xếp các chữ số cùng hàng thẳng cột rồi trừ.'),
                    ast.Mult: ('Nhân hai số', 'Phép nhân gộp các nhóm có số lượng bằng nhau.', 'Xem một thừa số là số nhóm, thừa số kia là lượng trong mỗi nhóm. Tính tích để tìm lượng của tất cả các nhóm.'),
                    ast.Div: ('Chia hai số', 'Phép chia tìm lượng trong mỗi phần khi chia đều, hoặc số nhóm bằng nhau.', 'Em tìm số mà khi nhân với số chia sẽ được số bị chia. Có thể đếm các nhóm bằng nhau hoặc dùng bảng nhân để kiểm tra.'),
                }[type(operations[0].op)]
                if '.' in expression and isinstance(operations[0].op, (ast.Add, ast.Sub)):
                    how = 'Đặt hai dấu phẩy thẳng cột để các chữ số cùng hàng nằm trên nhau. Tính từng cột như với số tự nhiên rồi giữ dấu phẩy đúng cột.'
            if re.fullmatch(r'\d+\s*/\s*\d+\s*[+-]\s*\d+\s*/\s*\d+', expression):
                title = 'Cộng, trừ hai phân số'
                why = 'Các phân số phải có cùng mẫu số để các phần có cùng kích thước trước khi cộng hoặc trừ.'
                how = 'Tìm mẫu chung. Nhân cả tử và mẫu của mỗi phân số với cùng một số để giữ nguyên giá trị; cộng hoặc trừ các tử rồi giữ mẫu chung. Rút gọn kết quả nếu có thể.'
            return _result(title, why, how,
                           expression, options, fraction='/' in expression and '.' not in expression)

    measurement = re.sub(r'\. so (?:thap phan )?thich hop (?:de )?dien vao cho cham la(?: bao nhieu)?\s*[:?]$', '', normalized_units(text))
    conversion = re.fullmatch(r'(?:dien vao (?:cho cham|cho trong|dau cham) de\s*:?\s*|doi\s+)?'
                             r'(' + _NUMBER + r')\s*(' + _UNITS + r')\s*(?:=|sang)\s*(?:\.{2,}|…+|\?)?\s*(' + _UNITS + r')\s*[.:?]?', measurement)
    if conversion:
        amount, source, target = conversion.groups()
        conversions = unit_conversions(f'{amount} {source} sang {target}')
        relation = next((r for r in conversions if {normalized_units(r['fromUnit']), normalized_units(r['toUnit'])} == {source, target}), None)
        if not relation:
            return None
        factor = relation['factor']
        operation = '*' if source == normalized_units(relation['fromUnit']) else '/'
        return _result('Đổi đơn vị đo', 'Cần biểu diễn cùng một lượng bằng đơn vị ở bên phải, không thay đổi lượng ban đầu.',
                       f'Từ {_UNIT_LABELS.get(source, source)} sang {_UNIT_LABELS.get(target, target)}, em {"nhân" if operation == "*" else "chia"} với {factor}. Đây là hệ số đổi giữa hai đơn vị; kết quả dùng đơn vị {_UNIT_LABELS.get(target, target)}.',
                       amount.replace(',', '.') + operation + factor, options, target)

    # A single compound measurement, not several independent worksheet questions.
    compound = re.fullmatch(r'(?:(?:viet cac so do sau duoi dang so thap phan|'
        r'so (?:thap phan )?thich hop (?:viet|dien) vao cho cham(?: cua)?)[.:]?\s*)?(?:[ab][.)]\s*)?'
        r'(' + _NUMBER + r')\s*(' + _UNITS + r')\s+(' + _NUMBER + r')\s*(' + _UNITS + r')'
        r'\s*=\s*(?:\.{2,}|…+|\?)\s*(' + _UNITS + r')\s*(?:la\s*[:?])?\s*[.]?', measurement)
    if compound:
        first, first_unit, second, second_unit, target = compound.groups()
        expression = _measurement_expression(f'{first} {first_unit} {second} {second_unit}', target)
        if expression is None:
            return None
        return _result('Viết số đo theo một đơn vị',
            'Hai phần số đo cùng biểu diễn một lượng. Cần đổi từng phần về đơn vị ở vế phải rồi cộng lại.',
            f'Đổi riêng phần {_UNIT_LABELS.get(first_unit, first_unit)} và phần {_UNIT_LABELS.get(second_unit, second_unit)} sang {_UNIT_LABELS.get(target, target)}. Giữ đủ các hàng thập phân, không ghép các chữ số theo cảm tính.',
            expression, options, target)

    comparison = re.fullmatch(r'dau thich hop dien vao cho cham (.+?)\s*(?:\.{2,}|…+)\s*(.+?)\s+la\s*[:?]', normalized_units(text))
    if comparison and options and set(options) == {'>', '<', '=', 'Không xác định được'}:
        target = re.search('(' + _UNITS + r')$', comparison[2].strip())
        if not target:
            return None
        a, b = (_measurement_expression(side, target[1]) for side in comparison.groups())
        if a is None or b is None:
            return None
        from app.tutoring.lesson import calculate_exact
        left, right = calculate_exact(a), calculate_exact(b)
        return _plan('So sánh hai số đo', 'Hai số đo phải cùng đơn vị thì mới so sánh được.',
            'Đổi các phần của mỗi số đo về đơn vị bên phải, cộng lại nếu cần rồi chọn dấu so sánh.',
            options=options, selected='>' if left > right else '<' if left < right else '=')

    smallest = re.fullmatch(r'trong cac so do khoi luong:\s*(.+?), so do be nhat la\s*[:?]', normalized_units(text))
    if smallest and options:
        items = [item.strip() for item in smallest[1].split(';')]
        if len(items) != 4:
            return None
        from app.tutoring.lesson import calculate_exact
        expressions = [_measurement_expression(item, 'kg') for item in items]
        candidates = [_measurement_expression(item, 'kg') for item in options]
        if any(item is None for item in [*expressions, *candidates]):
            return None
        values, choices = [list(map(calculate_exact, group)) for group in (expressions, candidates)]
        if sorted(values) != sorted(choices) or len(set(choices)) != 4:
            return None
        return _plan('So sánh số đo khối lượng', 'Không so sánh riêng mặt chữ số khi các số đo có dạng hoặc đơn vị khác nhau.',
            'Đổi từng số đo sang ki-lô-gam. Cộng các phần của số đo ghép rồi đối chiếu các giá trị cùng đơn vị.',
            options=options, selected=options[choices.index(min(values))])

    rectangle = re.fullmatch(r'chu vi (?:cua )?hinh chu nhat la (' + _NUMBER + r')\s*(km|m|dm|cm|mm)[.]\s*'
        r'hoi dien tich (?:manh dat|hinh chu nhat) la bao nhieu \2²[.?]\s*'
        r'biet chieu dai hon chieu rong la (' + _NUMBER + r')\s*\2[.]?', normalized_units(text))
    if rectangle:
        perimeter, unit, difference = rectangle.groups()
        p, d = _number(perimeter), _number(difference)
        if p <= 0 or d < 0 or p/2 <= d:
            return None
        expression = f'({perimeter.replace(",", ".")}/2+{difference.replace(",", ".")})/2*({perimeter.replace(",", ".")}/2-{difference.replace(",", ".")})/2'
        return _result('Diện tích hình chữ nhật từ chu vi và hiệu hai cạnh',
            'Nửa chu vi là tổng chiều dài và chiều rộng. Hiệu hai cạnh giúp tìm từng cạnh trước khi tính diện tích.',
            'Chia chu vi cho hai. Lấy tổng hai cạnh cộng hiệu rồi chia hai để tìm chiều dài; lấy tổng trừ hiệu rồi chia hai để tìm chiều rộng. Nhân hai cạnh để tính diện tích.',
            expression, options, unit+'²')

    fractions = re.fullmatch(r'cho cac phan so sau\s*:?\s*([\d\s/;,]+)[.]?\s*co\s*(?:\.{2,}|…)\s*phan so thap phan\s*[.:?]?', text)
    if fractions and options:
        items = re.split(r'\s*[;,]\s*', fractions[1].strip())
        if not 1 <= len(items) <= 12 or any(not re.fullmatch(r'\d{1,6}\s*/\s*[1-9]\d{0,5}', item) for item in items):
            return None
        denominators = [int(item.split('/')[1]) for item in items]
        count = sum(bool(re.fullmatch(r'10+', str(d))) for d in denominators)
        values = [_number(option) for option in options]
        if len(set(values)) != len(values) or values.count(count) != 1:
            return None
        return _plan('Nhận biết phân số thập phân',
                     'Phân số thập phân có mẫu số là mười, một trăm, một nghìn, hoặc các lũy thừa tiếp theo của mười.',
                     'Xem mẫu số đúng như đề đã viết rồi đếm các phân số phù hợp. Không đổi mẫu hay rút gọn trước khi phân loại.',
                     options=options, selected=options[values.index(count)])

    equivalent = re.fullmatch(r'so thap phan bang voi\s+(' + _NUMBER + r')\s*(?:la)?\s*[:?]', text)
    if equivalent and options:
        value = _number(equivalent[1])
        values = [_number(option) for option in options]
        if len(set(options)) != len(options) or values.count(value) != 1:
            return None
        return _plan('So sánh số thập phân', 'Thêm hoặc bỏ chữ số không ở tận cùng bên phải phần thập phân không đổi giá trị của số.',
                     'Đối chiếu phần nguyên và từng hàng của phần thập phân. Chữ số không ở hàng khác vẫn có thể làm thay đổi giá trị.',
                     options=options, selected=options[values.index(value)])

    reading = re.fullmatch(r'so thap phan\s*["“]([a-z ]+) phay ([a-z ]+)["”]\s*la\s*[:?]', text)
    if reading and options:
        whole = _spoken_integer(reading[1])
        digits = reading[2].split()
        decimal = ''.join(str(_DIGITS[word]) for word in digits) if all(word in _DIGITS for word in digits) else None
        if decimal is None:
            tail = _spoken_integer(reading[2])
            # "không trăm linh năm" occupies three decimal places: 005, not 5.
            decimal = str(tail).zfill(3 if 'tram' in digits else 2) if tail is not None else None
        if whole is None or decimal is None:
            return None
        values = [_number(option) for option in options]
        value = Fraction(f'{whole}.{decimal}')
        if len(set(options)) != len(options) or values.count(value) != 1:
            return None
        return _plan('Viết số thập phân theo lời đọc', 'Phần trước tiếng phẩy là phần nguyên, phần sau là phần thập phân.',
                     'Viết riêng hai phần rồi ghép bằng dấu phẩy. Chú ý thứ tự và vị trí từng chữ số khi đối chiếu các lựa chọn.',
                     options=options, selected=options[values.index(value)])

    mixed = re.fullmatch(r'hon so\s+(\d{1,6})\s+(\d{1,6})\s*/\s*(\d{1,6})\s+chuyen thanh phan so thap phan\s+la\s*[:?]', text)
    if mixed and options:
        whole, numerator, denominator = map(int, mixed.groups())
        if not 0 < numerator < denominator or not re.fullmatch(r'10+', str(denominator)):
            return None
        value = Fraction(whole) + Fraction(numerator, denominator)
        # Denominator form matters here: numeric equivalence alone is insufficient.
        candidates = [re.fullmatch(r'(\d{1,9})\s*/\s*(\d{1,9})', option.strip()) for option in options]
        if any(item is None or int(item[2]) == 0 for item in candidates):
            return None
        matches = [index for index, item in enumerate(candidates)
                   if re.fullmatch(r'10+', item[2]) and Fraction(int(item[1]), int(item[2])) == value]
        if len(set(options)) != len(options) or len(matches) != 1:
            return None
        return _plan('Đổi hỗn số thành phân số thập phân', 'Hỗn số gồm phần nguyên cộng với phần phân số; cần giữ đủ cả hai phần.',
                     'Nhân phần nguyên với mẫu số rồi cộng tử số để tìm tử mới, giữ mẫu số. Phân số thập phân phải có mẫu là một lũy thừa của mười.',
                     options=options, selected=options[matches[0]])
    return None
