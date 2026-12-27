"""Perplexity của chữ đọc được, qua dịch vụ ai-perplexity (Qwen3-0.6B-Base): chữ càng giống tiếng Việt thật thì càng thấp.
Chạy: python perplexity.py <kết quả read_pages.json> <tệp ra.json> (tệp ra đã có thì chỉ tính phần còn thiếu)
Script không tự nạp model: gửi chữ cho dịch vụ. Mỗi trang, mỗi cách tách (rows, mask, cut, cut_ink, cut_loop, cut_sparse, cut_native, cut_split, cut_local, cut_local_x, cut_turn): ghép ô cùng hàng thành một dòng,
gửi mọi dòng một lần; dịch vụ trả perplexity cả trang = exp(tổng mất mát / tổng token)."""
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import requests

URL = os.environ.get('PERPLEXITY_URL', 'http://localhost:8102') + '/v1/perplexity'
PAGES_AT_ONCE = int(os.environ.get('PAGES_AT_ONCE', '8'))


def page_lines(cells):
    """Ghép ô cùng hàng. Đầu vào: các ô đã đọc. Đầu ra: các dòng chữ (bỏ dòng trống)."""
    lines = {}
    for cell in cells: lines.setdefault(cell['row'], []).append(cell['text'].strip())
    return [' '.join(part for part in parts if part) for _, parts in sorted(lines.items()) if any(parts)]


def perplexity(lines):
    """Perplexity của các dòng. Đầu vào: các dòng chữ. Đầu ra: số, hoặc None nếu không có dòng nào."""
    if not lines: return None
    response = requests.post(URL, json={'lines': lines}, timeout=1200)
    response.raise_for_status()
    return response.json()['perplexity']


if __name__ == '__main__':
    pages, out_file = json.loads(Path(sys.argv[1]).read_text(encoding='utf8')), Path(sys.argv[2])
    # Tệp ra đã có thì giữ số cũ, chỉ tính cách tách còn thiếu
    result = json.loads(out_file.read_text(encoding='utf8')) if out_file.exists() else {}
    missing = [(name, method) for name, page in pages.items() for method in ('rows', 'mask', 'cut', 'cut_ink', 'cut_loop', 'cut_sparse', 'cut_native', 'cut_split', 'cut_local', 'cut_local_x', 'cut_turn')
               if method in page and method not in result.get(name, {})]
    # Gửi nhiều trang cùng lúc, lớp RAM của dịch vụ tự cho chờ
    with ThreadPoolExecutor(PAGES_AT_ONCE) as pool:
        scores = pool.map(lambda job: perplexity(page_lines(pages[job[0]][job[1]])), missing)
        for (name, method), score in zip(missing, scores): result.setdefault(name, {})[method] = score
    out_file.write_text(json.dumps(result), encoding='utf8')
    print('xong', len(result), 'trang')
