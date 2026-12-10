"""Complete-source proofs for geometry and remaining-land area tasks.

Only these explicit relationships are supported. Added conditions, unknown
units, multiple requested quantities or unclear shares retain reviewed AI.
"""
import re
from fractions import Fraction


def crossing_paths_plan(source):
    from app.tutoring.choice_source import numeric_notation
    from app.tutoring.math_knowledge import normalized_units
    from app.tutoring.short_math import _NUMBER, _word_problem_plan

    text = normalized_units(re.sub(r'\s+', ' ', numeric_notation(source)).strip())
    match = re.fullmatch(
        rf'(?:(?:bai|cau)\s+\d{{1,3}}[.):]?\s+)?(?:mot )?(?:manh dat|(?:manh|khu) vuon) hinh chu nhat (?:'
        rf'(?:chieu )?dai ({_NUMBER})\s*m(?:,| va) (?:chieu )?rong ({_NUMBER})\s*m|'
        rf'(?:co )?kich thuoc ({_NUMBER})\s*(?:m\s*)?[×x]\s*({_NUMBER})\s*m)\. '
        rf'(?:trong (?:vuon|manh dat) co )?hai loi di (?:vuong goc )?(?:deu )?rong ({_NUMBER})\s*m'
        r'(?:(?: cat nhau(?: vuong goc)?)?, mot loi chay (?:suot|het) chieu dai'
        r'(?:,| va) mot loi chay (?:suot|het) chieu rong'
        r'| chay suot chieu dai va chieu rong, cat nhau vuong goc(?: o giua (?:khu|manh) vuon)?)\. '
        rf'(?:mot )?ao (?:co dien tich ({_NUMBER})\s*m² va khong lan vao loi di|'
        rf'hinh tam giac (?:nam ngoai|khong lan vao) (?:hai )?loi di, '
        rf'(?:co )?day (?:la )?({_NUMBER})\s*m(?:,| va) (?:chieu )?cao (?:la )?({_NUMBER})\s*m)\. '
        r'(?:tinh|hoi) dien tich (?:dat )?con lai de trong cay(?: la bao nhieu(?: m²)?)?\s*[.?]?', text)
    if not match:
        return None
    length, width = match.groups()[:2] if match[1] is not None else match.groups()[2:4]
    path, pond, base, height = match.groups()[4:]
    length, width, path, pond, base, height = (
        value.replace(',', '.') if value else None for value in (length, width, path, pond, base, height)
    )
    length_value, width_value, path_width = map(Fraction, (length, width, path))
    if not 0 < path_width < min(length_value, width_value):
        return None
    if pond is None and min(Fraction(base), Fraction(height)) <= 0:
        return None
    pond_area = Fraction(pond) if pond else Fraction(base) * Fraction(height) / 2
    if not 0 < pond_area < (length_value - path_width) * (width_value - path_width):
        return None
    rows = [
        ('Tìm diện tích mảnh đất', 'Mảnh đất có dạng hình chữ nhật.',
         'Nhân chiều dài với chiều rộng.', f'{length}*{width}', 'm²'),
        ('Tìm phần hai lối đi giao nhau', 'Hai lối đi vuông góc và có cùng bề rộng.',
         'Phần giao là hình vuông có cạnh bằng bề rộng lối đi.', f'{path}*{path}', 'm²'),
        ('Tìm diện tích hai lối đi', 'Phần giao đã được tính trong mỗi lối.',
         'Cộng diện tích hai lối rồi trừ đi phần giao một lần.',
         f'({length}+{width})*{path}-{{s1}}', 'm²'),
    ]
    if pond is None:
        rows.append(('Tìm diện tích ao tam giác', 'Ao có hình tam giác và đề cho đáy, chiều cao.',
                     'Nhân đáy với chiều cao tương ứng rồi chia cho hai.', f'{base}*{height}/2', 'm²'))
        pond = '{s3}'
    rows.append(('Tìm diện tích đất trồng cây', 'Ao nằm ngoài hai lối đi.',
                 'Lấy diện tích mảnh đất trừ diện tích hai lối đi và diện tích ao.', f'{{s0}}-{{s2}}-{pond}', 'm²'))
    return _word_problem_plan('Diện tích đất trồng cây', 'Tính diện tích còn lại sau khi trừ hai lối đi và ao.', rows)


def _stadium_area(text):
    from app.tutoring.short_math import _NUMBER, _word_problem_plan

    match = re.fullmatch(
        r'(?:(?:\d{1,3}[.)]?\s+)?so\s*\?\s*)?mot san van dong duoc xay dung tren manh dat tao boi mot hinh chu nhat '
        r'va hai nua hinh tron co kich thuoc nhu hinh ben\. dien tich manh dat do la '
        rf'(?:bao nhieu m²\s*\?|\? m²\.) (?:so do tren hinh:\s*)?'
        rf'(?:hai nua hinh tron co )?ban kinh ({_NUMBER})\s*m[.,;]\s*'
        rf'(?:khoang cach giua hai duong kinh|chieu dai hinh chu nhat) (?:la )?({_NUMBER})\s*m\.?', text)
    if not match:
        return None
    radius, length = (item.replace(',', '.') for item in match.groups())
    if min(Fraction(radius), Fraction(length)) <= 0:
        return None
    return _word_problem_plan('Diện tích sân vận động', 'Cộng diện tích phần chữ nhật và hai nửa hình tròn.', [
        ('Tìm diện tích phần chữ nhật', 'Chiều rộng của hình chữ nhật bằng đường kính của nửa hình tròn.',
         'Nhân hai lần bán kính với khoảng cách giữa hai đường kính.', f'{radius}*2*{length}', 'm²'),
        ('Tìm diện tích hai nửa hình tròn', 'Hai nửa hình tròn ghép thành một hình tròn.',
         'Nhân bán kính với chính nó rồi nhân với 3,14.', f'{radius}*{radius}*3.14', 'm²'),
        ('Tìm diện tích sân vận động', 'Hai phần diện tích ghép lại vừa đủ phủ cả sân.',
         'Cộng diện tích phần chữ nhật với diện tích hai nửa hình tròn.', '{s0}+{s1}', 'm²'),
    ])


