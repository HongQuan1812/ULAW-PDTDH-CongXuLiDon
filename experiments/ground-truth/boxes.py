"""Box cho đáp án, toạ độ pixel trên ảnh gốc (đã xoay theo EXIF, chưa xoay theo chiều đọc).

draft: đổi box pipeline (out/pipeline/pages/<ảnh>.json, trên ảnh sạch đã phóng, trang dọc đã xoay trái) về ảnh gốc làm bản nháp.
  uv run -q --with pillow python boxes.py draft <ảnh gốc> <pages.json> <ra.json>
look: vẽ box của một tệp (nháp hoặc đáp án) kèm id lên một vùng ảnh, phóng to, có lưới toạ độ ảnh gốc.
  uv run -q --with pillow python boxes.py look <ảnh gốc> <json> <ra.png> [x0 y0 x1 y1] [--xoay 0|90|180|270] [--nhan] [--luoi 100]
  x0..y1: pixel ảnh gốc (mặc định cả ảnh). --xoay: xoay hình ra theo chiều kim đồng hồ để đọc, toạ độ vẫn là ảnh gốc.
  --nhan: ghi thêm nhãn, giá trị dưới id. --mau: tô màu box theo nhãn, chú thích màu ở trên (để người xem). Ảnh ra cạnh dài tối đa 1500px."""
import json, sys, zlib
from PIL import Image, ImageDraw, ImageFont, ImageOps

def font(size):
    try: return ImageFont.truetype('DejaVuSans.ttf', size)
    except OSError: return ImageFont.load_default()

def original(path):
    return ImageOps.exif_transpose(Image.open(path)).convert('RGB')

def draft(image_path, pages_path, out_path):
    """Box pipeline → ảnh gốc. Trang dọc (turned): pipeline xoay ảnh sạch trái 90° nên x = rộng sạch - y', y = x'."""
    page = json.load(open(pages_path, encoding='utf-8'))
    clean = Image.open(pages_path[:-5] + '.clean.png'); cw, ch = clean.size
    ow, oh = original(image_path).size
    boxes = []
    for i, cell in enumerate(page['cells']):
        x0, y0, x1, y1 = cell['box']
        if page['turned']: x0, y0, x1, y1 = cw - y1, x0, cw - y0, x1
        boxes.append({'id': i + 1, 'box': [round(x0 * ow / cw), round(y0 * oh / ch), round(x1 * ow / cw), round(y1 * oh / ch)]})
    json.dump({'file': image_path.split('/')[-1], 'size': [ow, oh], 'o': boxes}, open(out_path, 'w', encoding='utf-8'), ensure_ascii=False)
    print(out_path, len(boxes), 'box')

