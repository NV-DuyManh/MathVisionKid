"""Whole-question proofs for elementary proportional reasoning and worksheets."""
import ast
import re
from fractions import Fraction

from app.tutoring.math_knowledge import normalized_units
from app.tutoring.short_math import _NUMBER, _result, _word_problem_plan


def _decimals(values):
    return tuple(value.replace(',', '.') for value in values)


def _proportional(text, options):
    # The two quantities describe the same item and its unchanged unit price.
    purchase = re.fullmatch(
        rf'mua ({_NUMBER}) (quyen vo|kg [a-z]+) (?:het|phai tra) ({_NUMBER}) dong\. '
        rf'(?:hoi )?mua ({_NUMBER}) \2(?: nhu the| cung loai)? '
        r'(?:het bao nhieu tien|phai tra so tien la bao nhieu|phai tra so tien la)\s*[.:?]?', text)
    travel = re.fullmatch(
        rf'mot nguoi di xe dap trong ({_NUMBER}) gio di duoc ({_NUMBER}) km\. '
        rf'hoi trong ({_NUMBER}) gio nguoi do di duoc bao nhieu km'
        r'(?: \(voi van toc khong doi\)|, voi van toc khong doi)\s*\?', text)
    if not purchase and not travel:
        return None
    count, total, target = _decimals((purchase[1], purchase[3], purchase[4]) if purchase else travel.groups())
    if min(map(Fraction, (count, total, target))) <= 0:
        return None
    if purchase:
        title, unit = 'Tìm tổng số tiền phải trả', 'dong'
        why = 'Cùng một loại hàng thì số tiền thay đổi theo số lượng mua.'
        how = 'Chia số tiền đã biết cho số lượng đã mua để tìm giá mỗi đơn vị, sau đó nhân với số lượng mới.'
    else:
        title, unit = 'Tìm quãng đường đi được', 'km'
        why = 'Vận tốc không đổi nên quãng đường tỉ lệ với thời gian.'
        how = 'Chia quãng đường đã biết cho thời gian tương ứng, rồi nhân với thời gian mới.'
    return _result(title, why, how, f'{total}/{count}*{target}', options, unit, reading_first=True)


def _remaining_sales(text):
    initial = re.fullmatch(
        rf'mot cua hang co ({_NUMBER}) kg ([a-z]+)\. buoi sang cua hang ban duoc ({_NUMBER})% so \2 do, '
        rf'buoi chieu ban duoc ({_NUMBER})% so \2 do\. hoi cua hang con lai bao nhieu kg \2\?', text)
    ending = re.fullmatch(
        rf'mot cua hang ban hoa qua nhap ve mot so luong ([a-z]+)\. ngay thu nhat ban duoc ({_NUMBER})% so \1 do, '
        rf'ngay thu hai ban duoc ({_NUMBER})% so \1 do\. hoi sau hai ngay ban, cua hang con lai bao nhieu kg \1, '
        rf'biet tong so \1 nhap ve la ({_NUMBER}) kg\?', text)
    if not initial and not ending:
        return None
    amount, first, second = _decimals((initial[1], initial[3], initial[4]) if initial
                                      else (ending[4], ending[2], ending[3]))
    if Fraction(amount) <= 0 or Fraction(first) + Fraction(second) > 100:
        return None
    return _word_problem_plan('Tính lượng hàng còn lại', 'Tìm khối lượng hàng còn lại sau hai lần bán.', [
        ('Tìm tỉ lệ đã bán', 'Cả hai tỉ lệ đều tính trên lượng hàng lúc đầu.',
         'Cộng hai tỉ lệ phần trăm đã bán.', f'{first}+{second}', '%'),
        ('Tìm tỉ lệ còn lại', 'Lượng lúc đầu gồm cả phần đã bán và phần còn lại.',
         'Lấy một trăm phần trăm trừ tỉ lệ đã bán.', '100-{s0}', '%'),
        ('Tìm lượng hàng còn lại', 'Đề cho khối lượng hàng lúc đầu.',
         'Nhân khối lượng ban đầu với tỉ lệ còn lại rồi chia cho một trăm.', f'{amount}*{{s1}}/100', 'kg'),
    ])


def _average_travel(text):
    match = re.fullmatch(
        rf'mot o to di trong ({_NUMBER}) gio dau, moi gio di duoc ({_NUMBER}) km\s*[;,]\s*'
        rf'trong ({_NUMBER}) gio sau, moi gio di duoc ({_NUMBER}) km\. '
        r'hoi trung binh moi gio o to di duoc bao nhieu km\?', text)
    if not match:
        return None
    first_hours, first_rate, last_hours, last_rate = _decimals(match.groups())
    if min(map(Fraction, (first_hours, first_rate, last_hours, last_rate))) <= 0:
        return None
    return _word_problem_plan('Tính quãng đường trung bình mỗi giờ', 'Tìm quãng đường trung bình mỗi giờ của ô tô.', [
        ('Tìm quãng đường chặng đầu', 'Mỗi giờ ở chặng đầu đi được cùng một quãng đường.',
         'Nhân thời gian chặng đầu với quãng đường mỗi giờ.', f'{first_hours}*{first_rate}', 'km'),
        ('Tìm quãng đường chặng sau', 'Mỗi giờ ở chặng sau đi được cùng một quãng đường.',
         'Nhân thời gian chặng sau với quãng đường mỗi giờ.', f'{last_hours}*{last_rate}', 'km'),
        ('Tìm quãng đường trung bình mỗi giờ', 'Hai chặng có thể kéo dài khác nhau.',
         'Cộng quãng đường hai chặng rồi chia cho tổng thời gian.', f'({{s0}}+{{s1}})/({first_hours}+{last_hours})', 'km'),
    ])


