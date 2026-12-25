"""Đọc chữ trong các khung bằng VietOCR: cắt khung từ ảnh sạch, tách hàng, đọc từng cụm, ghép lại mỗi hàng một dòng.
Chạy: python read_frames.py <frames.json> <thư mục ảnh sạch> <tệp kết quả.json> [vgg_seq2seq | vgg_transformer]
frames.json: [{ "id", "page": tên ảnh không đuôi, "box": [x, y, rộng, cao] theo % trang, "turn": 0 | 90 | 180 | 270, ... }]"""
import json
import math
import sys
import time
from pathlib import Path

import cv2
import numpy as np
import torch
from PIL import Image
from vietocr.tool.config import Cfg
from vietocr.tool.predictor import Predictor

from split_rows import split_rows


def load_reader(model):
    """Nạp VietOCR chạy CPU. Đầu vào: tên bản. Đầu ra: bộ đọc (lần đầu tự tải trọng số)."""
    config = Cfg.load_config_from_name(model)
    config['device'] = 'cpu'
    config['cnn']['pretrained'] = False
    config['predictor']['beamsearch'] = False
    return Predictor(config)


def crop_frame(page, box, turn):
    """Cắt khung rồi xoay cho chữ đứng. Đầu vào: ảnh xám cả trang, khung theo %, góc xoay. Đầu ra: ảnh khung."""
    height, width = page.shape
    x, y, box_width, box_height = box
    frame = page[int(y * height / 100):math.ceil((y + box_height) * height / 100), int(x * width / 100):math.ceil((x + box_width) * width / 100)]
    return np.ascontiguousarray(np.rot90(frame, -(turn // 90) % 4))


def read_frame(reader, frame):
    """Đọc một khung. Đầu vào: bộ đọc, ảnh khung. Đầu ra: chữ, mỗi hàng một dòng."""
    read = lambda image: reader.predict(Image.fromarray(image).convert('RGB'))
    rows = split_rows(frame)
    # Khung chỉ có một cụm chữ thì đưa nguyên khung
    if len(rows) == 1 and len(rows[0]) == 1: return read(frame)
    return '\n'.join(' '.join(read(frame[y0:y1, x0:x1]) for x0, y0, x1, y1 in row) for row in rows)


if __name__ == '__main__':
    frames_file, pages_dir, result_file = sys.argv[1:4]
    torch.set_num_threads(1)
    reader = load_reader(sys.argv[4] if len(sys.argv) > 4 else 'vgg_seq2seq')
    pages, texts = {}, {}
    started = time.time()
    for frame in json.loads(Path(frames_file).read_text(encoding='utf8')):
        name = frame['page']
        if name not in pages: pages[name] = cv2.imread(f'{pages_dir}/{name}.png', cv2.IMREAD_GRAYSCALE)
        texts[str(frame['id'])] = read_frame(reader, crop_frame(pages[name], frame['box'], frame['turn']))
    Path(result_file).write_text(json.dumps(texts, ensure_ascii=False, indent=1), encoding='utf8')
    print(len(texts), 'khung', round(time.time() - started), 'giây')