def _garden_crop_percentages(text):
    from app.tutoring.short_math import _NUMBER, _word_problem_plan

    match = re.fullmatch(
        rf'(?:\d{{1,2}}[.)]?\s+)?(?:giai bai toan sau\s*:\s*)?mot manh vuon hinh chu nhat co chieu dai '
        rf'({_NUMBER})\s*m va chieu rong ({_NUMBER})\s*m\. nguoi ta danh '
        rf'({_NUMBER})% dien tich manh vuon de trong ([a-z ]{{2,30}}), ({_NUMBER})% dien tich de trong ([a-z ]{{2,30}})\. '
        r'tinh dien tich phan dat trong \4, dien tich phan dat trong \6\s*[.?]?', text)
    if not match:
        return None
    length, width, first, first_crop, second, second_crop = (value.replace(',', '.') for value in match.groups())
    if first_crop == second_crop or min(map(Fraction, (length, width, first, second))) <= 0:
        return None
    if Fraction(first) + Fraction(second) > 100:
        return None
    return _word_problem_plan('Diện tích từng phần của vườn', 'Tính diện tích hai phần theo tỉ lệ tương ứng.', [
        ('Tìm diện tích cả vườn', 'Mảnh vườn có dạng hình chữ nhật.',
         'Nhân chiều dài với chiều rộng.', f'{length}*{width}', 'm²'),
        ('Tìm diện tích phần thứ nhất', 'Tỉ lệ thứ nhất được tính trên diện tích cả vườn.',
         'Nhân diện tích cả vườn với tỉ lệ thứ nhất rồi chia cho một trăm.', f'{{s0}}*{first}/100', 'm²'),
        ('Tìm diện tích phần thứ hai', 'Tỉ lệ thứ hai cũng được tính trên diện tích cả vườn.',
         'Nhân diện tích cả vườn với tỉ lệ thứ hai rồi chia cho một trăm.', f'{{s0}}*{second}/100', 'm²'),
    ], final_steps=(1, 2))


def _trapezoid_harvest(text):
    from app.tutoring.short_math import _NUMBER, _word_problem_plan

    match = re.fullmatch(
        rf'(?:\d{{1,2}}[.)]?\s+)?mot thua ruong (?:dang )?hinh thang co (?:do dai )?hai day la ({_NUMBER})\s*m va ({_NUMBER})\s*m, '
        rf'chieu cao (?:la )?({_NUMBER})\s*m\. (?:nguoi ta thu hoach tren thua ruong do, )?cu ({_NUMBER})\s*m² thu duoc ({_NUMBER})\s*kg thoc\. '
        r'hoi tren ca thua ruong (?:do )?(?:nguoi ta )?thu duoc bao nhieu tan thoc\s*[.?]?', text)
    if not match:
        return None
    a, b, height, area_unit, yield_kg = (value.replace(',', '.') for value in match.groups())
    if min(map(Fraction, (a, b, height, area_unit, yield_kg))) <= 0:
        return None
    return _word_problem_plan('Sản lượng trên thửa ruộng', 'Tính tổng sản lượng theo tấn.', [
        ('Tìm diện tích ruộng', 'Thửa ruộng là hình thang.',
         'Cộng hai đáy, nhân với chiều cao rồi chia hai.', f'({a}+{b})*{height}/2', 'm²'),
        ('Tìm khối lượng thu hoạch', 'Đề cho năng suất theo một phần diện tích mẫu.',
         'Chia diện tích cả ruộng cho diện tích mẫu rồi nhân với khối lượng của một phần.', f'{{s0}}/{area_unit}*{yield_kg}', 'kg'),
        ('Đổi sản lượng sang tấn', 'Một tấn bằng một nghìn ki-lô-gam.',
         'Chia số ki-lô-gam cho một nghìn để tìm số tấn.', '{s1}/1000', 'tấn'),
    ])


def _well_rim_area(text):
    from app.tutoring.short_math import _NUMBER, _word_problem_plan

    match = re.fullmatch(
        rf'(?:\d{{1,3}}[.)]?\s+)?mot gieng nuoc co mieng gieng la mot hinh tron ban kinh ({_NUMBER})\s*(m|dm|cm|mm)\. '
        rf'nguoi ta xay thanh gieng tren phan dat rong ({_NUMBER})\s*\2 bao quanh mieng gieng'
        r'(?: \(nhu hinh duoi day\))?\. tinh dien tich phan dat xay thanh gieng do\s*[.?]?'
        r'(?: hinh ve hai hinh tron dong tam:\s*hinh tron nho ben trong(?: mau [a-z ]{1,24})?'
        rf' co ban kinh ({_NUMBER})\s*\2\s*;\s*vanh khan o ngoai dai dien cho thanh gieng rong ({_NUMBER})\s*\2\s*\.?)?',
        text)
    if not match:
        return None
    radius, unit, width = (value.replace(',', '.') for value in match.groups()[:3])
    dimensions = (Fraction(radius), Fraction(width))
    if min(dimensions) <= 0:
        return None
    if match[4] and tuple(Fraction(value.replace(',', '.')) for value in match.groups()[3:]) != dimensions:
        return None
    return _word_problem_plan('Diện tích thành giếng', 'Tìm phần diện tích giữa hai đường tròn cùng tâm.', [
        ('Tìm bán kính đến mép ngoài', 'Bán kính ngoài gồm bán kính miệng giếng và bề rộng thành giếng.',
         'Cộng bán kính miệng giếng với bề rộng thành.', f'{radius}+{width}', unit),
        ('Tìm diện tích thành giếng', 'Diện tích phần thành là diện tích hình tròn ngoài trừ diện tích miệng giếng.',
         'Tính hiệu hai bình phương bán kính rồi nhân với 3,14.',
         f'({{s0}}*{{s0}}-{radius}*{radius})*3.14', unit + '²'),
    ])


def _circle_areas(text):
    from app.tutoring.short_math import _NUMBER, _word_problem_plan

    flowerbed = re.fullmatch(
        rf'mot bon hoa hinh tron co duong kinh ({_NUMBER}) m\. o chinh giua bon hoa nguoi ta '
        rf'xay mot be nuoc nho hinh tron co ban kinh ({_NUMBER}) m\. '
        r'tinh dien tich phan dat con lai de trong hoa[.?]?', text)
    pond = re.fullmatch(
        rf'mot khu dat hinh chu nhat co chieu dai ({_NUMBER}) m, chieu rong ({_NUMBER}) m\. '
        rf'nguoi ta dao mot cai ao hinh tron o giua khu dat co ban kinh ({_NUMBER}) m\. '
        r'tinh dien tich phan dat con lai[.?]?', text)
    if not flowerbed and not pond:
        return None
    values = [value.replace(',', '.') for value in (flowerbed or pond).groups()]
    if min(map(Fraction, values)) <= 0:
        return None
    if flowerbed:
        diameter, radius = values
        if Fraction(radius) * 2 >= Fraction(diameter):
            return None
        rows = [
            ('Tìm bán kính bồn hoa', 'Đề cho đường kính của bồn hoa.',
             'Chia đường kính cho hai để tìm bán kính.', f'{diameter}/2', 'm'),
            ('Tìm diện tích bồn hoa', 'Bồn hoa có dạng hình tròn.',
             'Nhân bán kính với chính nó rồi nhân với 3,14.', '{s0}*{s0}*3.14', 'm²'),
        ]
        whole = '{s1}'
    else:
        length, width, radius = values
        if Fraction(radius) * 2 > min(Fraction(length), Fraction(width)):
            return None
        rows = [('Tìm diện tích khu đất', 'Khu đất có dạng hình chữ nhật.',
                 'Nhân chiều dài với chiều rộng.', f'{length}*{width}', 'm²')]
        whole = '{s0}'
    water = '{s' + str(len(rows)) + '}'
    rows += [
        ('Tìm diện tích phần mặt nước', 'Phần mặt nước có dạng hình tròn.',
         'Nhân bán kính mặt nước với chính nó rồi nhân với 3,14.', f'{radius}*{radius}*3.14', 'm²'),
        ('Tìm diện tích đất còn lại', 'Phần mặt nước nằm bên trong phần diện tích ban đầu.',
         'Trừ diện tích mặt nước khỏi diện tích ban đầu.', f'{whole}-{water}', 'm²'),
    ]
    return _word_problem_plan('Diện tích đất còn lại', 'Tính diện tích đất sau khi trừ phần mặt nước.', rows)


