"""Đo cách chụp của từng ảnh gốc: nghiêng, xéo, chữ nhỏ, nét, sáng tối, lóa, bị cắt. Ghi /out/measures.json.
Vị trí ô chữ lấy từ out/pages/app (máy tìm được), không dùng đáp án. Chạy sau pages.mts MODE=app: sh run.sh measure.py"""
import json, os
from multiprocessing import Pool
import cv2
import numpy as np

PAGES = '/out/pages/app'
# Một chữ là mờ khi mép nhòe rộng hơn 1/4 chiều cao chữ và trên 3,5 px (ảnh nét thì mép vẫn rộng khoảng 2,5 px, chữ nhỏ dễ bị oan)
BLUR_RATIO, BLUR_PX = 0.25, 3.5


def load_photo(name, run):
    """Ảnh gốc xám theo hướng đọc và khung các ô trên ảnh đó.
    Đầu vào: tên ảnh, kết quả đọc. Đầu ra: (ảnh xám, mảng khung n × 4)."""
    photo = cv2.imread(f'/images/{name}', cv2.IMREAD_GRAYSCALE)
    clean_width, clean_height = run['clean']
    if run['turned']:
        photo = np.rot90(photo).copy()
        clean_width, clean_height = clean_height, clean_width
    scale_x, scale_y = photo.shape[1] / clean_width, photo.shape[0] / clean_height
    boxes = np.array([cell['box'] for cell in run['cells']], float).reshape(-1, 4)
    return photo, boxes * [scale_x, scale_y, scale_x, scale_y]


def fit_lines(angles, positions, lengths):
    """Góc giữa của một họ đường, và góc đó đổi bao nhiêu từ mép này sang mép kia (chụp xéo thì các đường chụm lại).
    Đầu vào: góc (độ), vị trí, độ dài từng đường. Đầu ra: (góc giữa, độ đổi), None khi ít đường quá."""
    if len(angles) < 8: return None, None
    middle = np.median(np.repeat(angles, np.maximum(1, (lengths / 40).astype(int))))
    keep = abs(angles - middle) < 12
    angles, positions, lengths = angles[keep], positions[keep], lengths[keep]
    if len(angles) < 8: return middle, None

    # Đường thẳng góc theo vị trí, bỏ dần các đường lạc
    for _ in range(3):
        line = np.polyfit(positions, angles, 1, w=np.sqrt(lengths))
        error = abs(angles - np.polyval(line, positions))
        keep = error <= max(.3, 2.5 * np.median(error))
        angles, positions, lengths = angles[keep], positions[keep], lengths[keep]
        if len(angles) < 8: break
    low, high = np.percentile(positions, [5, 95])
    return middle, abs(line[0]) * (high - low)


def tilt_and_skew(page):
    """Nghiêng và xéo, đo từ các đường thẳng dài (đường kẻ, dòng chữ).
    Đầu vào: ảnh xám đã về cạnh dài 2000 px. Đầu ra: (lệch so với ngang / dọc, độ chụm), đơn vị độ."""
    found = cv2.createLineSegmentDetector().detect(cv2.GaussianBlur(page, (0, 0), 1))[0]
    lines = found.reshape(-1, 4) if found is not None else np.zeros((0, 4))
    step = lines[:, 2:] - lines[:, :2]
    lengths = np.hypot(*step.T)
    keep = lengths > 60
    lines, step, lengths = lines[keep], step[keep], lengths[keep]

    # Chia hai họ: gần ngang, gần dọc
    angles = (np.degrees(np.arctan2(step[:, 1], step[:, 0])) + 45) % 180 - 45
    flat = angles < 45
    middle_x, middle_y = (lines[:, 0] + lines[:, 2]) / 2, (lines[:, 1] + lines[:, 3]) / 2
    families = [fit_lines(angles[flat], middle_y[flat], lengths[flat]), fit_lines(angles[~flat] - 90, middle_x[~flat], lengths[~flat])]
    return max([abs(tilt) for tilt, _ in families if tilt is not None] or [0]), max([skew for _, skew in families if skew is not None] or [0])


