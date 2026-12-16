"""Exact lesson plans for fully stated rates, measurements and geometry."""
import re
from fractions import Fraction

from app.tutoring.choice_source import numeric_notation
from app.tutoring.math_knowledge import normalized_currency, normalized_units, quantity_unit
from app.tutoring.short_math import _KM_PER_HOUR, _NUMBER, _measurement_expression, _word_problem_plan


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
    trapezoid_height = re.fullmatch(
        rf'(?:mot )?hinh thang(?: [a-z]{{4}})? co dien tich ({n})\s*(m|dm|cm|mm)²'
        rf'(?:,| va) day be(?: [a-z]{{2}})? (?:dai |ab = )?({n})\s*\2\. '
        r'day lon(?: [a-z]{2})? gap (?:doi|hai lan|2 lan) day be\. '
        r'(?:tinh|tim) chieu cao(?: cua)? hinh thang(?: do)?[.?]', text)
    if trapezoid_height:
        area, unit, small = _values(trapezoid_height)
        if min(Fraction(area), Fraction(small)) <= 0:
            return None
        return _word_problem_plan('Chiều cao hình thang', 'Tìm chiều cao từ diện tích và hai đáy.', [
            ('Tìm đáy lớn', 'Đáy lớn gấp đôi đáy bé.', 'Nhân độ dài đáy bé với hai.', f'{small}*2', unit),
            ('Tìm tổng hai đáy', 'Công thức diện tích dùng tổng độ dài hai đáy.',
             'Cộng độ dài hai đáy.', f'{small}+{{s0}}', unit),
            ('Tìm chiều cao', 'Diện tích bằng tổng hai đáy nhân chiều cao rồi chia hai.',
             'Nhân diện tích với hai rồi chia cho tổng hai đáy.', f'{area}*2/{{s1}}', unit),
        ])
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


def _hours_expression(text):
    expression = _measurement_expression(text, 'gio')
    return expression.removeprefix('0+') if expression else None


def _single_traveller(text):
    n = _NUMBER
    distance = re.fullmatch(
        rf'(?P<subject>(?:chi|anh|ban|bac|co|chu) [a-z]+) (?:dap xe|di xe dap|di xe may) voi van toc '
        rf'(?P<speed>{n})\s*km\s*/\s*(?:gio|h) trong (?P<duration>\d{{1,3}} gio (?:[0-5]?\d) phut)\. '
        r'(?:hoi )?(?P=subject) di duoc bao nhieu km[.?]', text)
    if distance:
        duration = _hours_expression(distance['duration'])
        speed = distance['speed'].replace(',', '.')
        if duration is None or Fraction(speed) <= 0:
            return None
        return _word_problem_plan('Quãng đường đi được', 'Đổi thời gian sang giờ rồi tính quãng đường.', [
            ('Đổi thời gian sang giờ', 'Vận tốc đang tính theo ki-lô-mét mỗi giờ.',
             'Chia số phút cho sáu mươi rồi cộng số giờ.', duration, 'giờ'),
            ('Tính quãng đường', 'Quãng đường bằng vận tốc nhân thời gian đi.',
             'Nhân vận tốc với thời gian đã đổi.', f'{speed}*{{s0}}', 'km'),
        ])
    clock = r'(?:[01]?\d|2[0-3]) gio(?: [0-5]?\d phut)?'
    journey = re.fullmatch(
        rf'(?:mot )?o to (?:roi|di tu) a luc (?P<start>{clock}),? (?:va )?den b luc (?P<arrival>{clock})'
        rf'(?: va nghi doc duong |\. doc duong o to nghi (?:trong )?)'
        rf'(?P<rest>\d{{1,3}} (?:gio(?: [0-5]?\d phut)?|phut))[.,] '
        rf'(?:(?:a cach b|biet quang duong ab dai) (?P<distance>{n}) km\. tinh van toc luc xe chay|'
        rf'hay tinh van toc cua o to, biet quang duong ab dai (?P<distance_last>{n}) km)[.?]', text)
    if journey:
        start, arrival, rest = (_hours_expression(journey[key]) for key in ('start', 'arrival', 'rest'))
        distance_km = (journey['distance'] or journey['distance_last']).replace(',', '.')
        from app.tutoring.lesson import calculate_exact
        if (Fraction(distance_km) <= 0 or not all((start, arrival, rest))
                or calculate_exact(f'({arrival})-({start})-({rest})') <= 0):
            return None
        return _word_problem_plan('Vận tốc có thời gian nghỉ', 'Tính thời gian xe chạy rồi tìm vận tốc.', [
            ('Tính tổng thời gian', 'Thời gian từ lúc đi đến lúc đến có cả giờ nghỉ.',
             'Lấy thời điểm đến trừ thời điểm đi.', f'({arrival})-({start})', 'giờ'),
            ('Tính thời gian xe chạy', 'Xe đứng yên trong thời gian nghỉ.',
             'Trừ thời gian nghỉ khỏi tổng thời gian.', f'{{s0}}-({rest})', 'giờ'),
            ('Tính vận tốc', 'Vận tốc tính theo thời gian xe thực sự chạy.',
             'Chia quãng đường cho thời gian xe chạy.', f'{distance_km}/{{s1}}', 'km/giờ'),
        ])


def _catch_up_from_clocks(text):
    clock = r'(?:[01]?\d|2[0-3]) gio(?: [0-5]?\d phut)?'
    match = re.fullmatch(
        rf'luc (?P<early>{clock}),? (?:mot )?nguoi di xe dap tu a(?: den b)? voi van toc (?P<slow>{_NUMBER}) km\s*/\s*(?:gio|h)\. '
        rf'(?:luc|den) (?P<late>{clock}),? (?:mot )?(?:nguoi di )?xe may '
        r'(?:cung xuat phat tu a, di cung chieu voi van toc|tu a duoi theo nguoi di xe dap voi van toc) '
        rf'(?P<fast>{_NUMBER}) km\s*/\s*(?:gio|h)\. '
        r'(?:sau bao nhieu gio ke tu luc xuat phat, xe may duoi kip xe dap|hoi sau bao lau thi hai nguoi gap nhau)\s*\?', text)
    if not match:
        return None
    early, late = (_hours_expression(match[key]) for key in ('early', 'late'))
    slow, fast = (match[key].replace(',', '.') for key in ('slow', 'fast'))
    from app.tutoring.lesson import calculate_exact
    if not early or not late or calculate_exact(late) <= calculate_exact(early) or not 0 < Fraction(slow) < Fraction(fast):
        return None
    return _word_problem_plan('Đuổi kịp xe đi trước', 'Tìm số giờ xe máy đi đến khi đuổi kịp xe đạp.', [
        ('Tìm thời gian đi trước', 'Xe đạp khởi hành sớm hơn xe máy.',
         'Lấy thời điểm xe máy đi trừ thời điểm xe đạp đi.', f'({late})-({early})', 'giờ'),
        ('Tìm quãng đường đi trước', 'Trong thời gian đầu chỉ xe đạp di chuyển.',
         'Nhân thời gian đi trước với vận tốc xe đạp.', f'{slow}*{{s0}}', 'km'),
        ('Tìm hiệu vận tốc', 'Hai xe xuất phát từ cùng một điểm và đi cùng chiều.',
         'Lấy vận tốc xe máy trừ vận tốc xe đạp.', f'{fast}-{slow}', 'km/giờ'),
        ('Tìm thời gian đuổi kịp', 'Xe máy thu hẹp khoảng cách theo hiệu hai vận tốc.',
         'Chia quãng đường đi trước cho hiệu vận tốc.', '{s1}/{s2}', 'giờ'),
    ])


