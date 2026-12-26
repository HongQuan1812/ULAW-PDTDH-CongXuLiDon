"""Gộp kết quả so hai cách tách hàng: ba số đo của app, perplexity, thời gian; tách ảnh có bảng / không bảng.
Chạy: python summarize.py <kết quả read_pages.json> <ba số đo.json> <perplexity.json>"""
import json
import statistics
import sys
from pathlib import Path

METHODS = ('rows', 'mask')
SCORES = ('confidence', 'realWords', 'coverage')


def compare(pages, better):
    """Đếm số trang cách mới tốt hơn, kém hơn, ngang cách cũ.
    Đầu vào: tên các trang, hàm (trang) → (số cũ, số mới, số lớn là tốt?, ngưỡng coi như ngang). Đầu ra: (tốt hơn, kém hơn, ngang)."""
    up = down = same = 0
    for name in pages:
        old, new, higher_is_better, tie = better(name)
        if old is None or new is None or abs(new - old) <= tie: same += 1
        elif (new > old) == higher_is_better: up += 1
        else: down += 1
    return up, down, same


def report(label, names, read, measured, perplexity):
    """In bảng cho một nhóm trang. Đầu vào: tên nhóm, tên trang, ba bộ kết quả."""
    print(f'\n### {label}: {len(names)} ảnh')
    print('| | split_rows (cũ) | mặt nạ + grid (mới) | mới tốt hơn / kém hơn / ngang |')
    print('|---|---|---|---|')
    for score in SCORES:
        means = [statistics.mean(measured[name][method][score] for name in names) for method in METHODS]
        counts = compare(names, lambda name: (measured[name]['rows'][score], measured[name]['mask'][score], True, 1))
        print(f'| {score} (trung bình) | {means[0]:.1f} | {means[1]:.1f} | {counts[0]} / {counts[1]} / {counts[2]} |')
    medians = [statistics.median(perplexity[name][method] for name in names if perplexity[name][method]) for method in METHODS]
    # Ngang: chênh dưới 5%
    counts = compare(names, lambda name: (perplexity[name]['rows'], perplexity[name]['mask'], False, 0.05 * (perplexity[name]['rows'] or 0)))
    print(f'| perplexity (trung vị) | {medians[0]:.1f} | {medians[1]:.1f} | {counts[0]} / {counts[1]} / {counts[2]} |')
    cells = [statistics.mean(len(read[name][method]) for name in names) for method in METHODS]
    rows = [statistics.mean(len({cell['row'] for cell in read[name][method]}) for name in names) for method in METHODS]
    print(f'| số ô / số hàng mỗi ảnh (trung bình) | {cells[0]:.0f} / {rows[0]:.0f} | {cells[1]:.0f} / {rows[1]:.0f} | |')
    for step, key in (('tách hàng', 'split'), ('đọc', 'read')):
        times = [statistics.mean(read[name]['time'][f'{method}_{key}'] for name in names) for method in METHODS]
        print(f'| thời gian {step} mỗi ảnh (giây, 1 nhân CPU) | {times[0]:.2f} | {times[1]:.2f} | |')


if __name__ == '__main__':
    read, measured, perplexity = (json.loads(Path(file).read_text(encoding='utf8')) for file in sys.argv[1:4])
    names = sorted(read)
    report('Cả bộ', names, read, measured, perplexity)
    report('Có bảng (grid có kẻ)', [name for name in names if read[name]['has_grid']], read, measured, perplexity)
    report('Không bảng', [name for name in names if not read[name]['has_grid']], read, measured, perplexity)