def _find_unknown(text, options):
    from app.tutoring.lesson import calculate_exact

    match = re.fullmatch(
        r'(?:tim ([xy])(?:,? biet)?\s*:\s*)?([xy\d ,.()+×*/:−–÷-]+)\s*=\s*'
        r'([\d ,.()+×*/:−–÷-]+?)(?:\.\s*gia tri cua ([xy]) la\s*:)?\.?', text)
    if not match:
        return None
    variable, left, right, requested = match.groups()
    names = set(re.findall('[xy]', left))
    if len(names) != 1:
        return None
    name = names.pop()
    if any(item not in (None, name) for item in (variable, requested)):
        return None
    notation = str.maketrans({',': '.', '×': '*', ':': '/', '÷': '/', '−': '-', '–': '-'})
    left, right = (item.translate(notation).strip() for item in (left, right))
    if len(left) + len(right) > 120:
        return None
    tree = ast.parse(left, mode='eval').body

    def has_unknown(node):
        return any(isinstance(term, ast.Name) and term.id == name for term in ast.walk(node))

    def known(node):
        return ast.get_source_segment(left, node)

    def isolate(node, target):
        if isinstance(node, ast.Name) and node.id == name:
            return target
        if not isinstance(node, ast.BinOp):
            return None
        l_unknown, r_unknown = has_unknown(node.left), has_unknown(node.right)
        if l_unknown == r_unknown:
            return None
        a, b = known(node.left), known(node.right)
        if isinstance(node.op, ast.Add):
            return isolate(node.left if l_unknown else node.right, f'({target})-({b if l_unknown else a})')
        if isinstance(node.op, ast.Sub):
            return isolate(node.left, f'({target})+({b})') if l_unknown else isolate(node.right, f'({a})-({target})')
        if isinstance(node.op, ast.Mult):
            return isolate(node.left if l_unknown else node.right, f'({target})/({b if l_unknown else a})')
        if isinstance(node.op, ast.Div):
            return isolate(node.left, f'({target})*({b})') if l_unknown else isolate(node.right, f'({a})/({target})')
        return None

    if len(re.findall(name, left)) == 1:
        expression = isolate(tree, right)
        hint = 'Tính vế đã biết trước. Sau đó dùng phép tính ngược để tìm thành phần chưa biết.'
    else:
        term = rf'({name}(?:\s*\*\s*{_NUMBER})?)'
        if not re.fullmatch(rf'{term}(?:\s*\+\s*{term}){{1,5}}', left):
            return None
        factors = [term.split('*')[-1].strip() if '*' in term else '1' for term in left.split('+')]
        expression = f'({right})/({"+".join(factors)})'
        hint = 'Gom các số hạng cùng chứa số chưa biết. Chia vế phải cho tổng các hệ số.'
    if expression is None:
        return None
    value = calculate_exact(expression)
    if value < 0 or calculate_exact(left.replace(name, f'({value})')) != calculate_exact(right):
        return None
    return _result('Tìm số chưa biết', 'Hai vế của đẳng thức có cùng giá trị.', hint, expression, options)