def _equal_containers(text, *, subtract_sold=False):
    match = re.fullmatch(
        rf'co ([1-9]\d{{0,5}}) can (?:giong nhau chua tong cong|dau nhu nhau dung tat ca la) ({_NUMBER}) l dau\. '
        r'(?:da ban|nguoi ta dem ban di) (\d{1,6}) can(?: dau)?\. hoi con(?: lai)? bao nhieu l dau\s*\?', text)
    if not match:
        return None
    count, volume, sold = _values(match)
    if not 0 <= int(sold) <= int(count) or Fraction(volume) <= 0:
        return None
    per_container = ('Tìm lượng dầu mỗi can', 'Các can chứa cùng lượng dầu.',
                     'Chia tổng số lít cho số can ban đầu.', f'{volume}/{count}', 'lít')
    if subtract_sold:
        return _word_problem_plan('Lượng dầu còn lại', 'Trừ phần đã bán khỏi lượng dầu ban đầu.', [
            per_container,
            ('Tìm lượng dầu đã bán', 'Số can đã bán được ghi trong đề.',
             'Nhân số can đã bán với lượng dầu mỗi can.', f'{sold}*{{s0}}', 'lít'),
            ('Tìm số lít còn lại', 'Lượng còn lại là phần chưa bán.',
             'Trừ lượng dầu đã bán khỏi lượng ban đầu.', f'{volume}-{{s1}}', 'lít'),
        ])
    return _word_problem_plan('Lượng dầu còn lại', 'Tính số lít trong các can chưa bán.', [
        per_container,
        ('Tìm số can còn lại', 'Mỗi can bán đi làm số can còn lại giảm một.',
         'Lấy số can ban đầu trừ số can đã bán.', f'{count}-{sold}', 'can'),
        ('Tìm số lít còn lại', 'Các can còn lại có cùng dung tích.',
         'Nhân lượng dầu mỗi can với số can còn lại.', '{s0}*{s1}', 'lít'),
    ])


def remaining_oil_by_subtraction(problem):
    text = normalized_units(' '.join(numeric_notation(problem).split()))
    return _equal_containers(text, subtract_sold=True)


def _circle_area(text):
    match = re.fullmatch(
        rf'(?:mot )?hinh tron co ban kinh ({_NUMBER})\s*(m|dm|cm|mm)\. tinh dien tich hinh tron(?: do)?[.?]', text)
    if match and Fraction(match[1].replace(',', '.')) > 0:
        radius, unit = _values(match)
        return _word_problem_plan('Diện tích hình tròn', 'Tính diện tích từ bán kính.', [
            ('Tính diện tích hình tròn', 'Diện tích sử dụng hai thừa số đều là bán kính.',
             'Nhân bán kính với chính nó rồi nhân với 3,14.', f'{radius}*{radius}*3.14', unit + '²'),
        ])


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
    item = r'(?:mon do choi|mon hang|quyen sach|chiec ao)'
    adjustment = re.fullmatch(
        rf'(?:mot )?{item} (?:con ({n}) dong sau khi giam gia ({n})%|'
        rf'sau khi giam gia ({n})% thi con ({n}) dong)\. '
        r'a[.)]\s*(?:hoi |tinh )gia ban dau(?: cua (?:mon hang|mon do choi|quyen sach|chiec ao))?'
        r'(?: la bao nhieu(?: dong)?)?[.?]\s*'
        rf'b[.)]\s*neu (?:sau do lai tang them ({n})% so voi gia da giam thi gia moi la bao nhieu'
        rf'|gia tang them ({n})% tinh tu muc gia da giam, gia moi la bao nhieu)(?: dong)?[.?]', text)
    if adjustment:
        sale = (adjustment[1] or adjustment[4]).replace(',', '.')
        discount_rate = (adjustment[2] or adjustment[3]).replace(',', '.')
        increase = (adjustment[5] or adjustment[6]).replace(',', '.')
        if Fraction(sale) <= 0 or not 0 < Fraction(discount_rate) < 100 or Fraction(increase) <= 0:
            return None
        return _word_problem_plan('Giảm rồi tăng giá', 'Tìm giá ban đầu và giá sau khi tăng từ mức đã giảm.', [
            ('Tìm tỉ lệ giá đã giảm', 'Giá ban đầu tương ứng với một trăm phần trăm.',
             'Lấy một trăm phần trăm trừ tỉ lệ giảm.', f'100-{discount_rate}', '%'),
            ('Tìm giá ban đầu', 'Giá sau giảm tương ứng với tỉ lệ vừa tìm.',
             'Chia giá sau giảm cho tỉ lệ rồi nhân với một trăm.', f'{sale}/{{s0}}*100', 'đồng'),
            ('Tìm số tiền tăng', 'Tỉ lệ tăng tính trên giá đã giảm.',
             'Nhân giá đã giảm với tỉ lệ tăng rồi chia một trăm.', f'{sale}*{increase}/100', 'đồng'),
            ('Tìm giá mới', 'Giá mới gồm giá đã giảm và số tiền tăng thêm.',
             'Cộng tiền tăng thêm vào giá đã giảm.', f'{sale}+{{s2}}', 'đồng'),
        ], final_steps=(1, 3))


