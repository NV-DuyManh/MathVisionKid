"""Exact lesson plans for fully stated rates, measurements and geometry."""
import re
from fractions import Fraction

from app.tutoring.choice_source import numeric_notation
from app.tutoring.math_knowledge import normalized_currency, normalized_units, quantity_unit
from app.tutoring.short_math import _NUMBER, _measurement_expression, _word_problem_plan


def _values(match):
    return tuple(value.replace(',', '.') for value in match.groups())

def _measurement_sum(text):
    target = r'(?P<unit>(?:km|hm|dam|m|dm|cm|mm)[²³]|l|dl|cl|ml|kg|g|tan|ta|gio|phut|giay)'
    query = re.fullmatch(rf'tinh\s*:?\s*(?P<sum>.+?)[.,]\s*viet ket qua theo (?:don vi )?{target}[.?]?', text)
    if query is None:
        query = re.fullmatch(
            rf'(?:viet|dien) so thich hop vao cho (?:cham|trong)[.:]?\s*(?:[a-h][.)]\s*)?'
            rf'(?P<sum>.+?)\s*=\s*(?:\.{{2,}}|…+|\?)\s*{target}[.?]?', text)
    if query is None:
        return None
    unit = query['unit']
    terms = query['sum'].split('+')
    if len(terms) != 2:
        return None
    expressions = [_measurement_expression(term, unit) for term in terms]
    if any(expression is None for expression in expressions):
        return None
    unit_label = 'lít' if unit == 'l' else unit
    rows = []
    operands = []
    for index, expression in enumerate(expressions):
        if '+' in expression or '*' in expression or '/' in expression:
            operands.append(f'{{s{len(rows)}}}')
            order = ('thứ nhất', 'thứ hai')[index]
            rows.append((f'Đổi số đo {order}', 'Hai số đo cần cùng đơn vị trước khi cộng.',
                         'Đổi từng phần theo đơn vị cần tìm, rồi cộng các phần.', expression, unit_label))
        else:
            operands.append(expression)
    rows.append(('Cộng các số đo', 'Hai số đo đã có cùng đơn vị.',
                 'Cộng hai số đã đổi và giữ đơn vị đề yêu cầu.', '+'.join(operands), unit_label))
    return _word_problem_plan('Cộng số đo', 'Đổi hai số đo về cùng đơn vị rồi cộng.', rows)


def _rectangular_tank(text):
    n = _NUMBER
    tank = r'(?:mot )?be(?: nuoc| ca)? (?:hinh hop )?chu nhat(?: co (?:kich thuoc trong long|kich thuoc long|kich thuoc|chieu))?'
    shorter = re.fullmatch(
        rf'{tank} dai ({n}) m, (?:chieu )?rong kem chieu dai ({n}) m va cao ({n}) m\. '
        r'(?:be day chua duoc bao nhieu l nuoc|hoi be (?:do )?chua duoc nhieu nhat bao nhieu l nuoc)\s*\?', text)
    if shorter:
        length, difference, height = _values(shorter)
        if not 0 < Fraction(difference) < Fraction(length) or Fraction(height) <= 0:
            return None
        return _word_problem_plan('Dung tích bể nước', 'Tìm thể tích của bể đầy theo lít.', [
            ('Tìm chiều rộng', 'Chiều rộng kém chiều dài một đoạn đã biết.',
             'Lấy chiều dài trừ phần chênh lệch.', f'{length}-{difference}', 'm'),
            ('Tìm thể tích bể', 'Nước đầy đến chiều cao của bể.',
             'Nhân chiều dài, chiều rộng và chiều cao.', f'{length}*{{s0}}*{height}', 'm³'),
            ('Đổi thể tích sang lít', 'Đề hỏi dung tích theo lít.',
             'Đổi từ mét khối ra lít.', '{s1}*1000', 'lít'),
        ])
    size = rf'{tank} dai ({n}) m, (?:chieu )?rong ({n}) m(?:,| va) cao ({n}) m\. '
    water = re.fullmatch(
        size + rf'(?:hoi )?can bao nhieu l nuoc de (?:muc|luong) nuoc (?:trong be )?cao ({n}) m\s*\?', text)
    bucket = re.fullmatch(
        size + rf'(?:be (?:dang )?rong\. )?moi ganh (?:nuoc )?do duoc ({n}) l(?: nuoc)?\. '
        r'(?:hoi )?can bao nhieu ganh (?:nuoc )?de (?:do )?day be\s*\?', text)
    if not (water or bucket):
        return None
    length, width, height, amount = _values(water or bucket)
    if min(map(Fraction, (length, width, height, amount))) <= 0:
        return None
    if water and Fraction(amount) > Fraction(height):
        return None
    if bucket and (Fraction(length) * Fraction(width) * Fraction(height) * 1000 / Fraction(amount)).denominator != 1:
        return None
    depth = amount if water else height
    rows = [
        ('Tìm thể tích phần nước', 'Thể tích phần nước dùng chiều cao của nước trong bể.',
         'Nhân chiều dài, chiều rộng và chiều cao phần có nước.', f'{length}*{width}*{depth}', 'm³'),
        ('Đổi thể tích sang lít', 'Dung tích nước được tính theo lít.',
         'Đổi từ mét khối ra lít.', '{s0}*1000', 'lít'),
    ]
    if bucket:
        rows.append(('Tìm số gánh nước', 'Mỗi gánh có cùng số lít nước.',
                     'Chia dung tích của bể cho lượng nước của mỗi gánh.', f'{{s1}}/{amount}', 'gánh'))
    return _word_problem_plan('Tính lượng nước trong bể', 'Dùng kích thước lòng bể và dữ kiện về lượng nước.', rows)


