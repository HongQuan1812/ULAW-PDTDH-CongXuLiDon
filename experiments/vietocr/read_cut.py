"""Tách hàng kiểu cắt (split_cut.py) rồi VietOCR đọc từng ô, ghi vào kết quả của read_pages.py dưới khóa "cut".
Chạy trong container tạm dựng từ image ai-vietocr:cpu (dịch vụ chưa nhận cách tách này), có --memory (README, Chạy lại 2):
  python read_cut.py <thư mục ra của clean_pages.mts> <kết quả read_pages.json>
Mỗi tiến trình nạp một VietOCR bằng đúng mã của dịch vụ (/srv/app/models.py), đọc ô theo batch VIETOCR_BATCH.
Kết quả mỗi trang thêm: "cut": [ { "row", "box", "text", "prob" } ], "time"["cut"]: giây tách + đọc (không phải chờ)."""
import json
import math
import os
import sys
import time
from multiprocessing import Pool
from pathlib import Path

import cv2
from PIL import Image

sys.path.insert(0, '/srv')
from ai_common import chunks  # noqa: E402
from app.config import CONFIG  # noqa: E402
from app.models import load  # noqa: E402
from split_cut import split_cut  # noqa: E402

# Số tiến trình đọc cùng lúc; mỗi tiến trình khoảng 0,5 GB model + 0,2 GB mỗi lượt đọc
PROCESSES = int(os.environ.get('PROCESSES', '4'))
reader = None


def start():
    """Mỗi tiến trình nạp VietOCR một lần."""
    global reader
    reader = load()


def read_page(clean_dir: str, name: str) -> tuple[str, dict]:
    """Tách, đọc một trang. Đầu vào: thư mục ảnh sạch, tên ảnh. Đầu ra: (tên, {cells, seconds})."""
    started = time.time()
    page, letters, grid = (cv2.imread(f'{clean_dir}/{sub}/{name}.png', cv2.IMREAD_GRAYSCALE) for sub in ('sach', 'letters', 'grid'))
    cells = [(index, box) for index, row in enumerate(split_cut(letters, grid)) for box in row]

    # Đọc như models.run của dịch vụ
    results = []
    for part in chunks(cells, CONFIG.VIETOCR_BATCH):
        crops = [Image.fromarray(page[y0:y1, x0:x1]).convert('RGB') for _, (x0, y0, x1, y1) in part]
        texts, probs = reader.predict_batch(crops, return_prob=True)
        for (index, box), text, prob in zip(part, texts, probs):
            prob = float(prob)
            results.append({'row': index, 'box': [int(v) for v in box], 'text': text,
                            'prob': 0.0 if math.isnan(prob) else round(prob, 4)})
    return name, {'cells': results, 'seconds': round(time.time() - started, 2)}


def read_one(args):
    """imap chỉ truyền một tham số. Đầu vào: (thư mục ảnh sạch, tên ảnh). Đầu ra: như read_page."""
    return read_page(*args)


if __name__ == '__main__':
    clean_dir, result_file = sys.argv[1], Path(sys.argv[2])
    pages = json.loads(result_file.read_text(encoding='utf8'))
    names = [name for name in sorted(pages) if 'cut' not in pages[name]]
    started = time.time()
    with Pool(PROCESSES, initializer=start) as pool:
        jobs = pool.imap_unordered(read_one, [(clean_dir, name) for name in names])
        for number, (name, read) in enumerate(jobs, 1):
            pages[name]['cut'] = read['cells']
            pages[name]['time']['cut'] = read['seconds']
            if number % 20 == 0:
                result_file.write_text(json.dumps(pages, ensure_ascii=False), encoding='utf8')
                print(number, '/', len(names), round(time.time() - started), 'giây', flush=True)
    result_file.write_text(json.dumps(pages, ensure_ascii=False), encoding='utf8')
    print('xong', len(names), 'trang', round(time.time() - started), 'giây')