def _percentage_of_total(text):
    n = _NUMBER
    production = re.fullmatch(
        r'(?:ke hoach cua mot to la san xuat |mot to san xuat du dinh lam )'
        r'(?P<base>[1-9]\d{0,8}) san pham(?: moi ngay|/ngay)\. '
        r'(?:thuc te )?to lam duoc (?P<actual>[1-9]\d{0,8}) san pham\. '
        r'hoi to da vuot ke hoach bao nhieu phan tram\s*\?', text)
    if production:
        base, actual = _values(production)
        if int(actual) <= int(base):
            return None
        return _word_problem_plan('Phần trăm vượt kế hoạch', 'So phần vượt với số sản phẩm theo kế hoạch.', [
            ('Tìm số sản phẩm vượt kế hoạch', 'Số sản phẩm thực tế lớn hơn số theo kế hoạch.',
             'Lấy số thực tế trừ số theo kế hoạch.', f'{actual}-{base}', 'sản phẩm'),
            ('Tìm tỉ lệ vượt kế hoạch', 'Số theo kế hoạch là mốc so sánh.',
             'Chia phần vượt cho số theo kế hoạch rồi đổi sang phần trăm.', f'{{s0}}/{base}*100', '%'),
        ])
    pool = re.fullmatch(
        rf'(?:mot )?be boi (?:dang )?hinh hop chu nhat (?:co chieu )?dai ({n})\s*m, '
        rf'(?:chieu )?rong ({n})\s*m(?:,| va) (?:chieu )?sau ({n})\s*m\. '
        r'a[.)]\s*tinh the tich (?:cua )?be(?: boi)?\. '
        rf'b[.)]\s*(?:hien nay be dang co|trong be co) ({n})\s*m³ nuoc[.,] '
        r'(?:hoi )?luong nuoc (?:trong be )?(?:chiem|bang) bao nhieu phan tram the tich be\s*\?', text)
    if pool:
        length, width, depth, water = _values(pool)
        a, b, h, volume = map(Fraction, (length, width, depth, water))
        if min(a, b, h) <= 0 or not 0 <= volume <= a * b * h:
            return None
        return _word_problem_plan('Tỉ lệ nước trong bể', 'Tìm thể tích bể và phần trăm thể tích đã chứa nước.', [
            ('Tìm thể tích bể', 'Bể có dạng hình hộp chữ nhật.',
             'Nhân chiều dài, chiều rộng và chiều sâu.', f'{length}*{width}*{depth}', 'm³'),
            ('Tìm tỉ lệ nước', 'So lượng nước đang có với thể tích của cả bể.',
             'Chia thể tích nước cho thể tích bể rồi đổi sang phần trăm.', f'{water}/{{s0}}*100', '%'),
        ], final_steps=(0, 1))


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



def _map_distance(text):
    length = r'km|hm|dam|m|dm|cm|mm'
    match = re.fullmatch(
        r'(?:tren )?ban do(?: (?:cua )?xa [a-z ]+?)?(?: ve theo| theo| co)? ti le 1\s*:\s*'
        r'(?P<scale>[1-9]\d{0,8}|[1-9]\d{0,2}(?: \d{3}){1,2})[,.]?\s+'
        rf'(?:mot )?(?:duong|con duong|doan duong|quang duong|khoang cach)(?: [a-z ]+?)? '
        rf'(?:co do dai |dai |do duoc )(?P<distance>{_NUMBER})\s*(?P<unit>{length})\. '
        r'(?:hoi|tinh) (?:(?:chieu dai|do dai|khoang cach) (?:that|thuc te)'
        r'(?: cua (?:(?:con |doan )?duong|quang duong|khoang cach) (?:nay|do))? (?:la|bang)'
        r'|(?:trong )?thuc te (?:quang duong|doan duong|khoang cach) (?:do |nay )?dai)'
        rf' (?:khoang )?bao nhieu (?P<target>{length})[.?]', text)
    if not match or re.search(r'\b(?:khong|thay vi|duong khac|doan khac)\b', text):
        return None
    scale = match['scale'].replace(' ', '')
    distance = match['distance'].replace(',', '.')
    unit, target = match['unit'], match['target']
    if Fraction(distance) <= 0:
        return None
    ratio = quantity_unit(unit)[1] / quantity_unit(target)[1]
    rows = [('Tìm độ dài thật theo đơn vị trên bản đồ', 'Mỗi đơn vị trên bản đồ ứng với nhiều đơn vị cùng loại ngoài thực tế.',
             'Nhân độ dài đo trên bản đồ với mẫu số của tỉ lệ.', f'{distance}*{scale}', unit)]
    if ratio != 1:
        expression = f'{{s0}}*{ratio}' if ratio > 1 else f'{{s0}}/{1/ratio}'
        rows.append(('Đổi độ dài thật sang đơn vị cần tìm', 'Đề yêu cầu kết quả theo một đơn vị đo khác.',
                     'Đổi độ dài thật theo quan hệ giữa hai đơn vị.', expression, target))
    return _word_problem_plan('Độ dài thật theo tỉ lệ bản đồ', 'Tính độ dài thật theo đơn vị đề yêu cầu.', rows)


def _half_edge_cube(text):
    match = re.fullmatch(
        rf'(?:mot )?(?:hinh|khoi) lap phuong co dien tich toan phan (?:(?:la|bang) )?({_NUMBER})\s*(km|hm|dam|m|dm|cm|mm)²\. '
        r'(?:tinh|tim) the tich (?:cua )?(?:hinh|khoi) lap phuong co canh bang (?:mot )?nua'
        r'(?: canh)? (?:cua )?(?:(?:hinh|khoi) lap phuong do|(?:hinh|khoi) ban dau)[.?]', text)
    if not match:
        return None
    area, unit = match[1].replace(',', '.'), match[2]
    from app.tutoring.lesson import exact_square_root

    face = Fraction(area) / 6
    if face <= 0:
        return None
    try:
        side = exact_square_root(face)
    except ValueError:
        return None
    if (side / 2) ** 3 > 10**12:
        return None
    return _word_problem_plan('Thể tích hình lập phương có cạnh bằng một nửa', 'Tìm cạnh mới rồi tính thể tích.', [
        ('Tìm diện tích một mặt', 'Hình lập phương có sáu mặt vuông bằng nhau.',
         'Chia diện tích toàn phần cho sáu.', f'{area}/6', unit + '²'),
        ('Tìm cạnh hình lớn', 'Diện tích một mặt bằng cạnh nhân với chính nó.',
         'Tìm số dương nhân với chính nó bằng diện tích một mặt.', 'sqrt({s0})', unit),
        ('Tìm cạnh hình nhỏ', 'Cạnh hình nhỏ bằng một nửa cạnh hình lớn.',
         'Chia cạnh hình lớn cho hai.', '{s1}/2', unit),
        ('Tìm thể tích hình nhỏ', 'Thể tích hình lập phương dùng ba kích thước bằng nhau.',
         'Nhân cạnh hình nhỏ với cạnh đó thêm hai lần.', '{s2}*{s2}*{s2}', unit + '³'),
    ])