def _open_tank_measurements(text):
    n = _NUMBER
    match = re.fullmatch(
        rf'(?:mot )?be(?: nuoc)? (?:dang )?hinh hop chu nhat (?:khong co nap, )?'
        rf'(?:co chieu )?dai (?P<length>{n})\s*m, (?:chieu )?rong (?P<width>{n})\s*m'
        rf'(?:,| va) (?:chieu )?cao (?P<height>{n})\s*m\.?\s*(?:\(be khong co nap(?: day)?\)\.?\s*)?'
        r'a[.)]\s*tinh dien tich xung quanh va dien tich toan phan cua be(?: nuoc hinh hop chu nhat do)?\. '
        r'b[.)]\s*be(?: do)? chua(?: duoc)? (?:toi da|nhieu nhat) bao nhieu l(?: nuoc)?\?\s*'
        r'(?:\(1\s*dm³\s*=\s*1\s*l\)\.?\s*)?'
        rf'c[.)]\s*(?:neu co|trong be dang co) (?P<water>{n})\s*m³ nuoc'
        r'(?: thi muc nuoc cao bao nhieu m\?|\. tinh chieu cao cua muc nuoc trong be[.?])', text)
    if not match or not re.search(r'\bkhong co nap\b', text):
        return None
    length, width, height, water = _values(match)
    a, b, h, amount = map(Fraction, (length, width, height, water))
    if min(a, b, h) <= 0 or not 0 <= amount <= a * b * h:
        return None
    return _word_problem_plan('Diện tích và dung tích bể không nắp', 'Tính diện tích, sức chứa và chiều cao mực nước.', [
        ('Tìm diện tích xung quanh', 'Bể có bốn mặt bên.',
         'Nhân chu vi đáy với chiều cao.', f'({length}+{width})*2*{height}', 'm²'),
        ('Tìm diện tích đáy', 'Đáy có dạng hình chữ nhật.',
         'Nhân chiều dài với chiều rộng.', f'{length}*{width}', 'm²'),
        ('Tìm diện tích toàn phần', 'Bể không có nắp nên chỉ có một mặt đáy.',
         'Cộng diện tích xung quanh với diện tích một mặt đáy.', '{s0}+{s1}', 'm²'),
        ('Tìm thể tích bể', 'Thể tích được tính theo kích thước lòng bể.',
         'Nhân diện tích đáy với chiều cao.', f'{length}*{width}*{height}', 'm³'),
        ('Đổi sức chứa sang lít', 'Ý này hỏi sức chứa theo lít.',
         'Đổi từ mét khối sang lít.', '{s3}*1000', 'lít'),
        ('Tìm chiều cao mực nước', 'Lượng nước đang có chiếm một phần thể tích bể.',
         'Chia thể tích nước đang có cho diện tích đáy.', f'{water}/{{s1}}', 'm'),
    ], final_steps=(0, 2, 4, 5))