def light(page):
    """Độ sáng nền, độ đều, độ đậm của chữ, theo lưới 16 × 16; ô không có chữ thì bỏ.
    Đầu vào: ảnh xám đã về cạnh dài 2000 px. Đầu ra: (nền, đều, đậm); ít ô quá: None."""
    paper, contrast = [], []
    for row in np.array_split(np.arange(page.shape[0]), 16):
        for column in np.array_split(np.arange(page.shape[1]), 16):
            tile = page[row[0]:row[-1] + 1, column[0]:column[-1] + 1]
            bright, dark = np.percentile(tile, 90), np.percentile(tile, 2)
            if bright - dark > 40 and bright > 90: paper.append(bright); contrast.append(bright - dark)
    if len(paper) < 10: return None, None, None
    return np.median(paper), np.percentile(paper, 10) / np.percentile(paper, 90), np.percentile(contrast, 20)


def letter_height(photo, boxes):
    """Chiều cao chữ (px trên ảnh gốc): phần có mực trong từng ô, lấy ô ở giữa.
    Đầu vào: ảnh gốc xám, khung các ô. Đầu ra: px, không đo được: 0."""
    heights = []
    for left, top, right, bottom in boxes.astype(int):
        patch = photo[max(0, top):bottom + 1, max(0, left):right + 1].astype('f4')
        if min(patch.shape) < 4: continue
        level = (np.percentile(patch, 85) + np.percentile(patch, 3)) / 2
        inked = np.where((patch < level).mean(1) > .02)[0]
        if len(inked): heights.append(inked[-1] - inked[0] + 1)
    return np.median(heights) if heights else 0