def _folded_open_box(text):
    number = _NUMBER
    match = re.fullmatch(
        rf'(?:mot )?tam bia(?: cung)?(?: hinh chu nhat)? (?:chieu )?dai ({number})\s*(m|dm|cm|mm), '
        rf'(?:chieu )?rong ({number})\s*\2\. (?:nguoi ta )?cat o moi goc mot hinh vuong canh ({number})\s*\2'
        r' roi gap thanh hop khong (?:co )?nap\. '
        r'a[.)]\s*tinh dien tich (?:bia con lai|(?:cua )?hop)[.?] '
        r'b[.)]\s*tinh the tich (?:cua )?hop[.?]', text)
    if not match:
        return None
    length, width, cut = [match[i].replace(',', '.') for i in (1, 3, 4)]
    unit = match[2]
    l, w, c = map(Fraction, (length, width, cut))
    if not 0 < 2*c < min(l, w) or max(l*w, (l-2*c)*(w-2*c)*c) > 10**12:
        return None
    return _word_problem_plan('Gấp hộp không nắp từ tấm bìa', 'Tính diện tích bìa còn lại và thể tích hộp.', [
        ('Tìm diện tích bìa ban đầu', 'Tấm bìa ban đầu là hình chữ nhật.',
         'Nhân chiều dài với chiều rộng.', f'{length}*{width}', unit + '²'),
        ('Tìm diện tích bốn góc cắt', 'Bốn góc cắt ra là bốn hình vuông bằng nhau.',
         'Nhân cạnh với cạnh, rồi nhân bốn.', f'{cut}*{cut}*4', unit + '²'),
        ('Tìm diện tích bìa còn lại', 'Phần bị cắt ra không thuộc chiếc hộp.',
         'Lấy diện tích ban đầu trừ diện tích bốn góc.', '{s0}-{s1}', unit + '²'),
        ('Tìm chiều dài đáy', 'Chiều dài đáy ngắn đi một cạnh hình vuông ở mỗi đầu.',
         'Lấy chiều dài bìa trừ hai cạnh hình vuông.', f'{length}-{cut}*2', unit),
        ('Tìm chiều rộng đáy', 'Chiều rộng đáy ngắn đi một cạnh hình vuông ở mỗi đầu.',
         'Lấy chiều rộng bìa trừ hai cạnh hình vuông.', f'{width}-{cut}*2', unit),
        ('Tìm thể tích hộp', 'Chiều cao hộp bằng cạnh hình vuông đã cắt.',
         'Nhân hai kích thước đáy với chiều cao.', f'{{s3}}*{{s4}}*{cut}', unit + '³'),
    ], final_steps=(2, 5))


def round_trip_plan(text, distance=None):
    match = re.fullmatch(
        r'(?:mot )?nguoi di (?:o to|xe may|xe dap) tu a (?:den|ve) b voi van toc (?:la )?'
        rf'({_NUMBER})\s*{_KM_PER_HOUR},? (?:roi|sau do) (?:lai )?di (?:o to|xe may|xe dap) '
        rf'(?:tro )?ve a voi van toc (?:la )?({_NUMBER})\s*{_KM_PER_HOUR}\. '
        r'(?:tinh|tim) van toc trung binh (?:cua nguoi do )?tren ca quang duong (?:ca )?di va ve[.?]', text)
    if not match:
        return None
    outbound, inbound = _values(match)
    first, second = map(Fraction, (outbound, inbound))
    if min(first, second) <= 0:
        return None
    reference = distance if distance is not None else Fraction(1)
    if not 0 < reference <= 10**9 or reference / min(first, second) > 5 * 10**11:
        return None
    value = str(reference)
    text_distance = value.replace('.', ',')
    why = f'Hai chiều dài bằng nhau. Em có thể lấy {text_distance} km cho mỗi chiều để tính.'
    outward = 'Tìm thời gian đi một ki-lô-mét' if reference == 1 else 'Tìm thời gian đi từ A đến B'
    returning = 'Tìm thời gian về một ki-lô-mét' if reference == 1 else 'Tìm thời gian về từ B đến A'
    return _word_problem_plan('Vận tốc trung bình trên đường đi và về', 'Chia tổng quãng đường cho tổng thời gian.', [
        (outward, why, 'Chia quãng đường giả sử cho vận tốc lúc đi.',
         f'({value})/{outbound}', 'giờ'),
        (returning, 'Đường về dài bằng đường đi.',
         'Chia cùng quãng đường cho vận tốc lúc về.', f'({value})/{inbound}', 'giờ'),
        ('Tìm thời gian cả đi và về trên một ki-lô-mét' if reference == 1 else 'Tìm tổng thời gian',
         'Phải tính thời gian của cả hai chiều.',
         'Cộng thời gian đi và thời gian về.', '{s0}+{s1}', 'giờ'),
        ('Tìm tổng quãng đường một ki-lô-mét mỗi lượt' if reference == 1 else 'Tìm tổng quãng đường',
         why, 'Nhân quãng đường một chiều với hai.', f'({value})*2', 'km'),
        ('Tìm vận tốc trung bình', 'Hai chiều có thể mất thời gian khác nhau.',
         'Chia tổng quãng đường cho tổng thời gian.', '{s3}/{s2}', 'km/giờ'),
    ])


def _five_cube_faces(text):
    match = re.fullmatch(
        rf'(?:[a-z]+ co (?:chiec )?banh|(?:mot )?chiec banh(?: co dang)?) hinh lap phuong canh ({_NUMBER})\s*(cm|dm|m)\. '
        r'(?:(?:ban|[a-z]+) )?phu kem (?:len )?(?:4|bon) mat (?:ben|xung quanh) va mat tren(?: cung)?\. '
        r'tinh dien tich phan banh (?:duoc|can) phu(?: kem)?[.?]', text)
    if not match or Fraction(match[1].replace(',', '.')) <= 0:
        return None
    edge, unit = match[1].replace(',', '.'), match[2] + '²'
    return _word_problem_plan('Diện tích các mặt phủ kem', 'Tính diện tích các mặt thật sự được phủ kem.', [
        ('Tìm diện tích một mặt', 'Các mặt của khối lập phương là các hình vuông bằng nhau.',
         'Nhân cạnh với chính nó.', f'{edge}*{edge}', unit),
        ('Tìm diện tích phủ kem', 'Các mặt bên và mặt trên được phủ kem. Mặt đáy để nguyên.',
         'Nhân diện tích một mặt với số mặt được phủ.', '{s0}*(4+1)', unit),
    ])