def _cuboid_height(text):
    match = re.fullmatch(
        rf'(?:mot )?hinh hop chu nhat co the tich ({_NUMBER}) m³, (?:chieu )?dai ({_NUMBER}) m, '
        rf'(?:chieu )?rong ({_NUMBER}) m\. (?:hoi |tinh )chieu cao (?:cua hinh )?(?:theo|bang) cm[.?]?', text)
    if not match or min(Fraction(value) for value in _values(match)) <= 0:
        return None
    volume, length, width = _values(match)
    return _word_problem_plan('Chiều cao hình hộp chữ nhật', 'Tìm chiều cao theo xăng-ti-mét.', [
        ('Tìm diện tích đáy', 'Đáy hình hộp là hình chữ nhật.',
         'Nhân chiều dài với chiều rộng.', f'{length}*{width}', 'm²'),
        ('Tìm chiều cao', 'Thể tích bằng diện tích đáy nhân chiều cao.',
         'Chia thể tích cho diện tích đáy.', f'{volume}/{{s0}}', 'm'),
        ('Đổi chiều cao sang xăng-ti-mét', 'Đề yêu cầu chiều cao theo xăng-ti-mét.',
         'Đổi số mét vừa tìm sang xăng-ti-mét.', '{s1}*100', 'cm'),
    ])


def _related_geometry(text):
    n = _NUMBER
    trapezoid = re.fullmatch(
        rf'(?:mot )?(?:manh dat|thua ruong|hinh) (?:dang )?hinh thang co (?:do dai )?day lon ({n}) m, '
        rf'day lon gap ({n}) lan day be\.?(?:,| va)? chieu cao bang ({n}) lan day lon\. '
        r'tinh dien tich (?:manh dat|thua ruong|hinh thang)(?: do)?[.?]?', text)
    if trapezoid:
        base, factor, height_ratio = _values(trapezoid)
        if min(Fraction(base), Fraction(height_ratio)) <= 0 or Fraction(factor) <= 1:
            return None
        return _word_problem_plan('Diện tích hình thang', 'Tìm hai đáy và chiều cao để tính diện tích.', [
            ('Tìm đáy bé', 'Đáy lớn gấp đáy bé một số lần đã biết.',
             'Chia đáy lớn cho số lần gấp.', f'{base}/{factor}', 'm'),
            ('Tìm chiều cao', 'Chiều cao được cho theo một phần của đáy lớn.',
             'Nhân đáy lớn với tỉ lệ đã cho.', f'{base}*{height_ratio}', 'm'),
            ('Tìm diện tích hình thang', 'Dùng hai đáy và chiều cao.',
             'Lấy tổng hai đáy nhân chiều cao rồi chia hai.', f'({base}+{{s0}})*{{s1}}/2', 'm²'),
        ])
    triangle = re.fullmatch(
        rf'(?:cho )?(?:hinh )?tam giac (?P<a>[a-z])(?P<b>[a-z])(?P<c>[a-z]) co dien tich (?P<area>{n}) '
        rf'(?P<unit>m|dm|cm|mm)² va chieu cao (?P=a)(?P<foot>[a-z])\s*=\s*(?P<height>{n}) (?P=unit)\. '
        r'tinh (?:do dai )?(?:day|doan thang) (?P=b)(?P=c)[.?]?', text)
    if triangle and len({triangle[key] for key in ('a', 'b', 'c')}) == 3 and triangle['a'] != triangle['foot']:
        area, height = (triangle[key].replace(',', '.') for key in ('area', 'height'))
        if min(Fraction(area), Fraction(height)) <= 0:
            return None
        return _word_problem_plan('Tìm đáy tam giác', 'Tìm độ dài đáy ứng với chiều cao đã cho.', [
            ('Tìm chiều dài đáy', 'Diện tích bằng tích của đáy và chiều cao rồi chia hai.',
             'Nhân diện tích với hai rồi chia cho chiều cao.', f'{area}*2/{height}', triangle['unit']),
        ])


