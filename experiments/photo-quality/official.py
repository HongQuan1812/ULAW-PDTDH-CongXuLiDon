"""Đo bản 12 và bản 12 alpha trên cùng một ảnh, tách rồi đọc thẳng bằng VietOCR (không qua dịch vụ): chạy bằng MODE=official sh turn-probe.sh.
Lượt 1: TIMED ảnh ngẫu nhiên trong mọi ảnh, 6 tiến trình cùng lúc như lúc đo các bản trước → /out/official/time.json (giây từng khâu).
Lượt 2: các ảnh chưa đọc ở /out/alpha (ảnh chưa có đáp án). Kết quả đọc: /out/official/v12/<ảnh>.json, /out/official/alpha/<ảnh>.json."""
import json, os, random, time
from multiprocessing import Pool
import cv2

CLEAN, OUT, TIMED = "/clean", "/out/official", 60
reader = None


def start():
    global reader
    import sys
    sys.path.insert(0, "/srv")
    from app.models import load
    reader = load()


def split(page, grid):
    from app.split_cut import split_cut
    result = split_cut(page, grid)
    cells = [{"row": row, "box": [int(v) for v in box]} for row, boxes in enumerate(result["rows"]) for box in boxes]
    return result["turned"], result["letter"], cells, cv2.rotate(page, cv2.ROTATE_90_COUNTERCLOCKWISE) if result["turned"] else page


def save(way, name, page, turned, letter, cells, read, upside):
    for cell, (text, prob) in zip(cells, read):
        cell.update(text=text, value=text, prob=prob)
    with open(f"{OUT}/{way}/{name}.json", "w") as file:
        json.dump({"turned": turned, "letter": letter, "clean": [page.shape[1], page.shape[0]], "cells": cells, "upside": upside}, file, ensure_ascii=False)


def run(name):
    from app.models import read_crops
    clean, grid = cv2.imread(f"{CLEAN}/{name}.clean.png", 0), cv2.imread(f"{CLEAN}/{name}.grid.png", 0)
    marks = [time.time()]
    mark = lambda: marks.append(time.time())
    turned, letter, cells, page = split(clean, grid)
    boxes = [cell["box"] for cell in cells]
    mark()
    # 12 alpha: đọc thử 8 ô dài theo hai chiều, chọn ô như turn-probe.py
    long = [b for b in boxes if 3 <= (b[2] - b[0]) / max(1, b[3] - b[1]) <= 12] or boxes
    picked = random.Random(name).sample(long, min(24, len(long)))[:8]
    upright, reverse = [sum(p for _, p in read_crops(reader, page, picked, turn, 32)) / max(1, len(picked)) for turn in (None, cv2.ROTATE_180)]
    mark()
    plain = read_crops(reader, page, boxes, None, 32)
    mark()
    # Bản 12: lật từng ô yếu như app
    weak = [i for i, (_, prob) in enumerate(plain) if prob < 0.5]
    flipped = list(plain)
    for i, cell in zip(weak, read_crops(reader, page, [boxes[i] for i in weak], cv2.ROTATE_180, 32)):
        if cell[1] > plain[i][1]:
            flipped[i] = cell
    mark()
    save("v12", name, clean, turned, letter, cells, flipped, False)
    splitting, probing, reading, flipping = [b - a for a, b in zip(marks, marks[1:])]
    upside = reverse - upright >= 0.15
    alpha_seconds = splitting + probing + reading
    if upside:
        began = time.time()
        half, half_grid = cv2.rotate(clean, cv2.ROTATE_180), cv2.rotate(grid, cv2.ROTATE_180)
        turned, letter, cells, page = split(half, half_grid)
        plain = read_crops(reader, page, [cell["box"] for cell in cells], None, 32)
        alpha_seconds = splitting + probing + time.time() - began
        height, width = page.shape
        for cell in cells:
            x0, y0, x1, y1 = cell["box"]
            cell["box"] = [width - x1, height - y1, width - x0, height - y0]
    save("alpha", name, clean, turned, letter, cells, plain, upside)
    return name, {"cells": len(boxes), "upside": upside, "lean": reverse - upright, "split": splitting, "probe": probing, "read": reading, "flip": flipping,
                  "v12": splitting + reading + flipping, "alpha": alpha_seconds}


def main():
    for way in ("v12", "alpha"):
        os.makedirs(f"{OUT}/{way}", exist_ok=True)
    names = sorted(f[:-10] for f in os.listdir(CLEAN) if f.endswith(".clean.png"))
    timed = random.Random(20270101).sample(names, TIMED)
    rest = [n for n in names if n not in timed and not os.path.exists(f"/out/alpha/{n}.json")]
    for file, processes, todo in (("time", 6, timed), ("rest", 9, rest)):
        began = time.time()
        with Pool(processes, start) as pool:
            result = dict(pool.imap_unordered(run, todo))
        json.dump(result, open(f"{OUT}/{file}.json", "w"))
        print(file, len(result), "ảnh", round(time.time() - began), "giây", flush=True)


if __name__ == "__main__":
    main()