def _rectangle_fraction(text):
    from app.tutoring.short_math import _NUMBER, _word_problem_plan

    field = re.fullmatch(
        rf'mot thua ruong hinh chu nhat co chu vi la ({_NUMBER}) m, chieu rong bang (\d{{1,3}})/(\d{{1,3}}) chieu dai\. '
        r'(?:(?:a[.)]\s*)?(tinh dien tich thua ruong(?: do)?)[.?](?: |$))?'
        rf'(?:(?:b[.)]\s*)?nguoi ta trong lua tren thua ruong do, trung binh cu ({_NUMBER}) m² thu hoach duoc ({_NUMBER}) kg thoc\. '
        r'hoi ca thua ruong thu hoach duoc bao nhieu kg thoc\?)?', text)
    garden = re.fullmatch(
        rf'mot manh vuon hinh chu nhat co chieu dai ({_NUMBER}) m, chieu rong bang (\d{{1,3}})/(\d{{1,3}}) chieu dai\. '
        rf'nguoi ta danh ({_NUMBER})% dien tich manh vuon de trong hoa, phan con lai trong rau\. '
        r'tinh dien tich phan dat trong rau[.?]?', text)
    if field and field[4] is None and field[5] is None:
        return None
    if not field and not garden:
        return None
    amount, a, b = (value.replace(',', '.') for value in (field or garden).groups()[:3])
    if Fraction(amount) <= 0 or not 0 < int(a) < int(b):
        return None
    if field:
        rows = [
            ('Tìm nửa chu vi', 'Nửa chu vi là tổng chiều dài và chiều rộng.',
             'Chia chu vi cho hai.', f'{amount}/2', 'm'),
            ('Tìm chiều dài', 'Dùng tử số chỉ số phần chiều rộng và mẫu số chỉ số phần chiều dài.',
             'Chia nửa chu vi cho tổng số phần, rồi nhân với số phần chiều dài.', f'{{s0}}/({a}+{b})*{b}', 'm'),
        ]
        length = '{s1}'
    else:
        rows = []
        length = amount
    offset = len(rows)
    area = '{s' + str(offset + 1) + '}'
    rows += [
        ('Tìm chiều rộng', 'Chiều rộng bằng phân số đã cho của chiều dài.',
         'Nhân chiều dài với tử số rồi chia cho mẫu số.', f'{length}*{a}/{b}', 'm'),
        ('Tìm diện tích hình chữ nhật', 'Hai cạnh đều có đơn vị mét.',
         'Nhân chiều dài với chiều rộng.', f'{length}*{{s{offset}}}', 'm²'),
    ]
    final_steps = ()
    if garden:
        rate = garden[4].replace(',', '.')
        if not 0 <= Fraction(rate) <= 100:
            return None
        rows.append(('Tìm diện tích đất trồng rau', 'Đất trồng rau là phần còn lại sau khi dành đất trồng hoa.',
                     'Lấy diện tích cả vườn trừ diện tích tính theo tỉ lệ trồng hoa.', f'{area}-{area}*{rate}/100', 'm²'))
    elif field[5] is not None:
        sample_area, mass = (value.replace(',', '.') for value in field.groups()[4:])
        if min(Fraction(sample_area), Fraction(mass)) <= 0:
            return None
        rows.append(('Tìm lượng thóc thu hoạch', 'Đề cho lượng thóc thu hoạch trên một diện tích mẫu.',
                     'Chia diện tích ruộng cho diện tích mẫu rồi nhân với lượng thóc tương ứng.', f'{area}/{sample_area}*{mass}', 'kg'))
        final_steps = (offset + 1, offset + 2) if field[4] else ()
    return _word_problem_plan('Diện tích hình chữ nhật', 'Dùng mối quan hệ giữa chiều rộng và chiều dài.', rows,
                              final_steps=final_steps)


def _basic_geometry(text, options):
    from app.tutoring.short_math import _NUMBER, _result

    n, u = _NUMBER, r'(m|dm|cm|mm)'
    problems = [
        (rf'hinh tron co ban kinh r\s*=\s*({n}) {u} thi dien tich hinh tron la:', '{a}*{a}*3.14', '²', 'Tính diện tích hình tròn', 'Nhân bán kính với chính nó rồi nhân với 3,14.'),
        (rf'dien tich hinh tron co duong kinh ({n}) {u} la:', '({a}/2)*({a}/2)*3.14', '²', 'Tính diện tích hình tròn', 'Tìm bán kính bằng cách chia đường kính cho hai, rồi dùng công thức diện tích.'),
        (rf'chu vi hinh tron co duong kinh d\s*=\s*({n}) {u} la:', '{a}*3.14', '', 'Tính chu vi hình tròn', 'Nhân đường kính với 3,14.'),
        (rf'(?:hinh tron co ban kinh ({n}) {u} thi chu vi cua no|chu vi cua mot mat ban hinh tron co ban kinh ({n}) {u}) la:', '{a}*2*3.14', '', 'Tính chu vi hình tròn', 'Gấp đôi bán kính để tìm đường kính rồi nhân với 3,14.'),
        (rf'ban kinh hinh tron co chu vi c\s*=\s*({n}) {u} la:', '{a}/3.14/2', '', 'Tính bán kính hình tròn', 'Chia chu vi cho 3,14 để tìm đường kính rồi chia cho hai.'),
        (rf'(?:mot )?hinh tam giac (?:co )?(?:do dai )?day ({n}) {u} va chieu cao ({n}) \2\. dien tich hinh tam giac do la:', '{a}*{b}/2', '²', 'Tính diện tích tam giác', 'Nhân đáy với chiều cao rồi chia cho hai.'),
        (rf'dien tich hinh tam giac co do dai day ({n}) {u} va chieu cao ({n}) \2 la:', '{a}*{b}/2', '²', 'Tính diện tích tam giác', 'Nhân đáy với chiều cao rồi chia cho hai.'),
        (rf'dien tich hinh tam giac vuong co hai canh goc vuong dai ({n}) {u} va ({n}) \2 la:', '{a}*{b}/2', '²', 'Tính diện tích tam giác vuông', 'Hai cạnh vuông góc đóng vai trò đáy và chiều cao. Nhân hai cạnh rồi chia cho hai.'),
        (rf'mot hinh tam giac co dien tich ({n}) {u}², do dai day la ({n}) \2\. chieu cao cua tam giac do la:', '{a}*2/{b}', '', 'Tính chiều cao tam giác', 'Nhân diện tích với hai rồi chia cho đáy tương ứng.'),
        (rf'hinh thang co dien tich ({n}) {u}², chieu cao ({n}) \2\. tong do dai hai day cua hinh thang la:', '{a}*2/{b}', '', 'Tính tổng hai đáy hình thang', 'Nhân diện tích với hai rồi chia cho chiều cao.'),
        (rf'mot hinh thang co do dai hai day lan luot la ({n}) {u} va ({n}) \2, chieu cao ({n}) \2\. dien tich hinh thang do la:', '({a}+{b})*{c}/2', '²', 'Tính diện tích hình thang', 'Lấy tổng hai đáy nhân với chiều cao rồi chia cho hai.'),
    ]
    for pattern, template, power, title, how in problems:
        match = re.fullmatch(pattern, text)
        if not match:
            continue
        a, unit, *rest = [item.replace(',', '.') for item in match.groups() if item is not None]
        if min(map(Fraction, (a, *rest))) <= 0:
            return None
        values = dict(zip('abc', [a, *rest]))
        return _result(title, 'Dùng công thức phù hợp với đại lượng đề hỏi.', how, template.format(**values), options, unit + power)
    return None


