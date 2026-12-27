"""Tách hàng kiểu cắt (README, mục Tách hàng kiểu cắt): cắt ngang / dọc theo khe trống, không gom vết.
Vào: vết chữ (tệp letters/ của clean_pages.mts), mặt nạ kẻ (grid/). Cỡ chữ cố định 32 px (app đã đổi cỡ ảnh), không đo lại.
Ra: các hàng từ trên xuống, mỗi hàng là các ô (x0, y0, x1, y1) từ trái sang phải (x1, y1 không tính): mặt nạ chữ."""
import cv2
import numpy as np

LETTER = 32
BIG = int(0.35 * LETTER)          # 11 px: vết cao hoặc rộng từ đây là vết lớn
NEAR = LETTER                     # vết nhỏ giữ lại nếu khe ngang < 32 và khe dọc < 32 tới một vết lớn
THIN = LETTER // 2                # dải ngang mỏng hơn 16 px nhập vào hàng bên cạnh
CUT_X = int(1.6 * LETTER)         # khe dọc từ 51 px thì cắt ô
PAD_X, PAD_Y = int(0.5 * LETTER), int(0.45 * LETTER)  # viền chừa cho dấu (như split_mask)


def keep_marks(letters, grid):
    """Bước 1: lọc vết. Đầu vào: vết chữ, mặt nạ kẻ (bool). Đầu ra: mặt nạ các vết giữ lại (bool)."""
    # Vết đè lên kẻ (kẻ nới 2 px) bỏ, để chữ hai bên kẻ không dính nhau (như split_mask)
    marks = letters & ~cv2.dilate(grid.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
    count, labels, stats, _ = cv2.connectedComponentsWithStats(marks.astype(np.uint8), 8)
    if count <= 1: return np.zeros_like(marks)
    x, y, w, h = (stats[1:, i] for i in range(4))
    x1, y1 = x + w, y + h
    big = (w >= BIG) | (h >= BIG)
    keep = big.copy()
    bx, by, bx1, by1 = x[big], y[big], x1[big], y1[big]
    for i in np.nonzero(~big)[0]:
        # Khe giữa hai khung bao theo từng phương (chồng nhau thì khe 0)
        gap_x = np.maximum(0, np.maximum(bx - x1[i], x[i] - bx1))
        gap_y = np.maximum(0, np.maximum(by - y1[i], y[i] - by1))
        keep[i] = bool(((gap_x < NEAR) & (gap_y < NEAR)).any())
    return np.concatenate([[False], keep])[labels]


def runs(filled):
    """Các đoạn liền có giá trị True. Đầu vào: mảng bool một chiều. Đầu ra: [(đầu, cuối)] (cuối không tính)."""
    edges = np.diff(np.concatenate([[0], filled.astype(np.int8), [0]]))
    return list(zip(np.nonzero(edges == 1)[0].tolist(), np.nonzero(edges == -1)[0].tolist()))


def merge_thin(bands):
    """Bước 3, phần dải mỏng: dải thấp hơn 16 px nhập vào hàng có khe nhỏ hơn; hai khe bằng nhau thì hàng dưới.
    Đầu vào: các dải [(y0, y1)] từ trên xuống. Đầu ra: các dải sau khi nhập."""
    bands = list(bands)
    while len(bands) > 1:
        thin = next((i for i, (y0, y1) in enumerate(bands) if y1 - y0 < THIN), None)
        if thin is None: break
        above = bands[thin][0] - bands[thin - 1][1] if thin > 0 else None
        below = bands[thin + 1][0] - bands[thin][1] if thin + 1 < len(bands) else None
        other = thin + 1 if above is None or (below is not None and below <= above) else thin - 1
        low, high = sorted((thin, other))
        bands[low:high + 1] = [(bands[low][0], bands[high][1])]
    return bands


def cut_region(marks):
    """Bước 3–5 trong một vùng. Đầu vào: mặt nạ vết của vùng (bool, đã cắt theo khung vùng).
    Đầu ra: các ô [x0, y0, x1, y1] sát vết, theo toạ độ của vùng."""
    cells = []
    for y0, y1 in merge_thin(runs(marks.any(axis=1))):
        band = marks[y0:y1]
        columns = runs(band.any(axis=0))
        # Bước 4: khe dọc rộng từ 51 px thì cắt; khe hẹp hơn thì nối hai đoạn
        groups = [list(columns[0])]
        for x0, x1 in columns[1:]:
            if x0 - groups[-1][1] >= CUT_X: groups.append([x0, x1])
            else: groups[-1][1] = x1
        for x0, x1 in groups:
            # Bước 5: thu về sát vết
            rows = np.nonzero(band[:, x0:x1].any(axis=1))[0]
            cells.append([x0, y0 + int(rows[0]), x1, y0 + int(rows[-1]) + 1])
    return cells


def group_rows(boxes):
    """Xếp ô các vùng thành hàng của cả trang để ghép chữ (như split_mask.group_rows, cỡ chữ 32).
    Đầu vào: các ô. Đầu ra: các hàng từ trên xuống, mỗi hàng là các ô từ trái sang phải."""
    middle = lambda box: (box[1] + box[3]) / 2
    rows = []
    for box in sorted(boxes, key=lambda box: box[0]):
        nearest = None
        for row in rows:
            gap = max(0, box[0] - row['right'])
            distance = abs(middle(box) - row['middle'])
            if distance < 0.6 * LETTER + 0.03 * gap and (nearest is None or distance < nearest[0]): nearest = (distance, row)
        if nearest:
            row = nearest[1]
            row['boxes'].append(box)
            row['right'] = max(row['right'], box[2])
            row['middle'] = float(np.median([middle(b) for b in row['boxes'][-6:]]))
        else:
            rows.append({'boxes': [box], 'right': box[2], 'middle': middle(box)})
    return [row['boxes'] for row in sorted(rows, key=lambda row: row['middle'])]


def split_cut(letters_image, grid_image):
    """Tách trang thành hàng, hàng thành ô. Đầu vào: vết chữ, mặt nạ kẻ (ảnh xám, trắng là có), cùng cỡ.
    Đầu ra: danh sách hàng, mỗi hàng là các ô (x0, y0, x1, y1) đã chừa viền."""
    height, width = letters_image.shape
    grid = grid_image > 0
    marks = keep_marks(letters_image > 0, grid)

    # Bước 2: đường kẻ (nới 2 px) chia trang thành các vùng; vùng nào có vết thì cắt trong vùng đó
    free = ~cv2.dilate(grid.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
    _, regions, stats, _ = cv2.connectedComponentsWithStats(free.astype(np.uint8), 4)
    boxes = []
    for region in np.unique(regions[marks]).tolist():
        x, y, w, h = stats[region, :4].tolist()
        inside = marks[y:y + h, x:x + w] & (regions[y:y + h, x:x + w] == region)
        boxes += [[x + x0, y + y0, x + x1, y + y1] for x0, y0, x1, y1 in cut_region(inside)]

    return [[(max(0, x0 - PAD_X), max(0, y0 - PAD_Y), min(width, x1 + PAD_X), min(height, y1 + PAD_Y))
             for x0, y0, x1, y1 in row] for row in group_rows(boxes)]
