"""So ba luật nhận box khi người nộp kéo khung (README, Kết quả 9). Box thật của các trang đã đọc, khung giả có lệch tay.
Cũ: khung phủ hơn nửa box. Nới cả hai chiều: chiều nào khung ngắn hơn box thì tính theo khung. Nới ngang: chỉ nới bề ngang, bề cao luôn tính theo box."""
import glob, json, os, random
os.chdir(os.path.dirname(os.path.abspath(__file__)))
RULES = {'Cũ': lambda bw, bh, fw, fh: bw * bh, 'Nới cả hai chiều': lambda bw, bh, fw, fh: min(bw, fw) * min(bh, fh), 'Nới ngang': lambda bw, bh, fw, fh: min(bw, fw) * bh}

def pick(boxes, frame, rule):
    """Số thứ tự các box được nhận theo luật rule."""
    x0, y0, x1, y1 = frame; out = set()
    for i, (a, b, c, d) in enumerate(boxes):
        inside = max(0, min(c, x1) - max(a, x0)) * max(0, min(d, y1) - max(b, y0))
        if inside > .5 * RULES[rule](c - a, d - b, x1 - x0, y1 - y0): out.add(i)
    return out

def hand(box, rng):
    """Khung kéo tay quanh box: mỗi cạnh lệch riêng, từ lẹm vào 1/4 tới dư ra 1/2 bề cao dòng (ngang dư tới 1 bề cao)."""
    x0, y0, x1, y1 = box; h = min(y1 - y0, 120); r = rng.uniform
    return x0 - r(-.25, 1) * h, y0 - r(-.25, .5) * h, x1 + r(-.25, 1) * h, y1 + r(-.25, .5) * h

rng = random.Random(9); cases = {'Khoanh riêng phần sau dấu ":"': [], 'Khoanh đúng một box': [], 'Khoanh hai box cạnh nhau': [], 'Khoanh cả hàng, hết bề ngang trang': []}
for path in sorted(p for s in ('rounds', 'unseen', 'eye', 'final') for p in glob.glob(f'out/{s}/pages/*.json')):
    cells = [c for c in json.load(open(path, encoding='utf-8'))['cells'] if c['text'].strip()]
    boxes = [c['box'] for c in cells]
    if not boxes: continue
    normal = [i for i, (a, b, c, d) in enumerate(boxes) if d - b < 150 and c - a > (d - b) * .8]   # bỏ box đứng dọc, người nộp không khoanh
    right = max(b[2] for b in boxes)
    for i in normal:
        text, box = cells[i]['text'], boxes[i]; cut = text.find(':')
        if cut > 0 and any(ch.isalnum() for ch in text[:cut]) and any(ch.isalnum() for ch in text[cut + 1:]):
            start = box[0] + (box[2] - box[0]) * (cut + 1) / len(text)
            cases['Khoanh riêng phần sau dấu ":"'].append((boxes, hand((start, *box[1:]), rng), {i}))
    for i in rng.sample(normal, min(30, len(normal))):
        cases['Khoanh đúng một box'].append((boxes, hand(boxes[i], rng), {i}))
        row = sorted((j for j in normal if cells[j]['row'] == cells[i]['row']), key=lambda j: boxes[j][0]); at = row.index(i)
        if at + 1 < len(row):
            pair = {i, row[at + 1]}; group = [boxes[j] for j in pair]
            cases['Khoanh hai box cạnh nhau'].append((boxes, hand((min(b[0] for b in group), min(b[1] for b in group), max(b[2] for b in group), max(b[3] for b in group)), rng), pair))
        if len(row) >= 4:
            top, bottom = (sorted(boxes[j][k] for j in row)[len(row) // 2] for k in (1, 3)); frame = hand((0, top, right, bottom), rng)
            cases['Khoanh cả hàng, hết bề ngang trang'].append((boxes, frame, set(row)))
for name, items in cases.items():
    print(f'\n{name}: {len(items)} khung')
    for rule in RULES:
        got = [(pick(boxes, frame, rule), wanted) for boxes, frame, wanted in items]
        print(f'  {rule:18} nhận đủ box cần {sum(w <= g for g, w in got) / len(got):6.1%} · dính thêm box khác {sum(bool(g - w) for g, w in got) / len(got):6.1%} · đủ và không dính {sum(g == w for g, w in got) / len(got):6.1%}')