def _derived_geometry(text):
    from app.tutoring.short_math import _NUMBER, _result, _word_problem_plan

    n = _NUMBER
    trapezoid = re.fullmatch(
        rf'cho hinh thang ([a-z])([a-z])([a-z])([a-z]) co day be \1\2 = ({n}) cm, day lon \3\4 = ({n}) cm\. '
        r'chieu cao hinh thang bang trung binh cong cua hai day\. '
        rf'(?:tinh dien tich hinh thang \1\2\3\4\.|keo dai canh \4\3 them mot doan \3([a-z]) = ({n}) cm '
        r'de duoc hinh thang moi \1\s*\2\s*\7\s*\4\. tinh dien tich tam giac \2\3\7\.)', text)
    if trapezoid:
        if len(set(trapezoid.groups()[:4])) != 4:
            return None
        a, b = [item.replace(',', '.') for item in trapezoid.groups()[4:6]]
        if not 0 < Fraction(a) < Fraction(b):
            return None
        height = f'({a}+{b})/2'
        if trapezoid[8]:
            extension = trapezoid[8].replace(',', '.')
            if trapezoid[7] in trapezoid.groups()[:4] or Fraction(extension) <= 0:
                return None
            expression = f'({height})*{extension}/2'
            how = 'Tìm chiều cao hình thang bằng trung bình cộng hai đáy. Đoạn kéo dài nằm cùng đường thẳng với đáy lớn nên dùng được chiều cao đó.'
        else:
            expression = f'({a}+{b})*({height})/2'
            how = 'Tìm chiều cao bằng trung bình cộng hai đáy rồi tính diện tích hình thang.'
        return _result('Tính diện tích theo chiều cao chung', 'Đề xác định chiều cao từ hai đáy.', how, expression, [], 'cm²', reading_first=True)

    extension = re.fullmatch(
        rf'cho tam giac ([a-z])([a-z])([a-z]) co dien tich ({n}) cm², day \2\3 = ({n}) cm\. '
        rf'(?:tinh chieu cao \1[a-z] cua tam giac \1\s*\2\s*\3\.|keo dai day \2\3 ve phia \3 mot doan \3([a-z]) = ({n}) cm\. '
        r'tinh dien tich tam giac \1\s*\3\s*\6\.)', text)
    if extension:
        if len(set(extension.groups()[:3])) != 3:
            return None
        area, base = [item.replace(',', '.') for item in extension.groups()[3:5]]
        if min(map(Fraction, (area, base))) <= 0:
            return None
        height = f'{area}*2/{base}'
        if extension[7]:
            length = extension[7].replace(',', '.')
            if extension[6] in extension.groups()[:3] or Fraction(length) <= 0:
                return None
            return _result('Tính diện tích tam giác mới', 'Hai đáy thẳng hàng nên hai tam giác dùng cùng chiều cao.',
                           'Tìm chiều cao từ diện tích và đáy ban đầu. Dùng chiều cao đó với đoạn kéo dài để tính diện tích.',
                           f'({height})*{length}/2', [], 'cm²', reading_first=True)
        return _result('Tìm chiều cao tam giác', 'Diện tích bằng nửa tích của đáy và chiều cao.',
                       'Nhân diện tích với hai rồi chia cho đáy tương ứng.', height, [], 'cm', reading_first=True)

    rectangle = re.fullmatch(
        rf'cho hinh chu nhat ([a-z])([a-z])([a-z])([a-z]) co chieu dai \1\2 = ({n}) cm, chieu rong \2\3 = ({n}) cm\. '
        rf'tren canh \1\2 lay diem ([a-z]) sao cho \1\7 = ({n}) cm\. '
        r'tinh dien tich hinh (chu nhat \1\2\3\4|thang \1\7\3\4)\.', text)
    if rectangle:
        a, b, part = [rectangle[i].replace(',', '.') for i in (5, 6, 8)]
        if not 0 < Fraction(part) < Fraction(a) or Fraction(b) <= 0 or len(set((*rectangle.groups()[:4], rectangle[7]))) != 5:
            return None
        whole = rectangle[9].startswith('chu nhat')
        return _result('Tính diện tích hình chữ nhật' if whole else 'Tính diện tích hình thang',
                       'Dùng hai cạnh vuông góc đã cho.' if whole else 'Cạnh song song với đáy lớn nằm trên cạnh hình chữ nhật.',
                       'Nhân chiều dài với chiều rộng.' if whole else 'Cộng đáy bé với đáy lớn rồi nhân chiều rộng và chia cho hai.',
                       f'{a}*{b}' if whole else f'({a}+{part})*{b}/2', [], 'cm²', reading_first=True)

    split = re.fullmatch(
        rf'cho hinh tam giac ([a-z])([a-z])([a-z]) co day \2\3 = ({n}) cm, chieu cao \1[a-z] = ({n}) cm\. '
        rf'tren canh \2\3 lay diem ([a-z]) sao cho \2\6 = (\d{{1,3}}/[1-9]\d{{0,2}}) \2\3\. '
        r'tinh dien tich tam giac (\1\2\3|\1\2\6 va dien tich tam giac \1\6\3)\.', text)
    if split:
        base, height, ratio = [value.replace(',', '.') for value in (split[4], split[5], split[7])]
        if min(Fraction(base), Fraction(height)) <= 0 or not 0 < Fraction(ratio) < 1 or len(set((*split.groups()[:3], split[6]))) != 4:
            return None
        why = 'Các đáy nằm trên cùng đường thẳng nên chiều cao từ đỉnh chung giữ nguyên.'
        how = 'Nhân đáy tương ứng với chiều cao rồi chia cho hai.'
        if ' va ' not in split[8]:
            return _result('Tính diện tích tam giác', why, how, f'{base}*{height}/2', [], 'cm²', reading_first=True)
        return _word_problem_plan('Tính diện tích hai tam giác', 'Dùng hai phần của đáy ban đầu.',
            [
                ('Tìm phần đáy thứ nhất', 'Đề cho phần đáy thứ nhất theo phân số của cả đáy.', 'Nhân đáy với phân số đã cho.', f'{base}*({ratio})', 'cm'),
                ('Tính diện tích tam giác thứ nhất', why, how, f'{{s0}}*{height}/2', 'cm²'),
                ('Tính diện tích tam giác thứ hai', why, 'Trừ phần đáy thứ nhất khỏi đáy ban đầu rồi dùng công thức diện tích.',
                 f'({base}-{{s0}})*{height}/2', 'cm²'),
            ], final_steps=(1, 2))

    plot = re.fullmatch(
        rf'mot manh dat hinh thang co day lon ({n}) m, day be bang (\d{{1,3}}/[1-9]\d{{0,2}}) day lon, '
        rf'chieu cao bang ({n}) m\. nguoi ta su dung ({n})% dien tich manh dat de lam nha\. '
        r'tinh dien tich phan dat lam nha\.', text)
    if plot:
        base, ratio, height, rate = [value.replace(',', '.') for value in plot.groups()]
        if min(Fraction(base), Fraction(height)) <= 0 or not 0 < Fraction(ratio) < 1 or Fraction(rate) > 100:
            return None
        return _word_problem_plan('Tính diện tích đất xây nhà', 'Tính diện tích hình thang rồi lấy phần dùng để xây nhà.', [
            ('Tính đáy bé', 'Đáy bé bằng phân số đã cho của đáy lớn.', 'Nhân đáy lớn với phân số.', f'{base}*({ratio})', 'm'),
            ('Tính diện tích mảnh đất', 'Mảnh đất có dạng hình thang.', 'Cộng hai đáy, nhân chiều cao rồi chia cho hai.', f'({base}+{{s0}})*{height}/2', 'm²'),
            ('Tính diện tích xây nhà', 'Tỉ lệ đã cho tính trên diện tích cả mảnh đất.', 'Nhân phần trăm với diện tích rồi chia cho một trăm.', f'{{s1}}*{rate}/100', 'm²'),
        ])