def look(args):
    rot, show_labels, step, colored = 0, False, 100, False
    if '--mau' in args: args.remove('--mau'); colored = True
    if '--xoay' in args: i = args.index('--xoay'); rot = int(args[i + 1]); del args[i:i + 2]
    if '--luoi' in args: i = args.index('--luoi'); step = int(args[i + 1]); del args[i:i + 2]
    if '--nhan' in args: args.remove('--nhan'); show_labels = True
    image = original(args[0]); doc = json.load(open(args[1], encoding='utf-8')); out = args[2]
    W, H = image.size
    cx0, cy0, cx1, cy1 = [int(v) for v in args[3:7]] if len(args) >= 7 else [0, 0, W, H]
    crop = image.crop((cx0, cy0, cx1, cy1))
    scale = 1500 / max(crop.size); w, h = int(crop.width * scale), int(crop.height * scale)
    crop = crop.resize((w, h), Image.LANCZOS).rotate(-rot, expand=True)

    def at(x, y):
        """Điểm ảnh gốc → điểm trên hình ra (đã cắt, phóng, xoay)."""
        x, y = (x - cx0) * scale, (y - cy0) * scale
        return {0: (x, y), 90: (h - y, x), 180: (w - x, h - y), 270: (y, w - x)}[rot]

    def rect(box):
        (ax, ay), (bx, by) = at(box[0], box[1]), at(box[2], box[3])
        return [min(ax, bx), min(ay, by), max(ax, bx), max(ay, by)]

    draw = ImageDraw.Draw(crop, 'RGBA'); small = font(13); big = font(15)
    # Lưới toạ độ ảnh gốc
    for x in range((cx0 // step + 1) * step, cx1, step):
        a, b = at(x, cy0), at(x, cy1); draw.line([a, b], fill=(0, 160, 255, 90), width=1)
        draw.text(at(x, cy0), f'x{x}', fill=(0, 110, 200, 255), font=small)
    for y in range((cy0 // step + 1) * step, cy1, step):
        a, b = at(cx0, y), at(cx1, y); draw.line([a, b], fill=(0, 160, 255, 90), width=1)
        draw.text(at(cx0, y), f'y{y}', fill=(0, 110, 200, 255), font=small)
    if colored: return paint(crop, doc, rect, (cx0, cy0, cx1, cy1), out)
    # Box kèm id
    for cell in doc['o']:
        x0, y0, x1, y1 = cell['box']
        if x1 < cx0 or x0 > cx1 or y1 < cy0 or y0 > cy1: continue
        r = rect(cell['box']); special = str((cell.get('nhan') or [''])[0]).startswith('#')
        draw.rectangle(r, outline=(0, 130, 255, 255) if special else (230, 0, 0, 255), width=2)
        text = str(cell['id'])
        if show_labels and 'gia_tri' in cell: text += ' ' + ' › '.join(cell.get('nhan') or ['∅'])
        draw.text((r[0] + 1, r[1] - 15), text, fill=(200, 0, 120, 255), font=big)
    crop.save(out); print(out, crop.size)

def paint(crop, doc, rect, region, out):
    """Tô box theo nhãn (cùng nhãn cùng màu), chú thích màu ở dải trên hình."""
    cx0, cy0, cx1, cy1 = region
    color = lambda label: ((h := zlib.crc32(label.encode())) % 200 + 30, (h >> 8) % 200 + 30, (h >> 16) % 200 + 30)
    draw = ImageDraw.Draw(crop, 'RGBA'); labels = []
    for cell in doc['o']:
        x0, y0, x1, y1 = cell['box']
        if x1 < cx0 or x0 > cx1 or y1 < cy0 or y0 > cy1: continue
        label = ' › '.join(cell.get('nhan') or []) or '[] không nhãn'
        if label not in labels: labels.append(label)
        draw.rectangle(rect(cell['box']), fill=color(label) + (70,), outline=color(label) + (255,), width=3)
    f = font(16); rows = (len(labels) + 2) // 3
    legend = Image.new('RGB', (crop.width, rows * 24 + 8), 'white'); d = ImageDraw.Draw(legend)
    for i, label in enumerate(labels):
        x, y = (i % 3) * crop.width // 3 + 6, (i // 3) * 24 + 6
        d.rectangle([x, y, x + 18, y + 16], fill=color(label)); d.text((x + 24, y - 1), label[:45], fill='black', font=f)
    page = Image.new('RGB', (crop.width, crop.height + legend.height), 'white')
    page.paste(legend, (0, 0)); page.paste(crop, (0, legend.height)); page.save(out); print(out, page.size)

SPECIAL = {'#header', '#nhan', '#tieu-de', '#khac'}

def check(answer_path, draft_path):
    """Kiểm đáp án: mọi id nháp nằm đúng một lần ở o hoặc bo, box trong ảnh, nhãn đặc biệt đúng bộ 4."""
    answer = json.load(open(answer_path, encoding='utf-8')); drafted = {c['id'] for c in json.load(open(draft_path, encoding='utf-8'))['o']}
    W, H = answer['size']; problems = []
    kept = [c['id'] for c in answer['o']]; dropped = [c['id'] for c in answer.get('bo', [])]
    seen = kept + dropped
    problems += [f'id {i} lặp' for i in sorted({i for i in seen if seen.count(i) > 1})]
    problems += [f'id nháp {i} chưa xét (không ở o, không ở bo)' for i in sorted(drafted - set(seen))]
    for c in answer['o']:
        x0, y0, x1, y1 = c['box']
        if not (0 <= x0 < x1 <= W and 0 <= y0 < y1 <= H): problems.append(f'id {c["id"]}: box ngoài ảnh hoặc ngược {c["box"]}')
        if not str(c.get('gia_tri', '')).strip(): problems.append(f'id {c["id"]}: thiếu gia_tri')
        labels = c.get('nhan')
        if not isinstance(labels, list): problems.append(f'id {c["id"]}: nhan phải là list')
        elif any(l.startswith('#') for l in labels) and (len(labels) != 1 or labels[0] not in SPECIAL): problems.append(f'id {c["id"]}: nhãn đặc biệt sai {labels}')
        if c['id'] not in drafted and c['id'] < 1001: problems.append(f'id {c["id"]}: box thêm phải có id từ 1001')
    print('\n'.join(problems) or f'OK: {len(kept)} box, bỏ {len(dropped)}')

if __name__ == '__main__':
    if sys.argv[1] == 'draft': draft(*sys.argv[2:5])
    elif sys.argv[1] == 'check': check(*sys.argv[2:4])
    else: look(sys.argv[2:])