def _empty_tank_after_filling(text):
    match = re.fullmatch(
        r'(?:mot )?be (?:ban dau )?(?:khong co nuoc|rong)\. '
        r'(?:mot )?voi(?: nuoc)? chay (?:deu )?vao be, (?:trung binh )?moi gio (?:chay )?duoc '
        r'([1-9]\d{0,3})\s*/\s*([1-9]\d{0,3}) be\. '
        rf'(?:hoi )?sau ({_NUMBER}) gio,? (?:phan be chua co nuoc bang bao nhieu phan cua ca be'
        r'|be con trong bao nhieu phan|con may phan be chua co nuoc)[.?]', text)
    if not match:
        return None
    numerator, denominator, duration = _values(match)
    rate = Fraction(int(numerator), int(denominator))
    if not 0 < rate <= 1 or not 0 < rate * Fraction(duration) <= 1:
        return None
    plan = _word_problem_plan('Phần bể còn trống', 'Tìm phần chưa có nước so với cả bể.', [
        ('Tìm phần bể đã có nước', 'Vòi chảy đều vào bể và mỗi giờ làm đầy cùng một phần như nhau.',
         'Nhân phần bể được làm đầy mỗi giờ với số giờ.', f'({numerator}/{denominator})*{duration}', 'bể'),
        ('Tìm phần bể chưa có nước', 'Cả bể là một đơn vị. Một phần đã có nước và phần kia còn trống.',
         'Lấy cả bể trừ phần đã có nước.', '1-{s0}', 'bể'),
    ])
    for step in plan['steps']:
        step['fractionNotation'] = True
    return plan


def _dice_observed_ratio(text):
    match = re.fullmatch(
        r'(?:(?:ban )?[a-z]+ )?(?:gieo|tung) (?:mot con )?xuc xac ([1-9]\d{0,8}) lan(?: lien tiep)? '
        r'(?:va thay mat ([1-6]) cham xuat hien ([1-9]\d{0,8}) lan|thi mat ([1-6]) cham xuat hien ([1-9]\d{0,8}) lan)\. '
        r'(?:hay )?viet ti so giua so lan (?:mat ([1-6]) cham xuat hien|xuat hien mat ([1-6]) cham) '
        r'va tong so lan (?:gieo|tung) duoi dang phan so[.?]', text)
    if not match:
        return None
    total, face, count, other_face, other_count, asked, other_asked = match.groups()
    face, count = face or other_face, count or other_count
    if face != (asked or other_asked) or int(count) > int(total):
        return None
    return _word_problem_plan('Tỉ số số lần xuất hiện', 'Viết tỉ số từ kết quả của các lần gieo.', [
        ('Tìm tỉ số số lần xuất hiện', 'Số lần xuất hiện mặt được hỏi là tử số, tổng số lần gieo là mẫu số.',
         'Chia số lần xuất hiện cho tổng số lần gieo, rồi viết dưới dạng phân số.', f'{count}/{total}', ''),
    ])


def _painted_room(text):
    match = re.fullmatch(
        rf'(?:mot )?(?:can )?phong dai ({_NUMBER})\s*m, rong ({_NUMBER})\s*m,? (?:va )?cao ({_NUMBER})\s*m\. '
        r'nguoi ta quet voi tran(?: nha)? va (?:bon|4) (?:mat )?tuong, (?:bo qua cua|khong quet cua)\. '
        rf'(?:phong|tuong) co ([1-9]\d?) cua ra vao, moi cua rong ({_NUMBER})\s*m va cao ({_NUMBER})\s*m[;,] '
        rf'([1-9]\d?) cua so, moi cua rong ({_NUMBER})\s*m va cao ({_NUMBER})\s*m\. '
        r'tinh dien tich (?:can quet voi|phan quet voi)[.?]', text)
    if not match:
        return None
    length, width, height, doors, dw, dh, windows, ww, wh = _values(match)
    a, b, h, d, x, y, w, u, v = map(Fraction, (length, width, height, doors, dw, dh, windows, ww, wh))
    if min(a, b, h, d, x, y, w, u, v) <= 0 or max(y, v) > h or max(x, u) > max(a, b) or d*x*y+w*u*v >= 2*(a+b)*h:
        return None
    return _word_problem_plan('Diện tích quét vôi căn phòng', 'Tính phần cần quét vôi sau khi trừ các cửa.', [
        ('Tìm diện tích bốn tường', 'Bốn mặt tường có tổng chiều ngang bằng chu vi sàn.',
         'Nhân chu vi sàn với chiều cao.', f'({length}+{width})*2*{height}', 'm²'),
        ('Tìm diện tích trần', 'Trần có cùng kích thước dài và rộng với sàn.',
         'Nhân chiều dài với chiều rộng.', f'{length}*{width}', 'm²'),
        ('Tìm diện tích cửa ra vào', 'Các cửa ra vào có cùng kích thước.',
         'Tính diện tích của một cửa rồi nhân với số cửa ra vào.', f'{dw}*{dh}*{doors}', 'm²'),
        ('Tìm diện tích cửa sổ', 'Các cửa sổ có cùng kích thước.',
         'Tính diện tích của một cửa sổ rồi nhân với số cửa sổ.', f'{ww}*{wh}*{windows}', 'm²'),
        ('Tìm diện tích cần quét vôi', 'Tường và trần đều được quét, trừ những chỗ có cửa ra vào hoặc cửa sổ.',
         'Cộng diện tích tường và trần rồi trừ diện tích của cả hai loại cửa.', '{s0}+{s1}-{s2}-{s3}', 'm²'),
    ])


