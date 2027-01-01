"""Xoay cả trang 180° thay cho lật từng ô: đọc thẳng bằng VietOCR, không qua dịch vụ (dịch vụ tự lật ô yếu).
MODE=probe: mỗi ảnh đọc thử CELLS ô dài, cả xuôi lẫn ngược → /out/probe.json.
MODE=alpha: bản 12 alpha cho mọi ảnh: probe.json nói ngược đầu thì xoay cả trang, đọc một lần, không lật → /out/alpha/<ảnh>.json (có rồi thì bỏ qua).
MODE=read: các ảnh ở /out/names.json, đọc mọi ô không lật, rồi lật ô yếu như app → /out/read.json (chữ hai cách, giây mỗi cách)."""
import json, os, random, time
from multiprocessing import Pool
import cv2

READ, CLEAN, CELLS = "/read", "/clean", 24
MODE, PROCESSES = os.environ["MODE"], int(os.environ["PROCESSES"])
reader = None


def start():
    global reader
    import sys
    sys.path.insert(0, "/srv")
    from app.models import load
    reader = load()


def open_page(name):
    """Ảnh sạch theo hướng đọc của app, các ô."""
    run = json.load(open(f"{READ}/{name}.json"))
    page = cv2.imread(f"{CLEAN}/{name}.clean.png", 0)
    return (cv2.rotate(page, cv2.ROTATE_90_COUNTERCLOCKWISE) if run["turned"] else page), [c["box"] for c in run["cells"]]


def probe(name):
    from app.models import read_crops
    page, boxes = open_page(name)
    # Ô dài thì là chữ: số ngắn (8, 0, 69) xuôi ngược đều đọc được
    long = [b for b in boxes if 3 <= (b[2] - b[0]) / max(1, b[3] - b[1]) <= 12] or boxes
    picked = random.Random(name).sample(long, min(CELLS, len(long)))
    return name, [read_crops(reader, page, picked, turn, 32) for turn in (None, cv2.ROTATE_180)] if picked else [[], []]


def read(name):
    from app.models import read_crops
    page, boxes = open_page(name)
    started = time.time()
    plain = read_crops(reader, page, boxes, None, 32)
    middle = time.time()
    weak = [i for i, (_, prob) in enumerate(plain) if prob < 0.5]
    again = read_crops(reader, page, [boxes[i] for i in weak], cv2.ROTATE_180, 32)
    flipped = list(plain)
    for i, cell in zip(weak, again):
        if cell[1] > plain[i][1]:
            flipped[i] = cell
    return name, {"plain": plain, "flipped": flipped, "weak": len(weak), "seconds": [middle - started, time.time() - started]}


def alpha(name):
    """Khung giữ theo chiều chưa xoay 180° để chấm được; upside: trang đã xoay 180° rồi mới tách, đọc."""
    from app.models import read_crops
    upright, reverse = [sum(p for _, p in side[:8]) / max(1, len(side[:8])) for side in json.load(open("/out/probe.json"))[name]]
    upside = reverse - upright >= 0.15
    page, _ = open_page(name)
    run = json.load(open(f"/out/turned/pages/app/{name}.json" if upside else f"{READ}/{name}.json"))
    boxes = [c["box"] for c in run["cells"]]
    if upside:
        height, width = page.shape
        page = cv2.rotate(page, cv2.ROTATE_180)
        boxes = [[width - x1, height - y1, width - x0, height - y0] for x0, y0, x1, y1 in boxes]
    for cell, (text, prob) in zip(run["cells"], read_crops(reader, page, boxes, None, 32)):
        cell.update(text=text, value=text, prob=prob)
    with open(f"/out/alpha/{name}.tmp", "w") as file:
        json.dump({**run, "upside": upside}, file, ensure_ascii=False)
    os.rename(f"/out/alpha/{name}.tmp", f"/out/alpha/{name}.json")
    return name, upside


if __name__ == "__main__":
    names = json.load(open("/out/names.json")) if MODE == "read" else [f[:-5] for f in sorted(os.listdir(READ))]
    if MODE == "alpha":
        os.makedirs("/out/alpha", exist_ok=True)
        names = [n for n in names if not os.path.exists(f"/out/alpha/{n}.json")]
    started = time.time()
    with Pool(PROCESSES, start) as pool:
        result = dict(pool.imap_unordered({"probe": probe, "alpha": alpha, "read": read}[MODE], names))
    json.dump(result, open(f"/out/{MODE}-list.json" if MODE == "alpha" else f"/out/{MODE}.json", "w"), ensure_ascii=False)
    print(MODE, len(result), "ảnh", round(time.time() - started), "giây")
