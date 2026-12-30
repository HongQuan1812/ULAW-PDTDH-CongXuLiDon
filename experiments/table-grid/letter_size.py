"""So các cách đo cỡ chữ với chiều cao khung chữ của app. Chạy sau letters.mts. Ghi /out/letter-size.json (cỡ đang dùng, cỡ mới)."""
import glob, json, os
import numpy as np


def weighted_median(sizes, weights):
    """Cỡ đứng giữa, mỗi cụm một trọng số. Đầu vào: cỡ, trọng số. Đầu ra: cỡ."""
    order = np.argsort(sizes, kind='stable')
    passed = np.cumsum(weights[order])
    return sizes[order][np.searchsorted(passed, passed[-1] / 2)]


def current(blobs):
    """Cách app: cạnh dài của cụm đứng giữa. Đầu vào: cụm [rộng, cao, số điểm mực]. Đầu ra: cỡ chữ (px)."""
    return np.median(blobs[:, :2].max(1))


def not_solid(blobs):
    """Bỏ cụm đặc (mực từ 70% khung), vd gạch của kẻ đứt. Đầu vào, đầu ra: cụm."""
    return blobs[blobs[:, 2] / (blobs[:, 0] * blobs[:, 1]) < .7]


def by_ink(blobs):
    """Cỡ tạm lấy theo lượng mực, rồi cụm đứng giữa trong các cụm 0,4–2 lần cỡ tạm. Đầu vào: cụm. Đầu ra: cỡ chữ (px)."""
    sizes = blobs[:, :2].max(1)
    rough = weighted_median(sizes, blobs[:, 2])
    return np.median(sizes[(sizes > .4 * rough) & (sizes < 2 * rough)])


names = sorted(os.path.basename(path)[:-5] for path in glob.glob('/out/letters/*.json'))
pages = [np.array(json.load(open(f'/out/letters/{name}.json'))['blobs'], float) for name in names]

# Mốc: chiều cao khung chữ đứng giữa (ô từ 3 chữ), chỉ gần đúng
line_heights = []
for name in names:
    cells = json.load(open(f'/pages/{name}.json', encoding='utf8'))['cells']
    line_heights.append(np.median([min(c['box'][3] - c['box'][1], c['box'][2] - c['box'][0]) for c in cells if len(c['text']) >= 3]))

ways = {
    'Đang dùng': current,
    'Bỏ cụm đặc': lambda blobs: current(not_solid(blobs)),
    'Theo mực, hai bước': by_ink,
    'Bỏ cụm đặc + theo mực, hai bước': lambda blobs: by_ink(not_solid(blobs)),
}
print(len(names), 'ảnh')
for way, measure in ways.items():
    ratio = np.array([measure(blobs) for blobs in pages]) / line_heights
    off = abs(ratio / np.median(ratio) - 1)
    print(f'{way}: lệch quá 25% {(off > .25).sum()} ảnh, quá 40% {(off > .4).sum()} ảnh')
json.dump({name: [float(current(blobs)), float(by_ink(not_solid(blobs)))] for name, blobs in zip(names, pages)}, open('/out/letter-size.json', 'w'))