def _activity_survey(text):
    # Match all three categories and both questions. Derive roles by matching
    # each question to its exact category, never by keyword or percentage order.
    match = re.fullmatch(
        rf'theo khao sat o lop [1-5][a-z]{{0,2}} co (?P<total>[1-9]\d{{0,4}}) hoc sinh, '
        rf'(?P<a>{_NUMBER})\s*% thich nhat (?P<activity_a>[a-z ]{{2,45}}?), '
        rf'(?P<b>{_NUMBER})\s*% thich nhat (?P<activity_b>[a-z ]{{2,45}}?) va '
        rf'(?P<c>{_NUMBER})\s*% thich nhat (?P<activity_c>[a-z ]{{2,45}}?)\. '
        r'moi ban chon mot hoat dong\. a[.)]\s*(?P<pair>[a-z ]{7,95}?) cong lai chiem bao nhieu phan tram\? '
        r'b[.)]\s*co bao nhieu hoc sinh thich (?P<single>[a-z ]{2,45}?) nhat[.?]', text)
    if not match:
        return None
    students = match['total']
    rates = {match['activity_' + key]: match[key].replace(',', '.') for key in 'abc'}
    values = [Fraction(rate) for rate in rates.values()]
    group = [(a, b) for a in rates for b in rates if a != b
             and match['pair'] in {' va '.join((a, b)), ' va '.join((a.removeprefix('choi '), b.removeprefix('choi ')))}]
    if len(rates) != 3 or len(group) != 1 or match['single'] not in rates or sum(values) > 100:
        return None
    if any((int(students) * value / 100).denominator != 1 for value in values):
        return None
    first, second = (rates[activity] for activity in group[0])
    single = rates[match['single']]
    return _word_problem_plan('Tỉ số từ số liệu khảo sát', 'Tính tỉ số của hai nhóm và số bạn của nhóm được hỏi.', [
        ('Tìm tỉ lệ của hai nhóm được hỏi', 'Mỗi bạn chỉ chọn một hoạt động, nên hai nhóm không trùng nhau.',
         'Cộng số phần trăm của hai nhóm được nêu ở ý đầu.', f'{first}+{second}', '%'),
        ('Tìm số học sinh của nhóm được hỏi', 'Tỉ lệ của nhóm được hỏi được tính trên toàn bộ học sinh của lớp.',
         'Nhân sĩ số với tỉ lệ của nhóm ghi ở ý sau rồi chia một trăm.', f'{students}*{single}/100', 'học sinh'),
    ], final_steps=(0, 1))


def _three_trucks(text):
    match = re.fullmatch(
        rf'(?:ba|3) xe tai (?:cung )?cho hang\. xe thu nhat (?:cho )?nhieu hon xe thu hai ({_NUMBER})\s*kg[;,] '
        rf'xe thu hai (?:cho )?nhieu hon xe thu ba ({_NUMBER})\s*kg\. '
        rf'xe thu nhat va xe thu ba cho tong cong ({_NUMBER})\s*kg\. '
        r'(?:hoi|tinh) moi xe cho bao nhieu kg[.?]', text)
    if not match:
        return None
    upper, lower, total = _values(match)
    a, b, c = map(Fraction, (upper, lower, total))
    if min(a, b) <= 0 or c <= a+b:
        return None
    return _word_problem_plan('Khối lượng hàng trên ba xe', 'Tìm lượng hàng của từng xe theo thứ tự.', [
        ('Tìm chênh lệch xe thứ nhất và thứ ba', 'Hai chênh lệch đề cho nối qua xe thứ hai.',
         'Cộng hai chênh lệch đã biết.', f'{upper}+{lower}', 'kg'),
        ('Tìm lượng hàng xe thứ ba', 'Xe thứ nhất và thứ ba có tổng và hiệu đã biết.',
         'Lấy tổng trừ hiệu rồi chia đôi để tìm xe chở ít hơn.', f'({total}-{{s0}})/2', 'kg'),
        ('Tìm lượng hàng xe thứ hai', 'Xe thứ hai chở nhiều hơn xe thứ ba một lượng đã biết.',
         'Cộng chênh lệch giữa xe thứ hai và thứ ba vào lượng vừa tính.', f'{{s1}}+{lower}', 'kg'),
        ('Tìm lượng hàng xe thứ nhất', 'Xe thứ nhất chở nhiều hơn xe thứ hai một lượng đã biết.',
         'Cộng chênh lệch giữa xe thứ nhất và thứ hai vào lượng của xe thứ hai.', f'{{s2}}+{upper}', 'kg'),
    ], final_steps=(3, 2, 1))



def _round_trip_seconds(text):
    n = _NUMBER
    match = re.fullmatch(
        rf'(?:mot con )?tac ke hoa phong luoi voi van toc ({n}) m/g(?:iay)?\. '
        rf'con moi cach no ({n}) m\. van toc luc thu luoi bang luc phong\. '
        r'tinh thoi gian tu luc phong luoi den luc dua moi vao mieng[.?]', text)
    if not match:
        return None
    speed, distance = _values(match)
    if min(Fraction(speed), Fraction(distance)) <= 0:
        return None
    return _word_problem_plan('Thời gian đi và về', 'Tính thời gian từ lúc phóng lưỡi đến khi thu mồi.', [
        ('Tìm thời gian phóng lưỡi', 'Quãng đường một lượt bằng khoảng cách đến con mồi.',
         'Chia khoảng cách cho vận tốc để tìm thời gian một lượt.', f'{distance}/{speed}', 'giây'),
        ('Tìm thời gian cả hai lượt', 'Lưỡi đi và về cùng quãng đường với cùng vận tốc.',
         'Nhân thời gian một lượt với hai.', '{s0}*2', 'giây'),
    ])


def _library_percent(text):
    share = r'(\d{1,3})\s*/\s*(\d{1,3})'
    match = re.fullmatch(
        rf'(?:mot )?thu vien danh {share} so sach cho sach giao khoa va {share} cho truyen thieu nhi\. '
        r'cac quyen con lai la sach giao vien\. tinh ti so phan tram so sach giao vien trong toan bo thu vien[.?]', text)
    if not match:
        return None
    a, b, c, d = map(int, match.groups())
    if not all((a, b, c, d)) or Fraction(a, b) + Fraction(c, d) >= 1:
        return None
    return _word_problem_plan('Phần trăm của phần còn lại', 'Tính phần trăm số sách giáo viên.', [
        ('Tìm phần sách thuộc hai nhóm đã biết', 'Hai phân số biểu thị hai nhóm sách trong cùng thư viện.',
         'Quy đồng rồi cộng hai phân số đã cho.', f'{a}/{b}+{c}/{d}', ''),
        ('Tìm phần sách giáo viên', 'Sách giáo viên là phần còn lại của toàn bộ thư viện.',
         'Lấy một đơn vị trừ phần sách của hai nhóm kia.', '1-{s0}', ''),
        ('Đổi phần sách giáo viên sang phần trăm', 'Tỉ số phần trăm tính số phần trên một trăm.',
         'Nhân phân số vừa tìm với một trăm và ghi đơn vị phần trăm.', '{s1}*100', '%'),
    ])


