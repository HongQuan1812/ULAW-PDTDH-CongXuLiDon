"""Đổi out/final/truth.py ra khung % trang: out/final/truth.json. Vẽ out/final/check.jpg để soát khung."""
import json, os, runpy
from PIL import Image, ImageDraw, ImageOps
os.chdir(os.path.dirname(os.path.abspath(__file__))); load = lambda p: json.load(open(p, encoding='utf-8'))
truth = runpy.run_path('out/final/truth.py'); names = load('out/final/rounds.json')[0]; auto = load('out/final/rows.json')
sizes = {}
for n, name in enumerate(names, 1):
    w, h = Image.open(f'../vietocr/out/do-tu-tin/clean/{name}.clean.png').size
    sizes[n] = (h, w) if load(f'out/final/pages/{name}.json')['turned'] else (w, h)
out = []; seen = {}
for n, at, course, score, credits, *rest in truth['ROWS']:
    center, half, x0, x1 = (rest + [None] * 4)[:4]; w, h = sizes[n]; per = 15 * h / w
    if at == 'top': y0, y1 = (center - half) / per, (center + half) / per
    elif center is None: y0, y1 = auto[n - 1][at][1], auto[n - 1][at][3]
    else: top = auto[n - 1][at][1]; y0, y1 = top + (center - half) / per, top + (center + half) / per
    seen[n] = seen.get(n, -1) + 1
    out.append(dict(page=n, kind='dong', course=course, score=score, credits=credits, scale4=truth['SCALE4'].get(n, (None,) * 3)[seen[n]], frame=[(x0 or 0) / 15, y0, (x1 or 1500) / 15, y1]))
for n, kind, value, x0, x1, y, half in truth['IDS']:
    w, h = sizes[n]; per = 1 if n in (7, 9) else 15 * h / w; px = 1 if n in (7, 9) else 15
    out.append(dict(page=n, kind=kind, value=value, frame=[x0 / px, (y - half) / per, x1 / px, (y + half) / per]))
json.dump([dict(item, file=names[item['page'] - 1], size=sizes[item['page']]) for item in out], open('out/final/truth.json', 'w', encoding='utf-8'), ensure_ascii=False)
crops = []; opened = {}
for item in out:
    n = item['page']
    if n not in opened:
        image = ImageOps.exif_transpose(Image.open('D:/bang-diem-anh-VB2-2026/anh/' + names[n - 1])).convert('RGB').resize(Image.open(f'../vietocr/out/do-tu-tin/clean/{names[n-1]}.clean.png').size)
        opened[n] = image if image.size == sizes[n] else image.rotate(90, expand=True)
    w, h = sizes[n]; x0, y0, x1, y1 = item['frame']; crop = opened[n].crop((int(x0 / 100 * w), int(y0 / 100 * h), int(x1 / 100 * w), int(y1 / 100 * h)))
    crop.thumbnail((900 if item['kind'] == 'dong' else 440, 60)); crops.append((item, crop))
def sheet(group, columns, width, path):
    rows = -(-len(group) // columns); page = Image.new('RGB', (columns * width, rows * 64), 'yellow'); draw = ImageDraw.Draw(page)
    for at, (item, crop) in enumerate(group): x, y = at // rows * width, at % rows * 64; page.paste(crop, (x + 28, y)); draw.text((x + 2, y + 20), str(item['page']), fill='red')
    page.save(path)
sheet([c for c in crops if c[0]['kind'] == 'dong'], 2, 930, 'out/final/check-rows.jpg'); sheet([c for c in crops if c[0]['kind'] != 'dong'], 4, 470, 'out/final/check-ids.jpg')
print(len(out), 'khung')