def letter_edges(photo, boxes):
    """Độ rộng mép và chiều cao từng chữ: độ đậm của chữ chia độ dốc sáng tối ở mép.
    Đầu vào: ảnh gốc xám, khung các ô có chữ. Đầu ra: mảng n × 2 (rộng mép, cao chữ), px."""
    letters = []
    for left, top, right, bottom in np.c_[np.floor(boxes[:, :2]), np.ceil(boxes[:, 2:])].astype(int) if len(boxes) else []:
        height = bottom - top
        margin = max(2, height // 8)
        patch = photo[max(0, top - margin):bottom + margin, max(0, left - margin):right + margin].astype('f4')
        if min(patch.shape) < 6: continue

        # Chữ sáng trên nền tối thì đảo; mực = nền quanh chữ trừ điểm ảnh
        if np.percentile(patch, 97) - np.median(patch) > np.median(patch) - np.percentile(patch, 3): patch = 255 - patch
        ink = cv2.morphologyEx(patch, cv2.MORPH_CLOSE, np.ones((2 * (height // 2) + 3,) * 2)) - patch
        darkest = np.percentile(ink, 97)
        if darkest < 15: continue
        slope = np.hypot(cv2.Sobel(patch, cv2.CV_32F, 1, 0, scale=.125), cv2.Sobel(patch, cv2.CV_32F, 0, 1, scale=.125))
        count, blobs, stats, _ = cv2.connectedComponentsWithStats((ink > .5 * darkest).astype('u1'), connectivity=8)

        # Từng vết cỡ một chữ: bỏ dấu, đường kẻ, chữ dính liền, vết chạm mép ô
        for index in range(1, count):
            x, y, width, tall, area = stats[index]
            if tall < max(5, .3 * height) or tall > 1.05 * height or width > 2.2 * tall or area < 8 or x == 0 or x + width == patch.shape[1]: continue
            window = np.s_[max(0, y - 2):y + tall + 2, max(0, x - 2):x + width + 2]
            letter = (blobs[window] == index).astype('u1')
            edge = cv2.dilate(letter, np.ones((3, 3))) > cv2.erode(letter, np.ones((3, 3)))
            contrast, steepest = np.percentile(ink[window][letter > 0], 90), np.percentile(slope[window][edge], 75)
            if contrast >= 12 and steepest > 0: letters.append((contrast / steepest, tall))
    return np.array(letters, float).reshape(-1, 2)


def blur_share(letters):
    """Phần chữ bị mờ. Đầu vào: mảng của letter_edges. Đầu ra: 0–1; dưới 8 chữ: None."""
    if len(letters) < 8: return None
    return float(np.mean((letters[:, 0] > BLUR_RATIO * letters[:, 1]) & (letters[:, 0] > BLUR_PX)))


def glare_share(photo, boxes):
    """Phần vùng chữ bị cháy trắng, sáng hơn hẳn giấy xung quanh. Đã bỏ: hay chê nhầm giấy sáng bình thường.
    Đầu vào: ảnh gốc xám, khung các ô. Đầu ra: 0–1."""
    # Nền giấy ở cỡ nhỏ (xóa chữ), và nền trung bình của vùng rộng quanh đó
    scale = 1000 / max(photo.shape)
    small = cv2.resize(photo, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    paper = cv2.GaussianBlur(cv2.morphologyEx(small, cv2.MORPH_CLOSE, np.ones((15, 15))), (0, 0), 4)
    around = cv2.medianBlur(cv2.resize(paper, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA), 101)
    around = cv2.resize(around, (small.shape[1], small.shape[0]))

    # Chỉ xét trong vùng có chữ, bỏ mảng nhỏ
    corners = np.r_[boxes[:, :2], boxes[:, 2:]].astype('f4') * np.float32(scale)
    text_area = np.zeros_like(small)
    cv2.fillConvexPoly(text_area, cv2.convexHull(corners).astype(int), 1)
    burnt = ((paper >= 238) & (paper.astype(int) - around >= 22) & (text_area > 0)).astype('u1')
    areas = cv2.connectedComponentsWithStats(burnt)[2][1:, 4]
    return float(areas[areas >= 300].sum() / max(1, text_area.sum()))


def cut_share(photo, boxes, run):
    """Phần dòng có chữ chạm mép ảnh, chỉ tính chữ đọc chắc. Đã bỏ: hay bắt nhầm trang bên cạnh của sổ mở đôi.
    Đầu vào: ảnh gốc xám, khung các ô, kết quả đọc. Đầu ra: 0–1."""
    sure = np.array([cell['prob'] >= .8 and sum(map(str.isalnum, cell['text'])) >= 2 for cell in run['cells']])
    if not sure.any(): return 0.
    height, width = photo.shape
    margin = max(2, .2 * np.median(boxes[:, 3] - boxes[:, 1]))
    words = boxes[sure]
    rows = max(5, len({cell['row'] for cell, is_sure in zip(run['cells'], sure) if is_sure}))
    columns = max(5, len(words) / rows)
    sides = [((words[:, 0] < margin).sum(), rows), ((words[:, 2] > width - margin).sum(), rows),
             ((words[:, 1] < margin).sum(), columns), ((words[:, 3] > height - margin).sum(), columns)]
    return float(min(1, max([count / total for count, total in sides if count >= 3] or [0])))


def measure_photo(file_name):
    """Mọi số đo của một ảnh. Đầu vào: "<ảnh>.json" trong PAGES. Đầu ra: (tên ảnh, dict số đo)."""
    cv2.setNumThreads(1)
    name = file_name[:-5]
    run = json.load(open(f'{PAGES}/{file_name}', encoding='utf-8'))
    photo, boxes = load_photo(name, run)

    # Nghiêng, sáng tối: đo trên cả ảnh ở hướng chụp, đưa về cạnh dài 2000 px
    upright = cv2.imread(f'/images/{name}', cv2.IMREAD_GRAYSCALE)
    scale = 2000 / max(upright.shape)
    page = cv2.resize(upright, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_CUBIC)
    tilt, skew = tilt_and_skew(page)
    paper, evenness, contrast = light(page)

    # Còn lại: đo ở chỗ có chữ
    has_text = np.array([any(map(str.isalnum, cell['text'])) for cell in run['cells']], bool)
    measures = dict(tilt=tilt, skew=skew, paper=paper, evenness=evenness, contrast=contrast, letter=letter_height(photo, boxes),
                    blur=blur_share(letter_edges(photo, boxes[has_text])), glare=glare_share(photo, boxes), cut=cut_share(photo, boxes, run))
    return name, {key: None if number is None else float(number) for key, number in measures.items()}


if __name__ == '__main__':
    files = sorted(name for name in os.listdir(PAGES) if name.endswith('.json'))
    with Pool(6) as pool: measures = dict(pool.map(measure_photo, files, chunksize=4))
    json.dump(measures, open('/out/measures.json', 'w', encoding='utf-8'), ensure_ascii=False)
    for key in ('tilt', 'skew', 'paper', 'evenness', 'contrast', 'letter', 'blur', 'glare', 'cut'):
        print(key.ljust(9), 'p5 / 25 / 50 / 75 / 95:', *np.percentile([one[key] for one in measures.values() if one[key] is not None], [5, 25, 50, 75, 95]).round(3))