def _solar_panel_yield(text):
    n = _NUMBER
    match = re.fullmatch(
        rf'(?:mot )?tam pin mat troi gom (?:2|hai) hinh thang giong nhau, cung co day ({n}) m va ({n}) m, cao ({n}) m\. '
        rf'moi m² pin tao ra luong dien tri gia ({n}) dong moi ngay trong thang bay\. '
        rf'tinh gia tri dien do (\d{{1,5}}) tam pin tao ra trong ca thang[.?]', normalized_currency(text))
    if not match:
        return None
    small, large, height, daily, count = _values(match)
    if min(map(Fraction, (small, large, height, daily, count))) <= 0:
        return None
    return _word_problem_plan('Diện tích và giá trị điện', 'Tìm giá trị điện tạo ra trong tháng Bảy.', [
        ('Tìm diện tích một tấm pin', 'Mỗi tấm gồm hai hình thang bằng nhau.',
         'Tính diện tích một hình thang rồi nhân đôi.', f'({small}+{large})*{height}/2*2', 'm²'),
        ('Tìm giá trị điện của một tấm trong một ngày', 'Mỗi mét vuông tạo ra lượng điện có cùng đơn giá.',
         'Nhân diện tích một tấm với giá trị mỗi mét vuông trong một ngày.', f'{{s0}}*{daily}', 'đồng'),
        ('Tìm giá trị điện trong cả tháng', 'Mỗi tấm tạo điện mỗi ngày trong tháng Bảy.',
         'Nhân giá trị của một tấm trong một ngày với số tấm và số ngày của tháng Bảy.', f'{{s1}}*{count}*31', 'đồng'),
    ])


def _two_month_compound_interest(text):
    n = _NUMBER
    match = re.fullmatch(
        rf'(?:mot )?nguoi gui tiet kiem ({n}) dong, lai suat ({n})\s*% mot thang\. '
        r'lai cua thang dau duoc nhap vao von de tinh lai thang sau\. '
        r'hoi rieng tien lai nhan duoc sau hai thang la bao nhieu[?]', normalized_currency(text))
    if not match:
        return None
    principal, rate = _values(match)
    if int(Fraction(principal)) != Fraction(principal) or Fraction(principal) <= 0 or not 0 < Fraction(rate) <= 100:
        return None
    first_interest = Fraction(principal)*Fraction(rate)/100
    second_interest = (Fraction(principal)+first_interest)*Fraction(rate)/100
    if first_interest.denominator != 1 or second_interest.denominator != 1:
        return None
    return _word_problem_plan('Tính lãi khi nhập lãi vào vốn', 'Tính tổng tiền lãi sau hai tháng.', [
        ('Tìm tiền lãi tháng đầu', 'Tháng đầu tính lãi theo số tiền gửi ban đầu.',
         'Nhân tiền gửi với lãi suất rồi chia một trăm.', f'{principal}*{rate}/100', 'đồng'),
        ('Tìm số tiền dùng để tính lãi tháng sau', 'Tiền lãi của tháng đầu được nhập vào vốn.',
         'Cộng tiền gửi ban đầu và tiền lãi tháng đầu.', f'{principal}+{{s0}}', 'đồng'),
        ('Tìm tiền lãi tháng sau', 'Tháng sau dùng số vốn đã cộng lãi tháng đầu.',
         'Nhân số tiền vừa tính với lãi suất rồi chia một trăm.', f'{{s1}}*{rate}/100', 'đồng'),
        ('Tìm tổng tiền lãi', 'Đề hỏi riêng tiền lãi của cả hai tháng.',
         'Cộng tiền lãi tháng đầu và tiền lãi tháng sau.', '{s0}+{s2}', 'đồng'),
    ])


def _submerged_volume(text):
    n = _NUMBER
    match = re.fullmatch(
        rf'day (?:mot )?be ca hinh hop chu nhat dai ({n}) dm va rong ({n}) dm\. '
        rf'khi tha chim (?:mot )?hon da(?: san ho)? vao be, muc nuoc dang them ({n}) cm\. '
        r'tinh the tich hon da[.?]', text)
    if not match:
        return None
    length, width, rise = _values(match)
    if min(map(Fraction, (length, width, rise))) <= 0:
        return None
    return _word_problem_plan('Thể tích vật chìm', 'Tính thể tích bằng phần nước dâng lên.', [
        ('Đổi độ cao nước dâng', 'Chiều dài và chiều rộng đáy bể dùng đơn vị đề-xi-mét.',
         'Chia số xăng-ti-mét cho mười để đổi sang đề-xi-mét.', f'{rise}/10', 'dm'),
        ('Tìm thể tích hòn đá', 'Hòn đá chìm hoàn toàn, nên thể tích của nó bằng phần thể tích nước dâng.',
         'Nhân chiều dài và chiều rộng đáy với độ cao nước dâng vừa đổi.', f'{length}*{width}*{{s0}}', 'dm³'),
    ])


