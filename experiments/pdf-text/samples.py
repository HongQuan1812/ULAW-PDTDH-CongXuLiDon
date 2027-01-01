"""Tạo PDF chữ giả kèm đáp án (giá trị, tên cột của từng ô): HTML → PDF bằng Chrome. Tên, điểm đều bịa.
Chạy: python3 samples.py → out/html, out/pdf, out/truth"""
import json, random, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

OUT = Path(__file__).parent / 'out'
SUBJECTS = ['Triết học Mác - Lênin', 'Tin học đại cương', 'Luật Hiến pháp', 'Luật Hành chính', 'Lý luận chung về nhà nước và pháp luật', 'Tâm lý học đại cương', 'Xác suất thống kê', 'Kinh tế vi mô',
            'Giáo dục thể chất 1', 'Tư tưởng Hồ Chí Minh', 'Lịch sử Đảng Cộng sản Việt Nam', 'Phương pháp nghiên cứu khoa học', 'Luật Dân sự 1', 'Luật Hình sự phần chung', 'Tiếng Anh pháp lý 2', 'Logic học',
            'Kỹ năng giao tiếp và đàm phán trong hoạt động nghề luật', 'Nguyên lý kế toán', 'Luật Lao động', 'Công pháp quốc tế']
ENGLISH = ['Constitutional Law', 'Microeconomics', 'Academic Writing', 'Linear Algebra', 'Data Structures', 'Legal Research Methods', 'Statistics', 'World History', 'Philosophy', 'Contract Law']
rng = random.Random(7)
letter = lambda s: 'A' if s >= 8.5 else 'B+' if s >= 8 else 'B' if s >= 7 else 'C+' if s >= 6.5 else 'C' if s >= 5.5 else 'D'


def rows(count, subjects=SUBJECTS):
    """Các dòng điểm: STT, mã, môn, tín chỉ, LT, TH, thang 10, thang 4, điểm chữ."""
    result = []
    for index in range(count):
        score = rng.randint(50, 98) / 10
        result.append([str(index + 1), f'{rng.choice(["LAW", "POL", "ENG"])}{rng.randint(1000, 9999)}', subjects[index % len(subjects)], str(rng.randint(1, 4)),
                       f'{rng.randint(50, 99) / 10:.1f}', f'{rng.randint(50, 99) / 10:.1f}', f'{score:.1f}', f'{score / 2.5:.2f}', letter(score)])
    return result


def table(data, columns, style='', head=None, repeat=True):
    """columns: [(thứ tự trong dòng, [tên cột từng tầng])]; head: HTML của header, không có thì tự dựng một tầng."""
    head = head or '<tr>' + ''.join(f'<th>{names[-1]}</th>' for _, names in columns) + '</tr>'
    body = ''.join('<tr>' + ''.join(f'<td class="c{column}">{row[column]}</td>' for column, _ in columns) + '</tr>' for row in data)
    truth = [{'value': row[column], 'labels': names} for row in data for column, names in columns]
    return f'<table style="{style}" class="{"" if repeat else "once"}"><thead>{head}</thead><tbody>{body}</tbody></table>', truth


FLAT = [(0, ['STT']), (1, ['Mã học phần']), (2, ['Tên học phần']), (3, ['Số tín chỉ']), (6, ['Điểm hệ 10']), (7, ['Điểm hệ 4']), (8, ['Điểm chữ'])]
TIERS = [(0, ['STT']), (1, ['Mã HP']), (2, ['MÔN HỌC']), (3, ['SỐ TC']), (4, ['ĐIỂM', 'LT']), (5, ['ĐIỂM', 'TH']), (6, ['ĐIỂM', 'Hệ 10']), (7, ['ĐIỂM', 'Hệ 4'])]
TIER_HEAD = '<tr><th rowspan=2>STT</th><th rowspan=2>Mã HP</th><th rowspan=2>MÔN HỌC</th><th rowspan=2>SỐ TC</th><th colspan=4>ĐIỂM</th></tr><tr><th>LT</th><th>TH</th><th>Hệ 10</th><th>Hệ 4</th></tr>'
ENG = [(0, ['No.']), (1, ['Course Code']), (2, ['Course Title']), (3, ['Credits']), (6, ['Grade']), (8, ['Letter'])]
PERSON = [('Họ và tên', 'Nguyễn Văn Bình'), ('Mã số sinh viên', '2153801011234'), ('Ngày sinh', '12/05/2003'), ('Ngành', 'Luật')]
person = '<p>' + '</p><p>'.join(f'{label}: <b>{value}</b>' for label, value in PERSON) + '</p>'
person_truth = [{'value': value, 'labels': [label]} for label, value in PERSON]
title = '<h1>BẢNG ĐIỂM SINH VIÊN</h1>'

BASE = '''@page{size:%s;margin:15mm} body{font:%s "%s";margin:0} h1{font-size:1.4em;text-align:center} p{margin:.25em 0}
table{border-collapse:collapse;width:100%%;margin:.8em 0} th,td{padding:%s;text-align:center} .c2{text-align:left} tr{break-inside:avoid} .once thead{display:table-row-group}'''
GRID = 'th,td{border:1px solid #000}'


