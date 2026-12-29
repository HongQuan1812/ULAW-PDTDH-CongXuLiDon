"""Vẽ out/final/view-<n>.jpg từ ảnh GỐC (không phải ảnh sạch) để đọc giá trị đúng bằng mắt: phần đầu trang kèm thước %, header, 3 dòng của bảng (khung đỏ là khung giả người nộp kéo).
Ba dòng lấy theo vị trí 20 / 50 / 80% trong các dòng của bảng. Khung ghi ra out/final/rows.json (% trang, theo hướng đọc)."""
import json, os
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageDraw, ImageFont, ImageOps
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = HERE + '/out/final/'; ORIGINAL = 'D:/bang-diem-anh-VB2-2026/anh/'
W = 1500
def view(job):
    n, name = job; page = json.load(open(f'{OUT}pages/{name}.json', encoding='utf-8')); font = ImageFont.truetype('arial.ttf', 20)
    size = Image.open(f'{HERE}/../vietocr/out/do-tu-tin/clean/{name}.clean.png').size
    image = ImageOps.exif_transpose(Image.open(ORIGINAL + name)).convert('RGB').resize(size)
    if page['turned']: image = image.rotate(90, expand=True)
    w, h = image.size; cells = [c for c in page['cells'] if c['text'].strip()]; tables = page['tables']
    top = min((t['headerBottom'] for t in tables), default=h * .45)
    rows = {}
    for c in cells:
        if c['box'][1] > top: rows.setdefault(c['row'], []).append(c['box'])
    body = [r for r in rows.values() if len(r) >= 3] or list(rows.values())
    body.sort(key=lambda r: min(b[1] for b in r))
    picks = [body[int(len(body) * f)] for f in (.2, .5, .8)]
    frames = [[0, min(b[1] for b in r) - 4, w, max(b[3] for b in r) + 4] for r in picks]
    def strip(y0, y1, boxes=(), ruler=False):
        y0, y1 = max(0, int(y0)), min(h, int(y1)); part = image.crop((0, y0, w, y1)); s = W / w; part = part.resize((W, max(1, int((y1 - y0) * s)))); d = ImageDraw.Draw(part)
        for b in boxes: d.rectangle((3, (b[1] - y0) * s, W - 4, (b[3] - y0) * s), outline='red', width=2)
        if ruler:
            for p in range(0, 101):
                y = (p / 100 * h - y0) * s
                if 0 <= y < part.height: d.line((0, y, 22 if p % 5 else W, y), fill=(255, 0, 0) if p % 5 else (255, 170, 170)); p % 5 == 0 and d.text((2, y), str(p), fill='red', font=font)
            for p in range(0, 101, 10): d.line((p / 100 * W, 0, p / 100 * W, part.height), fill=(170, 200, 255)); d.text((p / 100 * W + 2, 0), str(p), fill='blue', font=font)
        return part
    parts = [strip(0, min(h * .5, max(top + 20, h * .12)), ruler=True)]
    for t in tables[:3]:
        ys = [(t['v0'] + t['slope'] * x) for x in (t['u0'], t['u1'])]
        if t['headerBottom'] - min(ys) < h * .25 and min(ys) > h * .3 or not tables.index(t): parts.append(strip(min(ys) - 60, t['headerBottom'] + 60))
    for f in frames: parts.append(strip(f[1] - 40, f[3] + 40, [f]))
    sheet = Image.new('RGB', (W, sum(p.height + 14 for p in parts)), (0, 120, 0)); y = 0
    for p in parts: sheet.paste(p, (0, y)); y += p.height + 14
    sheet.save(f'{OUT}view-{n}.jpg', quality=88)
    return [[round(v / d * 100, 2) for v, d in zip(f, (w, h, w, h))] for f in frames]
if __name__ == '__main__':
    names = json.load(open(OUT + 'rounds.json', encoding='utf-8'))[0]
    with ProcessPoolExecutor(8) as pool: rows = list(pool.map(view, enumerate(names, 1)))
    json.dump(rows, open(OUT + 'rows.json', 'w'))