def _elementary_comparison(source):
    """Require both roles, the reference quantity and the requested subject to agree."""
    name = r'[^\W\d_]{2,16}'
    amount = r'[1-9]\d{0,5}'
    count = re.fullmatch(
        rf'(?P<a>{name}) có (?P<n>{amount}) (?P<unit>bông hoa|viên bi|quyển sách|cái bút)[,.] '
        rf'(?P<b>{name}) có (?P<relation>nhiều|ít) hơn (?P=a) (?P<delta>{amount}) (?P=unit)\. '
        r'hỏi (?P=b) có (?:mấy|bao nhiêu) (?P=unit)', source)
    length = re.fullmatch(
        rf'đoạn thẳng (?P<a>[a-z]{{2}}) dài (?P<n>{amount})\s*(?P<unit>mm|cm|dm|m)[,.] '
        rf'đoạn thẳng (?P<b>[a-z]{{2}}) (?P<relation>dài|ngắn) hơn đoạn thẳng (?P=a) '
        rf'(?P<delta>{amount})\s*(?P=unit)\. hỏi đoạn thẳng (?P=b) dài bao nhiêu\s*(?P=unit)', source)
    match = count or length
    if match:
        if match['a'] == match['b'] or (length and (match['a'] == match['b'][::-1]
                or any(s[0] == s[1] for s in (match['a'], match['b'])))):
            return None
        add = match['relation'] in ('nhiều', 'dài')
        if not add and int(match['delta']) >= int(match['n']):
            return None
        title = 'Tìm độ dài đoạn thẳng thứ hai' if length else 'Tìm số lượng của bạn thứ hai'
        return _word_problem_plan('So sánh hơn kém', title + '.', [
            (title, 'Số cần tìm lớn hơn số đã biết.' if add else 'Số cần tìm nhỏ hơn số đã biết.',
             'Cộng thêm phần chênh lệch vào số đã biết.' if add else 'Lấy số đã biết trừ phần chênh lệch.',
             match['n'] + ('+' if add else '-') + match['delta'], match['unit']),
        ])

    times = re.fullmatch(
        rf'(?P<a>{name}) hái được (?P<n>{amount}) quả (?P<fruit>{name})[,.] '
        rf'(?P<b>{name}) hái được gấp (?P<factor>{amount}) lần số (?P=fruit) (?:của )?(?P=a)\. '
        r'hỏi (?P=b) hái được bao nhiêu quả (?P=fruit)', source)
    if times and times['a'] != times['b'] and int(times['factor']) > 1:
        return _word_problem_plan('Gấp một số lên nhiều lần', 'Tìm số quả người thứ hai hái được.', [
            ('Tìm số quả người thứ hai hái được', 'Mỗi phần bằng số quả người thứ nhất hái được.',
             'Nhân số quả của người thứ nhất với số lần gấp lên.', f"{times['n']}*{times['factor']}", 'quả'),
        ])


def _shopping_cost(source):
    person = r'(?:(?:cô|chị|anh|bác|bạn|chú) )?[^\W\d_]{2,16}'
    item = r'[^\W\d_]{2,16}'
    mass = r'[1-9]\d{0,3}'
    price = r'[1-9]\d{2,8}'
    purchase = (rf'(?P<a>{person}) mua (?P<n>{mass})\s*kg (?P<item>{item}) '
                rf'hết (?P<paid>{price}) đồng\. ')
    mixed = re.fullmatch(
        purchase + rf'hỏi {person} mua (?P<m>{mass})\s*kg (?P=item) cùng loại và 1\s*kg '
        rf'(?P<other>{item}) giá (?P<extra>{price}) đồng thì hết bao nhiêu tiền', source)
    difference = re.fullmatch(
        rf'(?P<first>{person}) và (?P<b>{person}) cùng vào (?:một )?siêu thị\. '
        + purchase + rf'(?P=b) mua (?P<m>{mass})\s*kg (?P=item) cùng loại với (?:của )?(?P=a)\. '
        r'hỏi số tiền (?P=a) phải trả (?:người bán hàng )?nhiều hơn (?P=b) bao nhiêu (?P<scale>nghìn )?đồng',
        source)
    match = mixed or difference
    if not match or int(match['paid']) % int(match['n']):
        return None
    n, m, paid = match['n'], match['m'], match['paid']
    rows = [('Tìm giá một ki-lô-gam', 'Cùng loại hàng thì giá mỗi ki-lô-gam như nhau.',
             'Chia số tiền đã trả cho số ki-lô-gam đã mua.', f'{paid}/{n}', 'đồng'),
            ('Tìm tiền mua lượng hàng cùng loại', 'Em đã biết giá một ki-lô-gam.',
             'Nhân đơn giá với số ki-lô-gam mua ở lần sau.', f'{{s0}}*{m}', 'đồng')]
    if mixed:
        if mixed['other'] == mixed['item']:
            return None
        rows.append(('Tìm tổng tiền mua hai loại hàng', 'Đề cho sẵn tiền mua loại hàng thứ hai.',
                     'Cộng tiền của hai loại hàng.', f"{{s1}}+{mixed['extra']}", 'đồng'))
        return _word_problem_plan('Tính tiền mua hàng', 'Tìm tổng số tiền cần trả.', rows)
    if difference['first'] != difference['a'] or difference['a'] == difference['b'] or int(n) <= int(m):
        return None
    rows.append(('Tìm số tiền trả nhiều hơn', 'Người thứ nhất mua nhiều hơn người thứ hai.',
                 'Lấy số tiền trả lần đầu trừ số tiền trả lần sau.', f'{paid}-{{s1}}', 'đồng'))
    if difference['scale']:
        if (int(paid) // int(n) * (int(n) - int(m))) % 1000:
            return None
        rows.append(('Đổi số tiền chênh lệch sang nghìn đồng', 'Một nghìn đồng bằng một nghìn đơn vị đồng.',
                     'Chia số tiền tính bằng đồng cho một nghìn.', '{s2}/1000', 'nghìn đồng'))
    return _word_problem_plan('So sánh tiền mua hàng', 'Tìm số tiền chênh lệch theo đơn vị đề hỏi.', rows)


def verified_plan(problem):
    """Recognize one complete exercise or return control to the reviewed path."""
    if len(problem) > 4000 or '[?]' in problem or '\ufffd' in problem:
        return None
    source = ' '.join(numeric_notation(problem).split())
    statement = re.sub(r'^(?:(?:câu|bài) \d+\s*[.):]?|\d+[.)])\s+', '', source.lower())
    statement = re.sub(r'\s*[.?]?\s*(?:\(\d+ điểm\))?$', '', statement)
    statement = re.sub(r'\s+([,.])', r'\1', statement)
    if plan := _elementary_comparison(statement) or _shopping_cost(statement):
        return plan
    text = normalized_units(source)
    text = re.sub(r'^(?:(?:cau|bai)\s+\d+\s*[.):]\s*)?(?:[a-h][.)]\s+)?', '', text)
    for solve in (_measurement_sum, _rectangular_tank, _open_tank_measurements, _cuboid_height, _related_geometry,
                  _rectangle_harvest, _circle_area, _equal_containers, _single_traveller,
                  _catch_up_from_clocks, _relative_motion, _two_speeds, _percent_from_part,
                  _price_change, _percentage_of_total, _cost_from_sale, _three_shares, _map_distance,
                  _five_cube_faces, _half_edge_cube, _folded_open_box, round_trip_plan,
                  _empty_tank_after_filling, _dice_observed_ratio,
                  _painted_room, _activity_survey, _three_trucks, _round_trip_seconds, _library_percent,
                  _solar_panel_yield, _two_month_compound_interest, _submerged_volume):
        if plan := solve(text):
            return plan
    return None
