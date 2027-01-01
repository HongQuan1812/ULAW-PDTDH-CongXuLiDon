"""Bộ mẫu kiểm: kiểu bảng ngẫu nhiên, không dùng để sửa thuật toán. python3 random_samples.py <thư mục trong out> <hạt giống> <số tệp>"""
import random
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import samples
from samples import ENG, ENGLISH, FLAT, TIERS, TIER_HEAD, page, person, person_truth, rows, table, title, to_pdf

samples.OUT = Path(__file__).parent / 'out' / sys.argv[1]
for folder in ('html', 'pdf', 'truth'): (samples.OUT / folder).mkdir(parents=True, exist_ok=True)
rng = random.Random(int(sys.argv[2])); samples.rng = rng
BORDERS = ['th,td{border:1px solid #000}', 'th,td{border:.5px solid #888}', 'th,td{border:2px solid #000}', 'th,td{border:1px dashed #555}', 'th,td{border:3px double #000}', 'td,th{border-bottom:1px solid #aaa}',
           'table{border:1px solid #000}th{border-bottom:2px solid #000}', 'th,td{border:1px solid #000}table{border-collapse:separate;border-spacing:2px}', '']
HEADS = ['', '', 'th{background:#ddd}', 'th{background:#1a4f8b;color:#fff}', 'th{background:#8b1a1a;color:#ffd}', 'th{font-weight:normal;font-style:italic}', 'th{text-align:left}']
BODIES = ['', '', 'tr:nth-child(even) td{background:#f3f3f3}', 'tr:nth-child(odd) td{background:#fdf6e3}', 'td{vertical-align:top}', 'td{text-align:left}', 'td{text-align:right}']
names = []
for number in range(int(sys.argv[3])):
    layout = rng.choice(['flat', 'flat', 'tiers', 'english', 'part'])
    css = [rng.choice(BORDERS), rng.choice(HEADS), rng.choice(BODIES)]
    style = f'width:{rng.choice([60, 80, 100, 100])}%'
    count = rng.choice([5, 12, 20, 45])
    if layout == 'tiers': t, a = table(rows(count), TIERS, head=TIER_HEAD, style=style, repeat=rng.random() < .5)
    elif layout == 'english': t, a = table(rows(count, ENGLISH), ENG, style=style)
    elif layout == 'part': t, a = table(rows(count), [FLAT[index] for index in sorted(rng.sample(range(7), 4))], style=style)
    else: t, a = table(rows(count), FLAT, style=style, repeat=rng.random() < .5)
    has_person = rng.random() < .5
    name = f'r{number:02d}-{layout}'
    page(name, title + (person if has_person else '') + t, (person_truth if has_person else []) + a, css=''.join(css) + '*{-webkit-print-color-adjust:exact}', size=rng.choice(['A4', 'A4', 'A4 landscape', 'Letter']),
         font=f'{rng.choice([10, 11, 12, 13, 14, 16])}px', family=rng.choice(['Liberation Serif', 'Liberation Sans', 'Liberation Sans Narrow']), pad=f'{rng.choice([1, 2, 4, 7])}px {rng.choice([3, 5, 9])}px', style=css)
    names.append(name)
with ThreadPoolExecutor(6) as pool: list(pool.map(to_pdf, names))
