"""Điểm theo kiểu kẻ bảng của các bộ ngẫu nhiên: python3 summary.py random random2"""
import json, sys
def group(style):
    if 'dashed' in style[0]: return 'kẻ nét đứt'
    return 'đủ vạch cột' if style[0].startswith('th,td') else 'không có vạch cột'
for data in sys.argv[1:]:
    sums = {}
    for line in open(f'out/{data}-edges.log'):
        if not line.startswith('{"name"'): continue
        row = json.loads(line); style = json.load(open(f"out/{data}/truth/{row['name']}.json"))['style']
        header = 'hai tầng' if 'tiers' in row['name'] else 'một tầng'
        total = sums.setdefault((group(style), header), [0, 0, 0, 0, 0])
        for index, value in enumerate((1, row['truth'], row['text'], row['label'], row['wrongColumn'])): total[index] += value
    for key, (files, truth, text, label, wrong) in sorted(sums.items()): print(data, *key, f'{files} tệp {truth} ô · chữ {100 * text / truth:.1f} · cả nhãn {100 * label / truth:.1f} · nhầm cột {wrong}')