def _rectangle_harvest(text):
    n = _NUMBER
    match = re.fullmatch(
        rf'(?:mot )?thua ruong (?:dang )?hinh chu nhat (?:co )?chu vi ({n}) m, '
        rf'chieu rong (?:ngan hon|kem) chieu dai ({n}) m\. '
        rf'a[.)]\s*tinh dien tich(?: thua ruong)?[.?] b[.)]\s*(?:trung binh )?cu ({n}) m² '
        rf'(?:thu duoc|thu hoach duoc) ({n}) kg thoc\. (?:hoi )?'
        r'(?:ca ruong|thua ruong do|ca thua ruong) (?:thu duoc|thu hoach duoc) bao nhieu (ta|tan|kg) thoc\s*\?', text)
    if match is None:
        return None
    perimeter, difference, sample_area, yield_kg, unit = _values(match)
    if not 0 < Fraction(difference) < Fraction(perimeter) / 2 or min(Fraction(sample_area), Fraction(yield_kg)) <= 0:
        return None
    rows = [
        ('Tìm nửa chu vi', 'Nửa chu vi là tổng chiều dài và chiều rộng.',
         'Chia chu vi cho hai.', f'{perimeter}/2', 'm'),
        ('Tìm chiều dài', 'Đã biết tổng và hiệu của hai chiều.',
         'Lấy tổng cộng hiệu rồi chia hai để tìm số lớn.', f'({{s0}}+{difference})/2', 'm'),
        ('Tìm chiều rộng', 'Tổng hai chiều bằng nửa chu vi.',
         'Trừ chiều dài khỏi nửa chu vi.', '{s0}-{s1}', 'm'),
        ('Tìm diện tích ruộng', 'Thửa ruộng có dạng hình chữ nhật.',
         'Nhân chiều dài với chiều rộng.', '{s1}*{s2}', 'm²'),
        ('Tìm khối lượng thóc', 'Đề cho sản lượng theo một phần diện tích.',
         'Chia diện tích ruộng cho diện tích mẫu rồi nhân với sản lượng mẫu.', f'{{s3}}/{sample_area}*{yield_kg}', 'kg'),
    ]
    if unit != 'kg':
        factor = quantity_unit(unit)[1] / quantity_unit('kg')[1]
        rows.append(('Đổi khối lượng thóc', 'Đề yêu cầu đáp số theo đơn vị khác.',
                     'Đổi số ki-lô-gam vừa tìm sang đơn vị đề hỏi.', f'{{s4}}/{factor}', unit))
    return _word_problem_plan('Diện tích và sản lượng', 'Tính diện tích ruộng và khối lượng thóc thu được.',
                              rows, final_steps=(3, len(rows) - 1))


