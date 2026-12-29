"""Vẽ các trang của 5 lượt để chấm bằng mắt: out/rounds/sheet-<lượt>-<tấm>.jpg (6 trang một tấm) và out/rounds/summary-<lượt>.txt.
Khung xanh dương: vùng bảng; vạch đỏ: đáy header; ô tô màu theo nhãn, ô xám là không có nhãn."""
import collections, json, os, sys, zlib
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); CLEAN = HERE + '/../vietocr/out/do-tu-tin/clean/'; SET = sys.argv[1] if len(sys.argv) > 1 else 'rounds'; OUT = f'{HERE}/out/{SET}/'
def draw_page(job):
    number, name = job
    page = json.load(open(f'{OUT}pages/{name}.json', encoding='utf-8'))
    image = Image.open(CLEAN + name + '.clean.png').convert('RGB')
    if page['turned']: image = image.rotate(90, expand=True)
    draw = ImageDraw.Draw(image, 'RGBA')
    for t in page['tables']:
        s = t['slope']; back = lambda u, v: ((u - s * v) / (1 + s * s), (v + s * u) / (1 + s * s))
        draw.polygon([back(t['u0'], t['v0']), back(t['u1'], t['v0']), back(t['u1'], t['v1']), back(t['u0'], t['v1'])], outline=(0, 0, 255, 255), width=8)
        draw.line([(x, t['headerBottom'] + t['headSlope'] * x) for x in (back(t['u0'], t['v0'])[0], back(t['u1'], t['v0'])[0])], fill=(255, 0, 0, 255), width=8)
    groups = collections.OrderedDict()
    for c in sorted(page['cells'], key=lambda c: (c['box'][1], c['box'][0])):
        label = ' › '.join(c['labels']); h = zlib.crc32(label.encode())
        draw.rectangle(c['box'], fill=(h & 255, h >> 8 & 255, h >> 16 & 255, 90) if label else (120, 120, 120, 70))
        groups.setdefault(label, []).append(c['value'])
    image.thumbnail((1000, 1000))
    lines = [f'== #{number} {name} · {len(page["tables"])} bảng · {len(page["cells"])} ô']
    for label, values in sorted(groups.items(), key=lambda g: -len(g[1])):
        if len(values) >= 3: lines.append(f'   {len(values):3} × [{label[:70] or "KHÔNG NHÃN"}] ' + ' / '.join(v[:22] for v in values[2:22:5]))
    return image, '\n'.join(lines)
if __name__ == '__main__':
    rounds = json.load(open(OUT + 'rounds.json', encoding='utf-8')); font = ImageFont.truetype('arialbd.ttf', 60)
    with ProcessPoolExecutor(6) as pool:
        done = list(pool.map(draw_page, [(at + 1, name) for at, name in enumerate(sum(rounds, []))]))
    for start in range(0, len(done), 6):
        sheet = Image.new('RGB', (2000, 1500), 'white')
        for at, (image, _) in enumerate(done[start:start + 6]):
            image.thumbnail((662, 745)); x, y = at % 3 * 667, at // 3 * 750; sheet.paste(image, (x, y))
            ImageDraw.Draw(sheet).text((x + 4, y), f'#{start + at + 1}', fill=(255, 0, 0), font=font)
        sheet.save(f'{OUT}sheet-{start // 30 + 1}-{start % 30 // 6 + 1}.jpg', quality=85)
    for r in range(len(rounds)): open(f'{OUT}summary-{r + 1}.txt', 'w', encoding='utf-8').write('\n'.join(text for _, text in done[r * 30:r * 30 + 30]))