def page(name, body, truth, css=GRID, size='A4', font='13px', family='Liberation Serif', pad='3px 5px', **more):
    """more: kind (loại trang đúng, mặc định 'text')."""
    (OUT / 'html' / f'{name}.html').write_text(f'<meta charset=utf-8><style>{BASE % (size, font, family, pad)}{css}</style>{body}')
    (OUT / 'truth' / f'{name}.json').write_text(json.dumps({'kind': 'text', 'cells': truth, **more}, ensure_ascii=False))


def garble(text):
    """Chữ Unicode → mã TCVN3 đọc như Latin-1 (lớp chữ của PDF gõ font .VnTime)."""
    source = 'àảãáạăằẳẵắặâầẩẫấậđèẻẽéẹêềểễếệìỉĩíịòỏõóọôồổỗốộơờởỡớợùủũúụưừửữứựỳỷỹýỵĐƯƠÔÂĂÊ'
    target = 'µ¶·¸¹¨»¼½¾Æ©ÇÈÉÊË®ÌÎÏÐÑªÒÓÔÕÖ×ØÜÝÞßáâãä«åæçèé¬êëìíîïñòóô­õö÷øùúûüýþ§¦¥¤¢¡£'
    return text.translate(str.maketrans(source, target))


def make():
    for folder in ('html', 'pdf', 'truth'): (OUT / folder).mkdir(parents=True, exist_ok=True)
    t, a = table(rows(16), FLAT); page('01-ke-du', title + person + t, person_truth + a)
    t, a = table(rows(18), TIERS, head=TIER_HEAD); page('02-hai-tang', title + person + t, person_truth + a, family='Liberation Sans', font='12px')
    t, a = table(rows(70), FLAT); page('03-nhieu-trang-lap-header', title + t, a)
    t, a = table(rows(70), TIERS, head=TIER_HEAD, repeat=False); page('04-nhieu-trang-khong-lap', title + t, a)
    t, a = table(rows(18), FLAT); page('05-chi-ke-ngang', title + person + t, person_truth + a, css='th,td{border-bottom:1px solid #999}', family='Liberation Sans', font='12px', pad='6px')
    t, a = table(rows(18), FLAT); page('06-khong-ke', title + person + t, person_truth + a, css='', pad='3px 8px')
    t, a = table(rows(40), TIERS, head=TIER_HEAD); page('07-chu-nho-sat', title + t, a, font='9px', pad='1px', family='Liberation Sans')
    t, a = table(rows(18), TIERS, head=TIER_HEAD); page('08-kho-ngang', title + person + t, person_truth + a, size='A4 landscape')
    (t1, a1), (t2, a2) = (table(rows(20), [FLAT[0], FLAT[2], FLAT[3], FLAT[4]]) for _ in range(2))
    page('09-hai-bang-canh', title + f'<div style="display:flex;gap:16px"><div style="flex:1">{t1}</div><div style="flex:1">{t2}</div></div>', a1 + a2, font='11px')
    t, a = table(rows(18), FLAT); page('10-header-nen-dam', title + person + t, person_truth + a, css='th{background:#1a4f8b;color:#fff}td{border:1px solid #ccc}tr:nth-child(even) td{background:#eef3fa}*{-webkit-print-color-adjust:exact}', family='Liberation Sans', font='12px', pad='6px')
    t, a = table(rows(18), FLAT, style='width:70%'); page('11-xuong-dong', title + t, a, font='15px')
    t, a = table(rows(18, ENGLISH), ENG); page('12-tieng-anh', '<h1>OFFICIAL TRANSCRIPT</h1><p>Full name: <b>Nguyen Van Binh</b></p>' + t, [{'value': 'Nguyen Van Binh', 'labels': ['Full name']}] + a)
    cert = [('Họ và tên', 'Trần Thị Mai'), ('Ngày sinh', '03/11/2002'), ('Số hiệu', 'B2/2024-0387'), ('Điểm tổng', '7.5'), ('Xếp loại', 'Khá')]
    page('13-chung-chi', '<h1>CHỨNG CHỈ NGOẠI NGỮ</h1>' + ''.join(f'<p style="margin:1em 4em">{k}: <b>{v}</b></p>' for k, v in cert) + '<p style="margin:3em;text-align:right">TP. Hồ Chí Minh, tháng 6 năm 2024</p>', [{'value': v, 'labels': [k]} for k, v in cert], font='18px')
    t, a = table(rows(16), TIERS, head=TIER_HEAD)
    page('14-bang-xoay-ngang-tren-kho-doc', f'<div style="width:255mm;transform-origin:0 0;transform:translateY(255mm) rotate(-90deg)">{title}{t}</div>', a)
    t, a = table(rows(30), FLAT, style='table-layout:auto'); page('15-ke-manh-nhat', title + t, a, css='th,td{border:.25px solid #ccc}', font='11px')
    svg = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Ccircle cx='100' cy='100' r='90' fill='none' stroke='%23e8c0c0' stroke-width='6'/%3E%3C/svg%3E\")"
    t, a = table(rows(16), FLAT); page('16-logo-chim', title + person + t, person_truth + a, css=GRID + f'body{{background:{svg} center/50% no-repeat}}*{{-webkit-print-color-adjust:exact}}')
    dark = 'th{background:#1a4f8b;color:#fff}*{-webkit-print-color-adjust:exact}'
    t, a = table(rows(18), FLAT); page('18-chi-to-nen-xen-ke', title + t, a, css=dark + 'tr:nth-child(even) td{background:#e4ebf5}', family='Liberation Sans', font='12px', pad='6px')
    t, a = table(rows(18), TIERS, head=TIER_HEAD); page('19-hai-tang-nen-dam', title + t, a, css=dark + 'th{border:1px solid #fff}td{border:1px solid #ccc}', family='Liberation Sans', font='12px', pad='5px')
    terms, a = '', []
    for term in range(3):
        t, more = table(rows(7), FLAT); a += more
        terms += f'<tr><td colspan=7 style="text-align:left"><b>Học kỳ {term + 1}, năm học 2023 - 2024</b></td></tr>' + t.split('<tbody>')[1].split('</tbody>')[0]
    page('30-chia-hoc-ky', title + '<table><thead><tr><th colspan=7>BẢNG KẾT QUẢ HỌC TẬP TOÀN KHÓA</th></tr><tr>' + ''.join(f'<th>{names[-1]}</th>' for _, names in FLAT) + f'</tr></thead><tbody>{terms}</tbody></table>', a)
    # Lớp chữ lỗi: phải bị coi là scan
    t, a = table([[garble(cell) if index == 2 else cell for index, cell in enumerate(row)] for row in rows(16)], [(c, [garble(n) for n in names]) for c, names in FLAT])
    page('20-font-cu-tcvn3', f'<h1>{garble("Bảng điểm sinh viên")}</h1>' + t, [], kind='scan')
    vni = str.maketrans({'ả': 'aû', 'ể': 'eå', 'đ': 'ñ', 'Đ': 'Ñ', 'ọ': 'oï', 'ầ': 'aàu', 'ê': 'eâ', 'ố': 'oá', 'ậ': 'aä', 'ệ': 'eä', 'ý': 'yù', 'ế': 'eá', 'ư': 'öô', 'ạ': 'aï', 'á': 'aù', 'ị': 'òï', 'ô': 'oâ', 'ơ': 'ôù'})
    t, a = table([[cell.translate(vni) for cell in row] for row in rows(16)], [(c, [n.translate(vni) for n in names]) for c, names in FLAT])
    page('21-font-cu-vni', f'<h1>{"Bảng điểm sinh viên".translate(vni)}</h1>' + t, [], kind='scan')