def _relative_motion(text):
    n = _NUMBER
    vehicle = r'(?:ca no|xe may|xe dap|o to|xe)'
    speed = r'km\s*/\s*(?:gio|h)'
    simultaneous = re.fullmatch(
        rf'hai (?P<vehicle>{vehicle}) (?:khoi hanh )?cung (?:mot )?luc (?:di )?nguoc chieu '
        rf'tren (?:doan song|quang duong|doan duong) a\s*[-–]?\s*b dai (?P<distance>{n}) km\. '
        rf'(?P=vehicle) a (?:di |co van toc )(?P<fast>{n}) {speed}, nhanh hon (?P=vehicle) b (?P<delta>{n}) {speed}\. '
        r'(?:hoi )?sau bao nhieu gio hai (?P=vehicle) gap nhau\s*\?', text)
    if simultaneous:
        distance, fast, delta = (simultaneous[k].replace(',', '.') for k in ('distance', 'fast', 'delta'))
        if Fraction(distance) <= 0 or not 0 < Fraction(delta) < Fraction(fast):
            return None
        return _word_problem_plan('Hai xe đi ngược chiều cùng lúc', 'Tính thời gian đi đến khi gặp nhau.', [
            ('Tìm vận tốc xe đi từ B', 'Xe đi từ B chậm hơn xe đi từ A.',
             'Lấy vận tốc lớn trừ phần chênh lệch.', f'{fast}-{delta}', 'km/giờ'),
            ('Tìm tổng vận tốc', 'Hai xe cùng làm khoảng cách giữa chúng giảm đi.',
             'Cộng hai vận tốc.', f'{fast}+{{s0}}', 'km/giờ'),
            ('Tìm thời gian gặp nhau', 'Hai xe cùng xuất phát và tiến về phía nhau.',
             'Chia cả đoạn đường cho tổng vận tốc.', f'{distance}/{{s1}}', 'giờ'),
        ])
    staggered = re.fullmatch(
        rf'(?:doan|doan duong|quang duong) a\s*[-–]?\s*b dai (?P<distance>{n}) km\. '
        rf'(?:mot )?(?P<first>{vehicle}) (?:di|khoi hanh) tu a (?:ve|den) b '
        rf'(?:voi(?: van toc)?|van toc) (?P<speed_a>{n}) {speed}\. sau (?P<delay>{n}) (?P<time>phut|gio),? '
        rf'(?:mot )?(?P<second>{vehicle}) (?:di|khoi hanh) tu b (?:ve|den) a '
        rf'(?:voi(?: van toc)?|van toc) (?P<speed_b>{n}) {speed}\. '
        r'hoi (?:tinh tu luc|ke tu khi) (?P=second) (?:chay|xuat phat) (?:sau )?bao lau hai xe gap nhau'
        r'(?:,? va|\? )\s*(?:diem|cho) gap(?: nhau)? cach (?P<origin>a|b) bao nhieu km\s*\?', text)
    if staggered is None:
        return None
    distance, first, second, delay = (staggered[k].replace(',', '.') for k in ('distance', 'speed_a', 'speed_b', 'delay'))
    before = Fraction(delay) / (60 if staggered['time'] == 'phut' else 1)
    if min(Fraction(first), Fraction(second), before) <= 0 or Fraction(distance) <= Fraction(first) * before:
        return None
    rows = []
    duration = delay
    if staggered['time'] == 'phut':
        rows.append(('Đổi thời gian đi trước sang giờ', 'Hai vận tốc đều tính theo ki-lô-mét mỗi giờ.',
                     'Chia số phút cho sáu mươi để đổi sang giờ.', f'{delay}/60', 'giờ'))
        duration = '{s0}'
    start = len(rows)
    rows.extend([
        ('Tìm quãng đường xe đi trước', 'Chỉ xe từ A di chuyển trong thời gian đầu.',
         'Nhân vận tốc xe từ A với số giờ đi trước.', f'{first}*{duration}', 'km'),
        ('Tìm khoảng cách còn lại', 'Khi xe từ B xuất phát, xe từ A đã đi một đoạn.',
         'Lấy độ dài cả đoạn đường trừ quãng đường đã đi.', f'{distance}-{{s{start}}}', 'km'),
        ('Tìm tổng vận tốc', 'Hai xe chạy ngược chiều về phía nhau.',
         'Cộng hai vận tốc.', f'{first}+{second}', 'km/giờ'),
        ('Tìm thời gian từ lúc xe B xuất phát', 'Khoảng cách còn lại giảm theo tổng vận tốc.',
         'Chia khoảng cách còn lại cho tổng vận tốc.', f'{{s{start + 1}}}/{{s{start + 2}}}', 'giờ'),
    ])
    distance_from_b = f'{second}*{{s{start + 3}}}'
    origin = staggered['origin'].upper()
    expression = distance_from_b if origin == 'B' else f'{distance}-{distance_from_b}'
    rows.append((f'Tìm khoảng cách từ {origin} đến điểm gặp', 'Xe từ B bắt đầu ở đầu B.',
                 'Nhân vận tốc xe từ B với thời gian cùng đi.' if origin == 'B' else
                 'Tính đường xe từ B đã đi rồi trừ khỏi chiều dài cả đoạn đường.', expression, 'km'))
    return _word_problem_plan('Hai xe xuất phát lệch thời gian', 'Tìm thời gian cùng đi và vị trí gặp nhau.',
                              rows, final_steps=(len(rows) - 2, len(rows) - 1))


