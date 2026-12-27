"""Đọc cả trang qua dịch vụ ai-vietocr với hai cách tách hàng, để so trên nhiều ảnh (không cần đáp án).
Chạy: python read_pages.py <thư mục ra của clean_pages.mts> <tệp kết quả.json> [số trang tối đa]
Script không tự nạp VietOCR: gửi ảnh cho dịch vụ (lớp RAM của dịch vụ quyết định chạy bao nhiêu cùng lúc).
Mỗi trang gửi hai lần: split=rows (dò nét chữ trên ảnh sạch), split=mask (ảnh sạch + mặt nạ chữ + mặt nạ kẻ).
Kết quả: { tên ảnh: { "rows" | "mask": [ { "row", "box": [x0, y0, x1, y1], "text", "prob" } ],
                     "letter": cỡ chữ, "time": { "rows" | "mask": giây dịch vụ trả }, "has_grid" } }"""
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import numpy as np
import requests
from PIL import Image

URL = os.environ.get('VIETOCR_URL', 'http://localhost:8101') + '/v1/ocr'
# Số trang gửi cùng lúc; lớp RAM của dịch vụ tự cho chờ nếu thiếu RAM (chờ quá lâu thì 503, chạy lại là đọc tiếp)
PAGES_AT_ONCE = int(os.environ.get('PAGES_AT_ONCE', '4'))


def ocr(files: dict, split: str) -> dict:
    """Gửi một trang cho dịch vụ. Đầu vào: {tên trường: đường dẫn ảnh}, cách tách. Đầu ra: JSON dịch vụ trả."""
    opened = {field: open(path, 'rb') for field, path in files.items()}
    try:
        response = requests.post(URL, files=opened, data={'split': split}, timeout=1200)
    finally:
        for file in opened.values(): file.close()
    response.raise_for_status()
    return response.json()


def read_page(clean_dir: Path, name: str) -> dict:
    """Đọc một trang hai cách. Đầu vào: thư mục ảnh sạch, tên ảnh. Đầu ra: kết quả của trang."""
    page, letters, grid = (clean_dir / sub / f'{name}.png' for sub in ('sach', 'letters', 'grid'))
    old = ocr({'image': page}, 'rows')
    new = ocr({'image': page, 'letters': letters, 'grid': grid}, 'mask')
    return {'rows': old['cells'], 'mask': new['cells'], 'letter': new['letter'],
            'time': {'rows': old['seconds'], 'mask': new['seconds']},
            'has_grid': bool(np.asarray(Image.open(grid)).any())}


if __name__ == '__main__':
    clean_dir, result_file = Path(sys.argv[1]), Path(sys.argv[2])
    limit = int(sys.argv[3]) if len(sys.argv) > 3 else None
    results = json.loads(result_file.read_text(encoding='utf8')) if result_file.exists() else {}
    names = [name for name in sorted(path.stem for path in (clean_dir / 'grid').glob('*.png'))[:limit] if name not in results]
    started = time.time()
    with ThreadPoolExecutor(PAGES_AT_ONCE) as pool:
        futures = {pool.submit(read_page, clean_dir, name): name for name in names}
        for number, future in enumerate(as_completed(futures), 1):
            results[futures[future]] = future.result()
            if number % 20 == 0:
                result_file.write_text(json.dumps(results, ensure_ascii=False), encoding='utf8')
                print(number, '/', len(names), round(time.time() - started), 'giây', flush=True)
    result_file.write_text(json.dumps(results, ensure_ascii=False), encoding='utf8')
    print('xong', len(results), 'trang', round(time.time() - started), 'giây')