def scans():
    """Trang scan có giấu lớp chữ (chữ giấu cố ý sai điểm) và trang chữ thật có ảnh nền."""
    shot = OUT / 'html' / 'scan.png'
    subprocess.run(['google-chrome', '--headless', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=2', '--window-size=794,1123', '--user-data-dir=/tmp/pdf-text-shot', f'--screenshot={shot}', f'file://{OUT}/html/01-ke-du.html'], check=True, capture_output=True, timeout=60)
    hidden = '<div style="position:absolute;top:0;left:0;opacity:.01">' + '<br>'.join(f'Tin học đại cương {n} 9.9' for n in range(30)) + '</div>'
    image = lambda style: f'<img src="scan.png" style="position:absolute;{style}">'
    strip = lambda n: f'<div style="position:absolute;top:{n * 74}mm;height:74mm;width:210mm;overflow:hidden"><img src="scan.png" style="width:210mm;margin-top:-{n * 74}mm"></div>'
    css = '@page{margin:0}'
    page('22-scan-kin-trang', image('top:0;left:0;width:210mm;height:296mm') + hidden, [], css=css, kind='scan')
    page('23-scan-chua-le', image('top:12mm;left:10mm;width:190mm;height:270mm') + hidden, [], css=css, kind='scan')
    t, a = table(rows(16), FLAT)
    page('17-nua-trang-la-anh', title + t + '<img src="scan.png" style="width:120mm;height:110mm">', a)


def to_pdf(name, extra=()):
    subprocess.run(['google-chrome', '--headless', '--disable-gpu', '--no-pdf-header-footer', f'--user-data-dir=/tmp/pdf-text-{name}', f'--print-to-pdf={OUT}/pdf/{name}.pdf', *extra, f'file://{OUT}/html/{name}.html'], check=True, capture_output=True, timeout=60)


if __name__ == '__main__':
    make()
    scans()
    names = sorted(path.stem for path in (OUT / 'html').glob('*.html'))
    with ThreadPoolExecutor(4) as pool: list(pool.map(to_pdf, names))
    print(len(names), 'tệp')