def _percent_tasks(text, options):
    ratio = re.fullmatch(rf'ti so phan tram cua ({_NUMBER}) va ({_NUMBER}) la:', text)
    class_ratio = re.fullmatch(
        r'mot lop hoc co (\d{1,6}) hoc sinh, trong do co (\d{1,6}) hoc sinh nu\. '
        r'ti so phan tram cua so hoc sinh nu va so hoc sinh ca lop la:', text)
    wins = re.fullmatch(
        r'mot doi bong thi dau (\d{1,6}) tran, thang (\d{1,6}) tran\. ti so phan tram cac tran thang cua doi bong la:', text)
    if ratio or class_ratio or wins:
        part, total = _decimals(ratio.groups() if ratio else reversed((class_ratio or wins).groups()))
        if Fraction(total) <= 0 or (not ratio and Fraction(part) > Fraction(total)):
            return None
        return _result('Tính tỉ số phần trăm', 'So sánh lượng thứ nhất với lượng làm mốc.',
                       'Chia lượng thứ nhất cho lượng làm mốc rồi nhân với một trăm.', f'{part}/{total}*100', options, '%')
    principal = re.fullmatch(
        rf'gui tiet kiem ({_NUMBER}) dong voi lai suat ({_NUMBER})% mot thang thi sau mot thang nhan duoc bao nhieu tien lai\?', text)
    population = re.fullmatch(
        rf'lop ([a-z0-9]+) co (\d{{1,6}}) hoc sinh, trong do so hoc sinh gioi chiem ({_NUMBER})%\. '
        r'so hoc sinh gioi cua lop \1 la:', text)
    direct = re.fullmatch(rf'({_NUMBER})% cua ({_NUMBER})\s*(kg) la:', text)
    if principal:
        amount, rate = _decimals(principal.groups())
        unit = 'dong'
    elif population:
        amount, rate = _decimals(population.groups()[1:])
        if Fraction(rate) > 100 or (Fraction(amount) * Fraction(rate) / 100).denominator != 1:
            return None
        unit = 'hoc sinh'
    elif direct:
        rate, amount = _decimals(direct.groups()[:2])
        unit = direct[3]
    else:
        unknown = re.fullmatch(rf'tim ([xy]) biet:\s*({_NUMBER})% cua \1 la ({_NUMBER})\. gia tri cua \1 la:', text)
        if not unknown:
            return None
        rate, amount = _decimals(unknown.groups()[1:])
        if Fraction(rate) <= 0:
            return None
        return _result('Tìm lượng ban đầu', 'Đề cho giá trị của một phần tính theo phần trăm.',
                       'Chia lượng đã biết cho số phần trăm rồi nhân với một trăm.', f'{amount}/{rate}*100', options)
    return _result('Tính một phần theo phần trăm', 'Đề cho tỉ lệ và lượng dùng làm mốc.',
                   'Nhân lượng làm mốc với số phần trăm rồi chia cho một trăm.', f'{amount}*{rate}/100', options, unit)


def _special_arithmetic(text, options):
    oil = re.fullmatch(
        rf'can thu nhat dung ({_NUMBER}) l dau, can thu hai dung nhieu hon can thu nhat ({_NUMBER}) l dau\. '
        r'ca hai can dung tat ca bao nhieu l dau\?', text)
    if oil:
        amount, extra = _decimals(oil.groups())
        return _result('Tính tổng lượng dầu', 'Can thứ hai chứa lượng của can thứ nhất cộng thêm phần chênh lệch.',
                       'Tìm lượng dầu của can thứ hai rồi cộng với can thứ nhất.', f'{amount}+({amount}+{extra})', options, 'l')
    shift = re.fullmatch(
        rf'khi chuyen dau phay cua mot so thap phan ([a-z]) sang ben phai mot chu so thi so do tang them '
        rf'({_NUMBER}) don vi\. tim so thap phan \1[.?]?', text)
    if shift and not options:
        difference = shift[2].replace(',', '.')
        return _result('Tìm số thập phân ban đầu', 'Dịch dấu phẩy sang phải một hàng làm số đó gấp mười lần.',
                       'Phần tăng là chín lần số ban đầu. Chia phần tăng cho chín.', f'{difference}/(10-1)', [])
    factoring = re.fullmatch(
        rf'(?:[a-z]\s*=\s*)?({_NUMBER})\s*[×*]\s*({_NUMBER})\s*\+\s*\1\s*[×*]\s*({_NUMBER})(\s*\+\s*\1)?', text)
    if factoring:
        factor, first, second = _decimals(factoring.groups()[:3])
        terms = f'{first}+{second}' + ('+1' if factoring[4] else '')
        return _result('Tính bằng cách đặt thừa số chung', 'Các số hạng có cùng thừa số.',
                       'Giữ thừa số chung, cộng các thừa số còn lại rồi nhân.', f'{factor}*({terms})', options)
    series = re.fullmatch(
        rf'tinh tong:\s*[a-z]\s*=\s*({_NUMBER})\s*\+\s*({_NUMBER})\s*\+\s*({_NUMBER})\s*\+\s*'
        rf'(?:\.{{3}}|…)\s*\+\s*({_NUMBER})\s*\+\s*({_NUMBER})', text)
    if series and not options:
        first, second, third, previous, last = _decimals(series.groups())
        a, b, c, y, z = map(Fraction, (first, second, third, previous, last))
        if not 0 <= a < b < c < y < z or b-a != c-b or b-a != z-y or ((z-a)/(b-a)).denominator != 1:
            return None
        return _result('Tính tổng dãy cách đều', 'Hiệu giữa hai số liền nhau luôn bằng nhau.',
                       'Tính số số hạng bằng cách chia khoảng từ số đầu đến số cuối cho bước rồi cộng một. Nhân với trung bình cộng của hai đầu.',
                       f'(({last}-{first})/({second}-{first})+1)*({first}+{last})/2', [])


def verified_plan(text, options):
    text = normalized_units(text)
    return (_proportional(text, options) or _find_unknown(text, options) or _percent_tasks(text, options)
            or _special_arithmetic(text, options) or (None if options else _remaining_sales(text) or _average_travel(text)))
