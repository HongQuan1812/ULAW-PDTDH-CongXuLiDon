"""Tách hàng kiểu cắt (split_cut.py) rồi VietOCR đọc từng ô, ghi vào kết quả của read_pages.py.
Mặc định bản 4 (vết mực lọc theo cỡ chữ đo được, cắt lặp, thêm chỗ mực thưa), khóa "cut_sparse". VERSION=3: vết mực, cắt lặp, khóa "cut_loop";
VERSION=2: vết mực, một lượt, khóa "cut_ink"; VERSION=1: vết chữ, một lượt, khóa "cut".
VERSION=5: cắt như bản 4 trên ảnh sạch không đổi cỡ (truyền thư mục out/clean-native), khóa "cut_native".
VERSION=6: bản 4, ô cao hơn 110 px tách lại bằng split_rows, khóa "cut_split".
VERSION=7: cỡ chữ theo mảnh, vết quá to cắt riêng, khóa "cut_local".
VERSION=8: như bản 7, chỉ khe dọc theo L mảnh (1,8 L), khóa "cut_local_x".
VERSION=9: bước A nhận trang dọc (split_cut.is_vertical), bước B trang dọc thì xoay trái 90° rồi cắt như bản 8; ô tự tin < 0,5 thì lật 180° đọc lại, vẫn dưới 0,5 thì giữ bản tự tin cao hơn; khóa "cut_turn".
Chạy trong container tạm dựng từ image ai-vietocr:cpu (dịch vụ chưa nhận cách tách này), có --memory (README, Chạy lại 2):
  python read_cut.py <thư mục ra của clean_pages.mts> <kết quả read_pages.json>
Mỗi tiến trình nạp một VietOCR bằng đúng mã của dịch vụ (/srv/app/models.py), đọc ô theo batch VIETOCR_BATCH.
Kết quả mỗi trang thêm: "cut_turn" (ô có thêm "turn": 0 | 180; trang có thêm "turned": trang dọc đã xoay) | "cut_local_x" | "cut_local" | "cut_split" | "cut_native" | "cut_sparse" | "cut_loop" | "cut_ink" | "cut": [ { "row", "box", "text", "prob" } ], "time"[khóa]: giây tách + đọc (không phải chờ)."""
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
from split_cut import box_from_left_turn, is_vertical, split_cut  # noqa: E402

# Số tiến trình đọc cùng lúc; mỗi tiến trình khoảng 0,5 GB model + 0,2 GB mỗi lượt đọc
PROCESSES = int(os.environ.get('PROCESSES', '4'))
# Bản nào của cách cắt (README, mục Tách hàng kiểu cắt)
VERSION = int(os.environ.get('VERSION', '4'))
# Bản 5 cắt như bản 4, chỉ khác bộ ảnh sạch (không đổi cỡ, out/clean-native)
KEY = {1: 'cut', 2: 'cut_ink', 3: 'cut_loop', 4: 'cut_sparse', 5: 'cut_native', 6: 'cut_split', 7: 'cut_local', 8: 'cut_local_x', 9: 'cut_turn'}[VERSION]
# Bản 9: tự tin dưới ngưỡng thì coi là đọc ra rác, xoay ô đọc lại
TURN_MIN_PROB = 0.5
reader = None


def start():
    """Mỗi tiến trình nạp VietOCR một lần."""
    global reader
    reader = load()


def read_page(clean_dir: str, name: str) -> tuple[str, dict]:
    """Tách, đọc một trang. Đầu vào: thư mục ảnh sạch, tên ảnh. Đầu ra: (tên, {cells, seconds})."""
    started = time.time()
    page, letters, grid = (cv2.imread(f'{clean_dir}/{sub}/{name}.png', cv2.IMREAD_GRAYSCALE) for sub in ('sach', 'letters', 'grid'))
    # Bản 9, bước A: trang dọc thì bước B xoay trái 90° rồi mới cắt, đọc
    width, turned = page.shape[1], VERSION == 9 and bool(is_vertical(page, grid))
    if turned: page, grid = cv2.rotate(page, cv2.ROTATE_90_COUNTERCLOCKWISE), cv2.rotate(grid, cv2.ROTATE_90_COUNTERCLOCKWISE)
    rows = split_cut(page, grid, VERSION, letters)
    cells = [(index, box) for index, row in enumerate(rows) for box in row]

    # Đọc như models.run của dịch vụ
    results = read_cells(page, cells, None)
    if VERSION != 9: return name, {'cells': results, 'seconds': round(time.time() - started, 2)}

    # Bản 9: ô tự tin dưới ngưỡng thì lật 180° đọc lại; vẫn dưới ngưỡng thì giữ bản tự tin cao hơn
    results = [{**cell, 'turn': 0} for cell in results]
    weak = [i for i, cell in enumerate(results) if cell['prob'] < TURN_MIN_PROB]
    again = read_cells(page, [(results[i]['row'], results[i]['box']) for i in weak], cv2.ROTATE_180)
    for i, cell in zip(weak, again):
        if cell['prob'] > results[i]['prob']: results[i] = {**cell, 'turn': 180}

    # Ô của trang đã xoay đổi về toạ độ trang gốc
    if turned:
        for cell in results: cell['box'] = [int(v) for v in box_from_left_turn(cell['box'], width)]
    return name, {'cells': results, 'turned': turned, 'seconds': round(time.time() - started, 2)}


def read_cells(page, cells, rotation):
    """VietOCR đọc các ô theo batch như models.run của dịch vụ.
    Đầu vào: ảnh sạch; các (số hàng, ô [x0, y0, x1, y1]); rotation: mã xoay của cv2 hoặc None (đọc nguyên hướng).
    Đầu ra: danh sách { row, box, text, prob } theo đúng thứ tự ô."""
    results = []
    for part in chunks(cells, CONFIG.VIETOCR_BATCH):
        crops = [page[y0:y1, x0:x1] for _, (x0, y0, x1, y1) in part]
        crops = [Image.fromarray(crop if rotation is None else cv2.rotate(crop, rotation)).convert('RGB') for crop in crops]
        texts, probs = reader.predict_batch(crops, return_prob=True)
        for (index, box), text, prob in zip(part, texts, probs):
            prob = float(prob)
            results.append({'row': index, 'box': [int(v) for v in box], 'text': text,
                            'prob': 0.0 if math.isnan(prob) else round(prob, 4)})
    return results


def read_one(args):
    """imap chỉ truyền một tham số. Đầu vào: (thư mục ảnh sạch, tên ảnh). Đầu ra: như read_page."""
    return read_page(*args)


if __name__ == '__main__':
    clean_dir, result_file = sys.argv[1], Path(sys.argv[2])
    pages = json.loads(result_file.read_text(encoding='utf8'))
    names = [name for name in sorted(pages) if KEY not in pages[name]]
    started = time.time()
    with Pool(PROCESSES, initializer=start) as pool:
        jobs = pool.imap_unordered(read_one, [(clean_dir, name) for name in names])
        for number, (name, read) in enumerate(jobs, 1):
            pages[name][KEY] = read['cells']
            pages[name]['time'][KEY] = read['seconds']
            if 'turned' in read: pages[name]['turned'] = read['turned']
            if number % 20 == 0:
                result_file.write_text(json.dumps(pages, ensure_ascii=False), encoding='utf8')
                print(number, '/', len(names), round(time.time() - started), 'giây', flush=True)
    result_file.write_text(json.dumps(pages, ensure_ascii=False), encoding='utf8')
    print('xong', len(names), 'trang', round(time.time() - started), 'giây')