def _two_speeds(text):
    n = _NUMBER
    speed = r'km\s*/\s*(?:gio|h)'
    match = re.fullmatch(
        rf'(?:doan|quang duong) a\s*[-–]?\s*b dai (?P<distance>{n}) km\. '
        rf'o to tu a va xe may tu b khoi hanh cung (?:mot )?luc,? di ve phia nhau va gap sau (?P<hours>{n}) gio\. '
        rf'o to nhanh hon xe may (?P<difference>{n}) {speed}\. (?:hoi|tinh) van toc moi xe[.?]', text)
    if match is None:
        match = re.fullmatch(
            rf'cung mot luc,? (?:mot )?o to di tu (?:tinh )?a den (?:tinh )?b voi van toc lon hon '
            rf'van toc xe may di tu (?:tinh )?b den (?:tinh )?a la (?P<difference>{n})\s*{speed}\. '
            rf'sau (?P<hours>{n}) gio o to va xe may gap nhau\. '
            rf'khoang cach tu (?:tinh )?a den (?:tinh )?b la (?P<distance>{n})\s*km\. tinh van toc moi xe[.?]', text)
    if not match:
        return None
    distance, hours, difference = (match[key].replace(',', '.') for key in ('distance', 'hours', 'difference'))
    if Fraction(hours) <= 0 or not 0 < Fraction(difference) < Fraction(distance) / Fraction(hours):
        return None
    return _word_problem_plan('Vận tốc của hai xe', 'Tìm vận tốc ô tô và xe máy đi ngược chiều.', [
        ('Tìm tổng vận tốc', 'Hai xe đi về phía nhau trong cùng thời gian.',
         'Chia khoảng cách lúc xuất phát cho số giờ đã đi.', f'{distance}/{hours}', 'km/giờ'),
        ('Tìm vận tốc ô tô', 'Ô tô có vận tốc lớn hơn.',
         'Cộng phần hơn vào tổng vận tốc rồi chia hai.', f'({{s0}}+{difference})/2', 'km/giờ'),
        ('Tìm vận tốc xe máy', 'Xe máy đi chậm hơn ô tô.',
         'Lấy vận tốc ô tô trừ phần chênh lệch.', f'{{s1}}-{difference}', 'km/giờ'),
    ], final_steps=(1, 2))


def _percent_from_part(text):
    n = _NUMBER
    classroom = re.fullmatch(
        rf'lop(?: [1-9][a-z]?[1-9]?)? co (\d{{1,6}}) hoc sinh (?P<group>nu|nam)'
        rf'(?:, |\. so hoc sinh (?P=group) )chiem ({n})% (?:tong )?so hoc sinh (?:ca lop|cua lop(?: do)?)\. '
        r'(?:vay )?hoi lop(?: do)? co (?:tat ca )?bao nhieu hoc sinh\s*\?', text)
    if classroom:
        part, _, rate = _values(classroom)
        if not 0 < Fraction(rate) <= 100 or not Fraction(part) or (Fraction(part) * 100 / Fraction(rate)).denominator != 1:
            return None
        return _word_problem_plan('Sĩ số lớp học', 'Tìm sĩ số từ số học sinh của một nhóm và tỉ lệ.',
            [('Tìm tổng số học sinh', 'Số học sinh đã cho tương ứng với một phần của cả lớp.',
              'Chia số học sinh đã cho cho tỉ lệ rồi nhân với một trăm.', f'{part}/{rate}*100', 'học sinh')])
    warehouse = re.fullmatch(
        rf'kho thu nhat co ({n}) (tan|ta|kg) thoc(?:, bang |\. so thoc cua kho thu nhat bang )({n})% '
        r'(?:luong|so) thoc (?:o|cua) kho thu hai\. (?:hoi |vay )?hai kho co (?:tat ca|tong cong) bao nhieu kg thoc[.?]?', text)
    if warehouse:
        part, unit, rate = _values(warehouse)
        if min(Fraction(part), Fraction(rate)) <= 0:
            return None
        rows = []
        if unit != 'kg':
            factor = quantity_unit(unit)[1] / quantity_unit('kg')[1]
            rows.append(('Đổi lượng thóc sang ki-lô-gam', 'Đề hỏi tổng theo ki-lô-gam.',
                         'Đổi lượng thóc kho thứ nhất sang ki-lô-gam.', f'{part}*{factor}', 'kg'))
            part = '{s0}'
        second = len(rows)
        rows.extend([
            ('Tìm lượng thóc kho thứ hai', 'Lượng thóc kho thứ nhất ứng với tỉ lệ so với kho thứ hai.',
             'Chia lượng thóc kho thứ nhất cho tỉ lệ phần trăm, rồi nhân một trăm.', f'{part}/{rate}*100', 'kg'),
            ('Tìm tổng lượng thóc', 'Đề hỏi số thóc của cả hai kho.',
             'Cộng hai lượng thóc cùng đơn vị.', f'{part}+{{s{second}}}', 'kg'),
        ])
        return _word_problem_plan('Lượng thóc hai kho', 'Tính từng kho và tổng số ki-lô-gam thóc.', rows)


