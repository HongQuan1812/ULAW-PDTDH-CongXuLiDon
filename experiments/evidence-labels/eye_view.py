"""Vẽ out/eye/sheet-<lượt>-<tấm>.jpg, 4 trang một tấm. Mỗi trang: trên là header phóng to, dưới trái là cách cũ, dưới phải là cách mới.
Xanh lá: box chọn cho điểm; xanh dương: box chọn cho tên môn; cam / tím: cũng là điểm / tên môn nhưng còn mảnh thừa."""
import json, os
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); CLEAN = HERE + '/../vietocr/out/do-tu-tin/clean/'; OUT = HERE + '/out/eye/'
COLOR = {('Điểm', 0): (0, 190, 0), ('Điểm', 1): (255, 130, 0), ('Tên môn', 0): (0, 90, 255), ('Tên môn', 1): (190, 0, 220)}
def draw_page(job):
    number, name = job; tile = Image.new('RGB', (990, 990), 'white')
    page = json.load(open(f'{OUT}pages/{name}.json', encoding='utf-8')); picks = json.load(open(f'{OUT}picks/{name}.json', encoding='utf-8'))
    image = Image.open(CLEAN + name + '.clean.png').convert('RGB')
    if page['turned']: image = image.rotate(90, expand=True)
    if page['tables']:
        t = max(page['tables'], key=lambda t: len(t['cells'])); s = t['slope']; back = lambda u, v: ((u - s * v) / (1 + s * s), (v + s * u) / (1 + s * s))
        xs, ys = zip(*[back(u, v) for u in (t['u0'], t['u1']) for v in (t['v0'], t['v1'])])
        x0, x1, y0 = max(0, min(xs) - 20), min(image.width, max(xs) + 20), max(0, min(ys) - 20)
        bottom = max(t['headerBottom'] + t['headSlope'] * x for x in (x0, x1))
        head = image.crop((int(x0), int(y0), int(x1), int(min(image.height, max(bottom + 5 * page['letter'], y0 + 100)))))
        head.thumbnail((990, 270)) if head.width > 990 or head.height > 270 else None
        tile.paste(head, (0, 30))
    for at, way in enumerate(('old', 'new')):
        view = image.copy(); draw = ImageDraw.Draw(view, 'RGBA')
        for pick in picks[way]: draw.rectangle(pick['box'], fill=COLOR[pick['kind'], min(pick['spare'], 1)] + (110,))
        view.thumbnail((490, 680)); tile.paste(view, (at * 497, 308))
    draw = ImageDraw.Draw(tile); font = ImageFont.truetype('arialbd.ttf', 28); draw.rectangle((0, 0, 989, 989), outline='black', width=3)
    draw.text((8, 2), f'#{number}   trái: cũ · phải: mới', fill=(255, 0, 0), font=font)
    return tile
if __name__ == '__main__':
    names = sum(json.load(open(OUT + 'rounds.json', encoding='utf-8')), [])
    with ProcessPoolExecutor(8) as pool: tiles = list(pool.map(draw_page, enumerate(names, 1)))
    for r in range(len(names) // 30):
        for at in range(0, 30, 4):
            sheet = Image.new('RGB', (1980, 1980), 'white')
            for k, tile in enumerate(tiles[r * 30 + at:min(r * 30 + at + 4, r * 30 + 30)]): sheet.paste(tile, (k % 2 * 990, k // 2 * 990))
            sheet.save(f'{OUT}sheet-{r + 1}-{at // 4 + 1}.jpg', quality=88)