def _geometry_with_parts(text):
    match = re.fullmatch(r'(cho hinh (?:thang|chu nhat|tam giac) .+?\.|cho tam giac .+?\.) a[.)]\s*(.+?) b[.)]\s*(.+)', text)
    if not match:
        return None
    first, second = (_derived_geometry(match[1] + ' ' + match[index]) for index in (2, 3))
    if first is None or second is None:
        return None
    offset = len(first['steps'])
    for step in second['steps']:
        step['expression'] = re.sub(r'\{s(\d+)\}',
                                    lambda ref: '{s' + str(int(ref[1]) + offset) + '}', step['expression'])
    first_final = first.get('finalAnswerSteps') or (first['finalAnswerStep'],)
    second_final = second.get('finalAnswerSteps') or (second['finalAnswerStep'],)
    return dict(topic='Giải bài hình học theo từng ý', goal='Dùng dữ kiện chung để giải lần lượt từng ý.',
                steps=[*first['steps'], *second['steps']], readingFirst=True,
                finalAnswerStep=None, finalAnswerSteps=(*first_final, *(offset + i for i in second_final)))


def verified_plan(text, options):
    from app.tutoring.short_math import _NUMBER, _result, _plan, _measurement_expression
    from app.tutoring.math_knowledge import normalized_units
    text = normalized_units(text)
    if options and (plan := _basic_geometry(text, options)):
        return plan
    if not options and (plan := crossing_paths_plan(text) or _stadium_area(text) or _garden_crop_percentages(text)
                        or _trapezoid_harvest(text) or _well_rim_area(text) or _circle_areas(text) or _rectangle_fraction(text) or _derived_geometry(text) or _geometry_with_parts(text)):
        return plan
    wheel = re.fullmatch(
        rf'mot banh xe hinh tron co duong kinh ({_NUMBER}) m\. khi banh xe lan tren dat ({_NUMBER}) vong '
        r'thi di duoc quang duong dai(?::| bao nhieu\?)', text)
    if wheel and min(Fraction(value.replace(',', '.')) for value in wheel.groups()) > 0:
        diameter, turns = (value.replace(',', '.') for value in wheel.groups())
        return _result('Tìm quãng đường bánh xe lăn', 'Một vòng lăn ứng với một chu vi bánh xe.',
                       'Nhân đường kính với 3,14, rồi nhân với số vòng lăn.', f'{diameter}*3.14*{turns}', options, 'm')
    length_unit = r'(km|m|dm|cm|mm)'
    square = re.fullmatch(
        r'(?:nguoi ta vua xay dung mot nha may xu li rac thai tren |co )?'
        r'mot khu dat (?:dang )?hinh vuong canh\s+(' + _NUMBER + r')\s*m\. '
        r'hoi (?:khu dat do co dien tich|dien tich khu dat do) la bao nhieu ha\?', text)
    if square and not options:
        side = square[1].replace(',', '.')
        if Fraction(side) <= 0:
            return None
        area = _plan('Tính diện tích khu đất', 'Diện tích hình vuông bằng cạnh nhân với cạnh.',
                     'Dùng chiều dài cạnh tính theo mét để tìm diện tích theo mét vuông.',
                     expression=f'{side}*{side}', unit='m²')['steps'][0]
        hectares = _plan('Đổi diện tích sang héc-ta', 'Một héc-ta bằng mười nghìn mét vuông.',
                         'Chia diện tích theo mét vuông cho mười nghìn.',
                         expression='{s0}/10000', unit='ha')['steps'][0]
        area['solutionSentence'] = 'Diện tích khu đất theo mét vuông là:'
        hectares['solutionSentence'] = 'Diện tích khu đất theo héc-ta là:'
        return dict(topic='Diện tích hình vuông', goal='Tính diện tích khu đất theo héc-ta.',
                    steps=[area, hectares], finalAnswerStep=1)

    garden = re.fullmatch(
        r'mot manh vuon co dien tich (' + _NUMBER + r')\s*m², nguoi ta danh '
        r'(\d{1,3}/[1-9]\d{0,2}) dien tich trong dua chuot, '
        r'(\d{1,3}/[1-9]\d{0,2}) dien tich trong ca rot, con lai la dien tich trong bong cai xanh\. '
        r'tinh dien tich trong moi loai cay o manh vuon do\?', text)
    if garden and not options:
        total, first, second = [value.replace(',', '.') for value in garden.groups()]
        if Fraction(total) <= 0 or min(Fraction(first), Fraction(second)) <= 0 or Fraction(first) + Fraction(second) >= 1:
            return None
        steps = []
        for crop, expression, method in [
            ('dưa chuột', f'{total}*({first})', 'Nhân diện tích cả vườn với phân số dành cho dưa chuột.'),
            ('cà rốt', f'{total}*({second})', 'Nhân diện tích cả vườn với phân số dành cho cà rốt.'),
            ('bông cải xanh', f'{total}-{{s0}}-{{s1}}', 'Lấy diện tích cả vườn trừ hai phần đất đã tính.'),
        ]:
            title = f'Tính diện tích trồng {crop}'
            step = _plan(title, method, 'Ghi kết quả theo mét vuông.',
                         expression=expression, unit='m²')['steps'][0]
            step['solutionSentence'] = f'Diện tích trồng {crop} là:'
            steps.append(step)
        return dict(topic='Diện tích theo phân số', goal='Tính diện tích trồng từng loại cây.',
                    steps=steps, finalAnswerSteps=(0, 1, 2))

    rectangle = re.fullmatch(r'hinh chu nhat dai (' + _NUMBER + r') ' + length_unit +
        r', rong (' + _NUMBER + r') \2\. tinh (chu vi|dien tich) hinh chu nhat theo (\2²?)\.', text)
    if rectangle:
        length, unit, width, requested, target = rectangle.groups()
        perimeter = requested == 'chu vi'
        if target != (unit if perimeter else unit + '²') or min(Fraction(v.replace(',', '.')) for v in (length, width)) <= 0:
            return None
        length, width = [v.replace(',', '.') for v in (length, width)]
        return _result('Tính chu vi hình chữ nhật' if perimeter else 'Tính diện tích hình chữ nhật',
            'Chu vi đo độ dài đường bao quanh; cần cộng chiều dài và chiều rộng rồi tính cả hai cặp cạnh.'
            if perimeter else 'Diện tích đo phần mặt phẳng bên trong hình. Hai kích thước trong đề đã cùng đơn vị.',
            'Cộng chiều dài với chiều rộng rồi nhân tổng với hai.' if perimeter else
            'Lấy chiều dài nhân chiều rộng. Đáp số có đơn vị đo diện tích.',
            f'({length}+{width})*2' if perimeter else f'{length}*{width}', options, target, reading_first=True)

    triangle = re.fullmatch(
        rf'(?:mot )?hinh tam giac co (?:do dai )?day (?:la )?({_NUMBER})\s*{length_unit}'
        rf' va chieu cao (?:la )?({_NUMBER})\s*\2\. '
        r'(?:tinh dien tich (?:cua )?(?:hinh )?tam giac[.?]|'
        r'(?:vay |hoi )?dien tich (?:cua )?(?:hinh )?tam giac la(?: bao nhieu\?|:))', text)
    if triangle:
        base, unit, height = triangle.groups()
        base, height = (value.replace(',', '.') for value in (base, height))
        if min(Fraction(base), Fraction(height)) <= 0:
            return None
        return _result('Tính diện tích tam giác', 'Đáy và chiều cao trong đề đã cùng đơn vị.',
                       'Nhân độ dài đáy với chiều cao tương ứng rồi chia cho hai.',
                       f'{base}*{height}/2', options, unit + '²', reading_first=True)

    cube = re.fullmatch(r'hinh lap phuong canh (' + _NUMBER + r') ' + length_unit + r'\. tinh the tich theo \2³\.', text)
    box = re.fullmatch(r'(?:mot )?(?:hinh )?hop chu nhat dai (' + _NUMBER + r') ' + length_unit +
        r', rong (' + _NUMBER + r')(?: \2)? va cao (' + _NUMBER + r') \2\. tinh the tich (?:hinh )?hop theo \2³\.', text)
    if cube or box:
        length, unit = (cube or box).groups()[:2]
        dimensions = [length, *(box.groups()[2:] if box else (length, length))]
        if any(Fraction(v.replace(',', '.')) <= 0 for v in dimensions):
            return None
        return _result('Tính thể tích', 'Thể tích cho biết khối chứa được bao nhiêu đơn vị khối.',
            'Nhân chiều dài, chiều rộng và chiều cao. Với hình lập phương, ba kích thước đều bằng cạnh.',
            '*'.join(v.replace(',', '.') for v in dimensions), options, unit + '³', reading_first=True)
    rice = re.fullmatch(r'gia dinh ([a-z]{1,20}) co mot thua ruong dang hinh chu nhat co chieu dai (' + _NUMBER +
        r') m, chieu dai gap (' + _NUMBER + r') lan chieu rong\. gia dinh \1 trong lua tren thua ruong do\. '
        r'cu (' + _NUMBER + r') m² thu hoach duoc (\d{1,3}/[1-9]\d{0,2}) kg thoc\. hoi: '
        r'a\) gia dinh \1 thu duoc bao nhieu ta thoc tren thua ruong do\? '
        r'b\) biet moi kg thoc duoc mua voi gia la (' + _NUMBER +
        r') dong\. vay neu ban het so thoc do thi gia dinh \1 thu duoc bao nhieu tien\?', text)
    if rice:
        if options:
            return None
        length, ratio, area, amount, price = [item.replace(',', '.') for item in rice.groups()[1:]]
        if any(Fraction(value) <= 0 for value in (length, ratio, area, amount, price)) or Fraction(ratio) < 1:
            return None
        steps = []
        for title, why, how, expression, unit, sentence in [
            ('Tính chiều rộng', 'Chiều dài gấp một số lần chiều rộng. Muốn tìm chiều rộng cần chia chiều dài cho số lần đó.',
             'Lấy chiều dài chia số lần đã cho, giữ đơn vị mét.', f'{length}/{ratio}', 'm', 'Chiều rộng thửa ruộng là:'),
            ('Tính diện tích ruộng', 'Ruộng hình chữ nhật có diện tích bằng chiều dài nhân chiều rộng.',
             'Nhân chiều dài với chiều rộng vừa tìm.', f'{length}*{{s0}}', 'm²', 'Diện tích thửa ruộng là:'),
            ('Tính khối lượng thóc', 'Năng suất được ghi rõ bằng ki lô gam trên một nhóm diện tích.',
             'Chia diện tích ruộng cho diện tích một nhóm rồi nhân năng suất.', f'{{s1}}/{area}*({amount})', 'kg', 'Khối lượng thóc thu hoạch là:'),
            ('Đổi sang tạ', 'Câu đầu hỏi khối lượng bằng tạ. Một tạ bằng một trăm ki lô gam.',
             'Chia khối lượng theo ki lô gam cho một trăm.', '{s2}/100', 'tạ', 'Khối lượng thóc tính theo tạ là:'),
            ('Tính tiền bán thóc', 'Đơn giá áp dụng cho mỗi ki lô gam, nên dùng khối lượng theo ki lô gam.',
             'Lấy khối lượng ở bước tính ki lô gam nhân đơn giá.', f'{{s2}}*{price}', 'đồng', 'Số tiền bán thóc là:'),
        ]:
            step = _plan(title, why, how, expression=expression, unit=unit)['steps'][0]
            step['solutionSentence'] = sentence
            steps.append(step)
        return dict(topic='Diện tích, năng suất và tiền bán thóc', goal='Tính hai ý với đơn vị năng suất đã xác nhận.', steps=steps, finalAnswerStep=4)
    difference = re.fullmatch(r'tong dien tich hai manh dat trong khoai tay va ngo la (.+?)\. '
        r'dien tich manh dat trong khoai tay nho hon dien tich manh dat trong ngo la\s*(' + _NUMBER +
        r') m²\. vay dien tich manh dat trong khoai tay la:', text)
    if difference:
        total = _measurement_expression(difference[1], 'm²')
        if total is None:
            return None
        from app.tutoring.lesson import calculate_exact
        if not 0 < Fraction(difference[2].replace(',', '.')) < calculate_exact(total):
            return None
        why = 'Hai mảnh đất có tổng và hiệu đã biết. Bớt phần chênh lệch khỏi tổng thì còn hai phần bằng nhau, mỗi phần bằng diện tích mảnh nhỏ.'
        how = 'Đổi tổng diện tích về mét vuông, trừ hiệu rồi chia đôi. Đối chiếu với từng lựa chọn cùng đơn vị.'
        return _result('Tìm diện tích mảnh đất nhỏ', why, how,
            f'(({total})-{difference[2].replace(",", ".")})/2', options, 'm²')
    match = re.fullmatch(r'mot khu dat dang hinh chu nhat co chieu dai (' + _NUMBER +
        r') m, chieu rong bang (\d{1,3}/[1-9]\d{0,2}) chieu dai\. '
        r'hoi khu dat do co dien tich la bao nhieu ha\?', text)
    if match:
        length, share = match.groups()
        if Fraction(length.replace(',', '.')) <= 0 or not 0 < Fraction(share) <= 1:
            return None
        expression = f'{length.replace(",", ".")}*({share})'
        result = _result('Chọn diện tích khu đất',
            'Đối chiếu diện tích đã tính theo héc-ta với các phương án của đề.',
            'Giữ cùng đơn vị héc-ta khi đối chiếu kết quả.',
            f'{expression}*{length.replace(",", ".")}/10000', options, 'ha')
        if result is None:
            return None
        descriptions = [
            ('Tìm chiều rộng', 'Chiều rộng là một phần của chiều dài. Chia chiều dài theo mẫu số rồi lấy số phần mà tử số chỉ.',
             'Lấy chiều dài nhân phân số đã cho. Hai kích thước đều phải dùng đơn vị mét.', expression, 'm'),
            ('Tính diện tích khu đất', 'Hình chữ nhật gồm các hàng có cùng chiều rộng. Diện tích bằng chiều dài nhân chiều rộng vừa tìm.',
             'Lấy chiều dài nhân kết quả bước trước. Hai độ dài dùng mét nên diện tích dùng mét vuông.',
             f'{length.replace(",", ".")}*{{s0}}', 'm²'),
            ('Đổi diện tích sang héc-ta', 'Đề hỏi diện tích bằng héc-ta, còn bước trước tính bằng mét vuông. Cần đổi cách biểu diễn cùng một diện tích.',
             'Mỗi héc-ta bằng mười nghìn mét vuông. Chia diện tích vừa tìm cho mười nghìn rồi ghi đúng đơn vị.', '{s1}/10000', 'ha'),
        ]
        steps = []
        for title, why, how, expr, unit in descriptions:
            step = _plan(title, why, how, expression=expr, unit=unit)['steps'][0]
            step['solutionSentence'] = {'m': 'Chiều rộng khu đất là:', 'm²': 'Diện tích khu đất theo mét vuông là:', 'ha': 'Diện tích khu đất theo héc-ta là:'}[unit]
            steps.append(step)
        if options:
            steps.append(result['steps'][0])
        return dict(topic='Diện tích hình chữ nhật', goal='Tính diện tích và đổi về đơn vị đề yêu cầu.', steps=steps, finalAnswerStep=2)

    # Per-area prices and yields need their full rate and unit, not just the
    # rectangle dimensions. Never infer a missing crop-yield unit from an answer.
    floor = re.fullmatch(r'mot nen nha hinh chu nhat co chieu dai (' + _NUMBER +
        r')m, chieu rong bang (\d{1,3}/[1-9]\d{0,2}) chieu dai\. nguoi ta lat nen nha do bang cac vien gach hinh vuong canh (' + _NUMBER +
        r')dm\. a\) hoi can mua bao nhieu vien gach de lat kin nen nha do\? b\) biet rang (' + _NUMBER +
        r')m² loai gach do gia (' + _NUMBER + r') dong, hoi can bao nhieu tien de lat nen nha\? '
        r'\(dien tich phan mach vua khong dang ke\)\.', text)
    harvest = re.fullmatch(r'mot manh ruong hinh chu nhat co chieu dai (' + _NUMBER +
        r')m, chieu rong bang (\d{1,3}/[1-9]\d{0,2}) chieu dai\. a\. tinh dien tich manh ruong do\? '
        r'b\. nguoi ta trong san tren manh ruong do, biet rang cu (' + _NUMBER + r')m² thi thu hoach duoc (' + _NUMBER +
        r')kg san\. hoi tren ca manh ruong do thu hoach duoc bao nhieu ta san\?', text)
    wood = re.fullmatch(r'chu ([a-z]{1,20}) thue mot so nguoi tho lat san go cho nen nha hinh chu nhat dai (' + _NUMBER +
        r')\s*m va chieu rong (' + _NUMBER + r')\s*m\. cu (' + _NUMBER + r')\s*m² san go (?:chu )?phai tra (' + _NUMBER +
        r') dong \(gom ca tien san go va tien cong\)\. hoi chu \1 can tra bao nhieu tien de lat nen can nha do\.', text)
    if floor or harvest or wood:
        if (floor or harvest) and options:
            return None
        values = [item.replace(',', '.') for item in ((floor or harvest).groups() if not wood else wood.groups()[1:])]
        if any(Fraction(item) <= 0 for item in values) or (not wood and Fraction(values[1]) > 1):
            return None
        if wood:
            length, width, rate_area, price = values
            descriptions = [
                ('Tính diện tích nền nhà', 'Muốn tính tiền lát sàn, trước hết cần biết diện tích hình chữ nhật.',
                 'Nhân chiều dài với chiều rộng, cùng dùng đơn vị mét.', f'{length}*{width}', 'm²', 'Diện tích nền nhà là:'),
                ('Tính tiền lát sàn', 'Đơn giá trong đề áp dụng cho một nhóm diện tích, gồm cả vật liệu và tiền công.',
                 'Chia diện tích nền cho diện tích của một nhóm, rồi nhân với giá một nhóm.', f'{{s0}}/{rate_area}*{price}', 'đồng', 'Số tiền cần trả là:'),
            ]
            checked = _result('Chọn số tiền', 'Đối chiếu số tiền vừa tính với các phương án.',
                'Giữ đúng đơn vị đồng khi so sánh.', f'{length}*{width}/{rate_area}*{price}', options, 'dong')
            if checked is None:
                return None
        else:
            length, share = values[:2]
            subject = 'nền nhà' if floor else 'mảnh ruộng'
            descriptions = [
                ('Tính chiều rộng', 'Chiều rộng bằng phân số đã cho của chiều dài.',
                 'Lấy chiều dài nhân phân số chỉ chiều rộng.', f'{length}*({share})', 'm', f'Chiều rộng {subject} là:'),
                ('Tính diện tích', 'Diện tích hình chữ nhật bằng tích của hai kích thước cùng đơn vị.',
                 'Nhân chiều dài với chiều rộng vừa tìm.', f'{length}*{{s0}}', 'm²', f'Diện tích {subject} là:'),
            ]
            if floor:
                side, rate_area, price = values[2:]
                descriptions += [
                    ('Tính diện tích một viên gạch', 'Viên gạch hình vuông có diện tích bằng cạnh nhân với cạnh.',
                     'Cạnh dùng đề xi mét nên diện tích viên gạch dùng đề xi mét vuông.', f'{side}*{side}', 'dm²', 'Diện tích một viên gạch là:'),
                    ('Tính số viên gạch', 'Nền nhà được phủ kín bởi các viên gạch như nhau. Cần dùng cùng đơn vị diện tích để chia.',
                     'Đổi diện tích nền từ mét vuông sang đề xi mét vuông, rồi chia cho diện tích một viên.', '{s1}*100/{s2}', 'viên', 'Số viên gạch cần mua là:'),
                    ('Tính tiền lát nền', 'Giá trong đề ứng với một nhóm diện tích, không phải một viên gạch.',
                     'Dùng diện tích nền theo mét vuông chia cho diện tích một nhóm rồi nhân giá của nhóm.', f'{{s1}}/{rate_area}*{price}', 'đồng', 'Số tiền cần trả là:'),
                ]
                # A whole floor cannot use a non-integral number of these tiles.
                from app.tutoring.lesson import calculate_exact
                if calculate_exact(f'{length}*({share})*{length}*100/({side}*{side})').denominator != 1:
                    return None
            else:
                rate_area, yield_kg = values[2:]
                descriptions += [
                    ('Tính lượng sắn theo ki lô gam', 'Năng suất cho biết lượng sắn thu được trên một nhóm diện tích.',
                     'Chia diện tích ruộng cho diện tích một nhóm rồi nhân lượng sắn của nhóm.', f'{{s1}}/{rate_area}*{yield_kg}', 'kg', 'Khối lượng sắn thu hoạch là:'),
                    ('Đổi khối lượng sang tạ', 'Đề yêu cầu trả lời bằng tạ, còn bước trước tính theo ki lô gam.',
                     'Một tạ bằng một trăm ki lô gam. Chia khối lượng vừa tính cho một trăm.', '{s2}/100', 'tạ', 'Khối lượng sắn tính theo tạ là:'),
                ]
        steps = []
        for title, why, how, expr, unit, sentence in descriptions:
            step = _plan(title, why, how, expression=expr, unit=unit)['steps'][0]
            step['solutionSentence'] = sentence
            steps.append(step)
        final = len(steps) - 1
        if wood and options:
            steps.append(checked['steps'][0])
        return dict(topic='Diện tích và đại lượng theo diện tích', goal='Tính đủ các ý của đề với đúng đơn vị.', steps=steps, finalAnswerStep=final)

    one = re.fullmatch(r'nguoi ta muon xay dung mot khu chung cu tren manh dat co dien tich (' + _NUMBER +
        r') ha\. trong do (\d{1,3}/[1-9]\d{0,2}) dien tich dat duoc dung de xay cac toa nha\. '
        r'dien tich con lai lam ho dieu hoa va khu vui choi\. tinh dien tich lam ho dieu hoa va khu vui choi theo don vi m²\.', text)
    two = re.fullmatch(r'bac ([a-z]{1,20}) co (' + _NUMBER + r') ha dat\. bac da dung '
        r'(\d{1,3}/[1-9]\d{0,2}) manh dat de trong ca phe, (\d{1,3}/[1-9]\d{0,2}) dien tich dat de trong dieu\. '
        r'phan dat con lai de xay nha\. hoi bac \1 dung bao nhieu m² dat de xay nha\?', text)
    if not one and not two:
        return None
    if options:
        return None
    amount, shares = (one[1], [one[2]]) if one else (two[2], [two[3], two[4]])
    if Fraction(amount.replace(',', '.')) <= 0 or any(not 0 < Fraction(share) < 1 for share in shares) or sum(map(Fraction, shares)) >= 1:
        return None
    destination = 'làm hồ điều hòa và khu vui chơi' if one else 'xây nhà'
    steps = []
    for title, why, how, expression, unit, sentence in [
        ('Tìm phần diện tích còn lại', 'Coi toàn bộ mảnh đất là một. Phần còn lại ghép với các phần đã dùng vừa đủ toàn bộ.',
         'Viết một thành phân số cùng mẫu thích hợp rồi trừ các phần đã dùng. Phân số kết quả chưa phải diện tích.',
         '1-'+'-'.join(shares), 'phần', 'Phần diện tích còn lại là:'),
        ('Đổi tổng diện tích sang mét vuông', 'Đề cho diện tích bằng héc-ta nhưng yêu cầu kết quả bằng mét vuông, nên cần đổi về cùng đơn vị.',
         'Một héc-ta bằng mười nghìn mét vuông. Nhân tổng diện tích với hệ số này; lượng đất không thay đổi.',
         amount.replace(',', '.')+'*10000', 'm²', 'Tổng diện tích theo mét vuông là:'),
        ('Tính diện tích '+destination, 'Phân số đã tìm chỉ phần còn lại của toàn bộ đất. Nhân diện tích toàn bộ với phân số này để lấy đúng phần cần hỏi.',
         'Lấy tổng diện tích đã đổi nhân phân số còn lại. Giữ chính xác phân số khi tính và ghi đơn vị mét vuông.',
         '{s1}*{s0}', 'm²', 'Diện tích '+destination+' là:'),
    ]:
        step = _plan(title, why, how, expression=expression, unit=unit)['steps'][0]
        step['solutionSentence'] = sentence
        steps.append(step)
    return dict(topic='Diện tích phần đất còn lại', goal='Tìm đúng phần đất còn lại và biểu diễn bằng mét vuông.', steps=steps, finalAnswerStep=2)