def _price_change(text):
    n = _NUMBER
    text = normalized_currency(text)
    repeated = re.fullmatch(
        rf'(?:mot )?(?P<item>quyen sach|chiec ao|mon hang) (?:co )?gia (?:ban dau |ban )?(?P<price>{n}) dong\. '
        rf'moi lan giam (?P<rate>{n})% so voi gia (?:ngay )?truoc do, giam (?:hai|2) lan lien tiep\. '
        r'(?:hoi )?sau (?:hai|2) lan(?: giam)?,? gia ban (?:con )?la bao nhieu dong\s*\?', text)
    if repeated:
        price, rate = (repeated[k].replace(',', '.') for k in ('price', 'rate'))
        if Fraction(price) <= 0 or not 0 < Fraction(rate) < 100:
            return None
        keep = f'(100-{rate})/100'
        return _word_problem_plan('Giảm giá hai lần', 'Tính giá bán sau hai lần giảm liên tiếp.', [
            ('Tìm giá sau lần giảm đầu', 'Lần đầu tính trên giá ban đầu.',
             'Lấy giá ban đầu nhân với phần trăm còn lại.', f'{price}*{keep}', 'đồng'),
            ('Tìm giá sau lần giảm thứ hai', 'Lần tiếp theo tính trên giá đã giảm lần đầu.',
             'Nhân giá sau lần đầu với phần trăm còn lại.', f'{{s0}}*{keep}', 'đồng'),
        ])
    discount = re.fullmatch(
        rf'(?:mot )?(?P<item>quyen sach|chiec ao|mon hang) (?:co )?gia (?:ban )?ban dau (?P<base>{n}) dong, '
        rf'sau khi giam gia con (?P<sale>{n}) dong\. hoi gia (?P=item) (?:da )?giam bao nhieu phan tram'
        r'(?: so voi gia ban dau)?\s*\?', text)
    if discount:
        before, after = (discount[k].replace(',', '.') for k in ('base', 'sale'))
        if not 0 < Fraction(after) < Fraction(before):
            return None
        return _word_problem_plan('Phần trăm giảm giá', 'Tính số phần trăm giảm so với giá ban đầu.', [
            ('Tìm số tiền đã giảm', 'Giá ban đầu lớn hơn giá sau giảm.',
             'Lấy giá ban đầu trừ giá sau giảm.', f'{before}-{after}', 'đồng'),
            ('Tìm tỉ số phần trăm giảm giá', 'Giá ban đầu là mốc so sánh.',
             'Chia số tiền giảm cho giá ban đầu rồi đổi sang phần trăm.', f'{{s0}}/{before}*100', '%'),
        ])


