"""Vẽ out/view/<ảnh>.jpg để xem bằng mắt: khung xanh dương là vùng bảng, vạch đỏ là đáy header, box tô màu theo nhãn, chữ đỏ là nhãn.
In tóm tắt từng trang ra out/summary.txt."""
import collections, glob, json, os, zlib
from PIL import Image, ImageDraw, ImageFont
here = os.path.dirname(os.path.abspath(__file__)); os.chdir(here + '/out'); os.makedirs('view', exist_ok=True)
try: font = ImageFont.truetype('arial.ttf', 22)
except OSError: font = ImageFont.truetype('DejaVuSans.ttf', 22)  # Linux, WSL không có Arial
lines = []
for path in sorted(glob.glob('labels/*.json')):
    name = os.path.basename(path)[:-5]; page = json.load(open(path, encoding='utf-8'))
    image = Image.open(f'pages/{name}.clean.png').convert('RGB')
    if page['turned']: image = image.rotate(90, expand=True)
    draw = ImageDraw.Draw(image, 'RGBA')
    boxes = page['boxes']; count = collections.Counter(b['place'] for b in boxes)
    lines.append(f"== {name} bảng {len(page['tables'])} · box {dict(count)} · {page['ms']:.0f} ms")
    for index, t in enumerate(page['tables']):
        s = t['slope']; back = lambda u, v: ((u - s * v) / (1 + s * s), (v + s * u) / (1 + s * s))
        for c in t['cells']: draw.polygon([back(c['u0'], c['v0']), back(c['u1'], c['v0']), back(c['u1'], c['v1']), back(c['u0'], c['v1'])], outline=(0, 170, 0, 160), width=3)
        draw.polygon([back(t['u0'], t['v0']), back(t['u1'], t['v0']), back(t['u1'], t['v1']), back(t['u0'], t['v1'])], outline=(0, 0, 255, 255), width=6)
        x0, x1 = back(t['u0'], t['v0'])[0], back(t['u1'], t['v0'])[0]
        draw.line([(x, t['headerBottom'] + t['headSlope'] * x) for x in (x0, x1)], fill=(255, 0, 0, 255), width=8)
        inside = [b for b in boxes if b['table'] == index]
        labels = collections.Counter(b['labels'][0] if b['labels'] else 'KHÔNG CHẮC: ' + b['unsure'] for b in inside if b['place'] == 'table')
        lines.append(f"  bảng {index}: {len(t['cells'])} ô, header {sum(b['place'] == 'header' for b in inside)} box")
        lines += [f"     {n:4} × {label}" for label, n in labels.most_common(12)]
    for b in boxes:
        x0, y0, x1, y1 = b['box']; label = ' | '.join(b['labels']) if b['labels'] else ('?' if b.get('unsure') else '')
        r, g, bl = ((h := zlib.crc32(label.encode())) & 255, h >> 8 & 255, h >> 16 & 255)
        draw.rectangle([x0, y0, x1, y1], fill=(255, 200, 0, 90) if b['place'] == 'header' else (r, g, bl, 60), outline=(120, 120, 120, 200))
        if label and b['place'] != 'header': draw.text((x0, y0 - 14), label[:60], fill=(220, 0, 0, 255), font=font)
    image.thumbnail((2000, 2000)); image.save(f'view/{name}.jpg', quality=80)
open('summary.txt', 'w', encoding='utf-8').write('\n'.join(lines))
