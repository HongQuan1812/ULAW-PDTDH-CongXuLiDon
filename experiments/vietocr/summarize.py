"""Gộp kết quả so ba cách tách hàng (rows, mask, cut, cut_ink, cut_loop, cut_sparse, cut_native, cut_split, cut_local, cut_local_x, cut_turn): ba số đo của app, perplexity; tách ảnh có bảng / không bảng.
Chạy: python summarize.py <kết quả read_pages.json> <ba số đo.json> <perplexity.json>"""
import json
import statistics
import sys
from pathlib import Path

METHODS = ('rows', 'mask', 'cut', 'cut_ink', 'cut_loop', 'cut_sparse', 'cut_native', 'cut_split', 'cut_local', 'cut_local_x', 'cut_turn')
LABELS = {'rows': 'split_rows', 'mask': 'split_mask', 'cut': 'cắt vết chữ', 'cut_ink': 'cắt vết mực', 'cut_loop': 'cắt lặp', 'cut_sparse': 'cắt chỗ thưa', 'cut_native': 'không đổi cỡ (bản 5)', 'cut_split': 'tách lại ô nhiều dòng (bản 6)', 'cut_local': 'cỡ chữ theo mảnh (bản 7)', 'cut_local_x': 'chỉ cắt dọc theo L mảnh (bản 8)', 'cut_turn': 'nhận trang dọc rồi xoay (bản 9)'}
SCORES = ('confidence', 'realWords', 'coverage')
# Cách mới so với từng cách cũ
PAIRS = (('rows', 'cut_turn'), ('cut_local_x', 'cut_turn'))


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
    pair_heads = ' | '.join(f'{LABELS[new]} so {LABELS[old]}: tốt hơn / kém hơn / ngang' for old, new in PAIRS)
    print(f'| | {" | ".join(LABELS[method] for method in METHODS)} | {pair_heads} |')
    print('|---' * (1 + len(METHODS) + len(PAIRS)) + '|')
    for score in SCORES:
        means = [f'{statistics.mean(measured[name][method][score] for name in names):.1f}' for method in METHODS]
        counts = [compare(names, lambda name: (measured[name][old][score], measured[name][new][score], True, 1)) for old, new in PAIRS]
        print(f'| {score} (trung bình) | {" | ".join(means)} | {" | ".join(" / ".join(map(str, c)) for c in counts)} |')
    medians = [f'{statistics.median(perplexity[name][method] for name in names if perplexity[name][method]):.1f}' for method in METHODS]
    # Ngang: chênh dưới 5%
    counts = [compare(names, lambda name: (perplexity[name][old], perplexity[name][new], False, 0.05 * (perplexity[name][old] or 0))) for old, new in PAIRS]
    print(f'| perplexity (trung vị) | {" | ".join(medians)} | {" | ".join(" / ".join(map(str, c)) for c in counts)} |')
    sizes = [f'{statistics.mean(len(read[name][method]) for name in names):.0f} / '
             f'{statistics.mean(len({cell["row"] for cell in read[name][method]}) for name in names):.0f}' for method in METHODS]
    print(f'| số ô / số hàng mỗi ảnh (trung bình) | {" | ".join(sizes)} |' + ' |' * len(PAIRS))


if __name__ == '__main__':
    read, measured, perplexity = (json.loads(Path(file).read_text(encoding='utf8')) for file in sys.argv[1:4])
    names = sorted(read)
    report('Cả bộ', names, read, measured, perplexity)
    report('Có bảng (grid có kẻ)', [name for name in names if read[name]['has_grid']], read, measured, perplexity)
    report('Không bảng', [name for name in names if not read[name]['has_grid']], read, measured, perplexity)
