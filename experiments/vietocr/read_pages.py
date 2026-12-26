"""Đọc cả trang bằng VietOCR với hai cách tách hàng, để so trên nhiều ảnh (không cần đáp án).
Chạy: python read_pages.py <thư mục ra của clean_pages.mts> <tệp kết quả.json> [phần thứ mấy] [chia mấy phần] [số trang tối đa]
VietOCR chạy CPU, một nhân mỗi tiến trình, như máy chủ trường (không có GPU); muốn nhanh thì chạy nhiều phần song song.
Kết quả: { tên ảnh: { "rows" | "mask": [ { "row", "box": [x0, y0, x1, y1], "text", "prob" } ], "letter": cỡ chữ } }"""
import json
import sys
import time
from pathlib import Path

import cv2
import torch
from PIL import Image
from vietocr.tool.config import Cfg
from vietocr.tool.predictor import Predictor

from split_mask import split_mask
from split_rows import split_rows


def load_reader():
    """Nạp VietOCR bản nhanh, chạy CPU. Đầu ra: bộ đọc."""
    config = Cfg.load_config_from_name('vgg_seq2seq')
    config['device'] = 'cpu'
    config['cnn']['pretrained'] = False
    config['predictor']['beamsearch'] = False
    return Predictor(config)


def read_cells(reader, page, rows):
    """Đọc mọi ô của trang. Đầu vào: bộ đọc, ảnh sạch, các hàng ô. Đầu ra: danh sách ô kèm chữ, xác suất."""
    cells = [(index, box) for index, row in enumerate(rows) for box in row]
    if not cells: return []
    images = [Image.fromarray(page[y0:y1, x0:x1]).convert('RGB') for _, (x0, y0, x1, y1) in cells]
    texts, probs = reader.predict_batch(images, return_prob=True)
    return [{'row': index, 'box': [int(v) for v in box], 'text': text, 'prob': float(prob)}
            for (index, box), text, prob in zip(cells, texts, probs)]


if __name__ == '__main__':
    out_dir, result_file = Path(sys.argv[1]), Path(sys.argv[2])
    part, parts = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (0, 1)
    limit = int(sys.argv[5]) if len(sys.argv) > 5 else None
    torch.set_num_threads(1)
    reader = load_reader()
    results = json.loads(result_file.read_text(encoding='utf8')) if result_file.exists() else {}
    names = sorted(path.stem for path in (out_dir / 'grid').glob('*.png'))[part::parts][:limit]
    started = time.time()
    for number, name in enumerate(names, 1):
        if name in results: continue
        page = cv2.imread(str(out_dir / 'sach' / f'{name}.png'), cv2.IMREAD_GRAYSCALE)
        letters = cv2.imread(str(out_dir / 'letters' / f'{name}.png'), cv2.IMREAD_GRAYSCALE)
        grid = cv2.imread(str(out_dir / 'grid' / f'{name}.png'), cv2.IMREAD_GRAYSCALE)

        # Cách cũ: tự dò nét chữ trên ảnh sạch · cách mới: dùng mặt nạ
        timed = {}
        start = time.time(); old_rows = split_rows(page); timed['rows_split'] = time.time() - start
        start = time.time(); new_rows, letter = split_mask(letters, grid); timed['mask_split'] = time.time() - start
        start = time.time(); old_cells = read_cells(reader, page, old_rows); timed['rows_read'] = time.time() - start
        start = time.time(); new_cells = read_cells(reader, page, new_rows); timed['mask_read'] = time.time() - start
        results[name] = {'rows': old_cells, 'mask': new_cells, 'letter': letter, 'time': timed,
                         'has_grid': bool((grid > 0).any())}
        if number % 20 == 0:
            result_file.write_text(json.dumps(results, ensure_ascii=False), encoding='utf8')
            print(number, '/', len(names), round(time.time() - started), 'giây', flush=True)
    result_file.write_text(json.dumps(results, ensure_ascii=False), encoding='utf8')
    print('xong', len(results), 'trang', round(time.time() - started), 'giây')