def _cost_from_sale(text):
    n = _NUMBER
    text = normalized_currency(text)
    item = r'(?:chiec |cai )?(?:xe dap|xe may|quat|ao|mon hang|tivi|ti vi)'
    sale = rf'(?P<amount>{n})\s* dong'
    rate = rf'(?P<rate>{n})\s*(?:%|phan tram)\s*(?:so voi )?(?P<basis>gia ban|gia von|tien von)'
    goal = rf'(?:hoi |tinh )gia von (?:cua )?(?:{item})(?: do)?(?: la bao nhieu(?: dong)?)?[.?]'
    match = re.fullmatch(rf'(?:mot )?{item} ban (?:duoc |voi gia ){sale}\. tien lai (?:chiem|bang) {rate}\. {goal}', text)
    if match is None:
        match = re.fullmatch(rf'ban (?:mot )?{item} voi gia {sale} thi (?:duoc )?lai {rate}\. {goal}', text)
    if not match:
        return None
    price, percent = (match[key].replace(',', '.') for key in ('amount', 'rate'))
    if Fraction(price) <= 0 or Fraction(percent) <= 0:
        return None
    if match['basis'] != 'gia ban':
        return _word_problem_plan('Giá vốn theo tiền lãi', 'Tính giá vốn từ giá bán và phần trăm lãi theo vốn.', [
            ('Tìm giá vốn', 'Giá bán gồm tiền vốn và tiền lãi tính theo vốn.',
             'Chia giá bán cho tỉ lệ của giá bán so với giá vốn.', f'{price}*100/(100+{percent})', 'đồng'),
        ])
    if Fraction(percent) >= 100:
        return None
    return _word_problem_plan('Giá vốn khi lãi theo giá bán', 'Tính giá vốn bằng giá bán trừ tiền lãi.', [
        ('Tìm số tiền lãi', 'Tiền lãi tính theo giá bán.',
         'Nhân giá bán với số phần trăm lãi rồi chia một trăm.', f'{price}*{percent}/100', 'đồng'),
        ('Tìm giá vốn', 'Giá bán bao gồm giá vốn và tiền lãi.',
         'Lấy giá bán trừ tiền lãi vừa tính.', f'{price}-{{s0}}', 'đồng'),
    ])


def _three_shares(text):
    match = re.fullmatch(
        rf'(?P<first>[a-z]+) co (?P<a>{_NUMBER})% va (?P<second>[a-z]+) co (?P<b>{_NUMBER})% '
        r'tong so que tinh cua ba ban\. (?P<third>[a-z]+) co so con lai va nhieu hon '
        rf'(?P=first) (?P<delta>{_NUMBER}) que(?: tinh)?\. tinh so que(?: tinh)? cua (?P=third)[.?]?', text)
    if not match or len({match[name] for name in ('first', 'second', 'third')}) != 3:
        return None
    first, second, difference = (match[k].replace(',', '.') for k in ('a', 'b', 'delta'))
    a, b, delta = map(Fraction, (first, second, difference))
    share = 100 - a - b
    if min(a, b, delta) <= 0 or share <= a:
        return None
    whole = delta * 100 / (share - a)
    if any((whole * rate / 100).denominator != 1 for rate in (a, b, share)):
        return None
    return _word_problem_plan('Số que tính của ba bạn', 'Tìm số que tính của bạn có phần còn lại.', [
        ('Tìm phần trăm của bạn thứ ba', 'Cả ba phần cộng lại thành một trăm phần trăm.',
         'Trừ hai phần đã biết khỏi tổng.', f'100-{first}-{second}', '%'),
        ('Tìm chênh lệch phần trăm', 'Đề so sánh bạn có phần còn lại với bạn đầu tiên.',
         'Lấy phần trăm vừa tìm trừ phần trăm của bạn đầu tiên.', f'{{s0}}-{first}', '%'),
        ('Tìm tổng số que tính', 'Số que nhiều hơn ứng với chênh lệch phần trăm.',
         'Chia số que chênh lệch cho tỉ lệ, rồi nhân một trăm.', f'{difference}/{{s1}}*100', 'que'),
        ('Tìm số que tính của bạn thứ ba', 'Đã biết tổng số que và phần trăm của bạn cần tìm.',
         'Nhân tổng số que với số phần trăm rồi chia một trăm.', '{s2}*{s0}/100', 'que'),
    ])


def verified_plan(problem):
    """Recognize one complete exercise or return control to the reviewed path."""
    if len(problem) > 4000 or '[?]' in problem or '\ufffd' in problem:
        return None
    text = normalized_units(' '.join(numeric_notation(problem).split()))
    text = re.sub(r'^(?:(?:cau|bai)\s+\d+\s*[.):]\s*)?(?:[a-h][.)]\s+)?', '', text)
    for solve in (_measurement_sum, _rectangular_tank, _open_tank_measurements, _cuboid_height, _related_geometry,
                  _rectangle_harvest, _relative_motion, _two_speeds, _percent_from_part,
                  _price_change, _cost_from_sale, _three_shares):
        if plan := solve(text):
            return plan
    return None
