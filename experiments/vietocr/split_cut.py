"""Tách hàng kiểu cắt (README, mục Tách hàng kiểu cắt): cắt ngang / dọc theo khe trống, không gom vết.
Bước 1 có ba bản: letter_marks (bản 1: vết chữ, tệp letters/ của clean_pages.mts), ink_marks (bản 2, 3: vết mực trên ảnh sạch, cỡ chữ cố định 32 px),
found_marks (bản 4: vết mực lọc bằng split_rows.find_letters, cỡ chữ đo trên từng ảnh).
Bước 2–4 (split_cut) chung; bước 3 cắt lặp (bản 3, 4; bản 4 thêm cắt ngang ở chỗ mực thưa) hoặc một lượt (bản 1, 2). Mặt nạ kẻ: tệp grid/.
Ra: các hàng từ trên xuống, mỗi hàng là các ô (x0, y0, x1, y1) từ trái sang phải (x1, y1 không tính): mặt nạ chữ."""
import cv2
import numpy as np

from split_rows import find_letters, ink_mask, split_rows

LETTER = 32
BIG = int(0.35 * LETTER)          # bản 1: vết chữ cao hoặc rộng từ 11 px là vết lớn
NEAR = LETTER                     # vết nhỏ giữ lại nếu khe ngang < 32 và khe dọc < 32 tới một vết lớn / vết giống chữ
CUT_X = int(1.6 * LETTER)         # bản 1–3: khe dọc từ 51 px thì cắt ô; bản 4: từ 1,6 cỡ chữ đo được, không làm tròn (như split_rows)
# Các ngưỡng còn lại nhân với cỡ chữ (bản 1–3: 32 px, bản 4: cỡ đo được):
# dải ngang mỏng hơn 0,5 cỡ chữ nhập vào hàng bên cạnh · viền 0,5 / 0,45 cỡ chữ chừa cho dấu
TALL = 110                        # bản 6: ô (đã chừa viền) cao hơn 110 px là ô nhiều dòng, tách lại bằng split_rows
SPARSE = 0.25                     # bản 4: dòng có mực ≤ 25% đỉnh thấp hơn hai bên là chỗ thưa


def without_grid(mask, grid):
    """Bỏ phần đè lên kẻ (kẻ nới 2 px), để chữ hai bên kẻ không dính nhau (như split_mask).
    Đầu vào: mặt nạ, mặt nạ kẻ (bool). Đầu ra: mặt nạ (bool)."""
    return mask & ~cv2.dilate(grid.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)


def keep_near(stats, big, small):
    """Vết nhỏ nằm gần một vết lớn (khe ngang < 32 VÀ khe dọc < 32 giữa hai khung bao) thì giữ.
    Đầu vào: stats của connectedComponentsWithStats (bỏ nền), cờ vết lớn, cờ vết nhỏ được xét. Đầu ra: cờ vết nhỏ giữ lại."""
    x, y, w, h = (stats[:, i] for i in range(4))
    x1, y1 = x + w, y + h
    bx, by, bx1, by1 = x[big], y[big], x1[big], y1[big]
    near = np.zeros(len(stats), bool)
    if not big.any(): return near
    for i in np.nonzero(small)[0]:
        # Khe theo từng phương (chồng nhau thì khe 0)
        gap_x = np.maximum(0, np.maximum(bx - x1[i], x[i] - bx1))
        gap_y = np.maximum(0, np.maximum(by - y1[i], y[i] - by1))
        near[i] = bool(((gap_x < NEAR) & (gap_y < NEAR)).any())
    return near


def letter_marks(letters, grid):
    """Bước 1, bản 1: lọc vết chữ. Đầu vào: vết chữ, mặt nạ kẻ (bool). Đầu ra: mặt nạ các vết giữ lại (bool)."""
    count, labels, stats, _ = cv2.connectedComponentsWithStats(without_grid(letters, grid).astype(np.uint8), 8)
    if count <= 1: return np.zeros_like(letters)
    stats = stats[1:]
    big = (stats[:, 2] >= BIG) | (stats[:, 3] >= BIG)
    keep = big | keep_near(stats, big, ~big)
    return np.concatenate([[False], keep])[labels]


def ink_marks(page, grid):
    """Bước 1, bản 2: vết mực trên ảnh sạch, giữ vết giống chữ và dấu gần chữ.
    Đầu vào: ảnh sạch (xám), mặt nạ kẻ (bool). Đầu ra: mặt nạ các vết giữ lại (bool)."""
    # Mực: tối hơn ngưỡng Otsu (như split_rows.find_letters)
    level, _ = cv2.threshold(cv2.GaussianBlur(page, (3, 3), 0), 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    ink = without_grid(page < min(200, max(130, level + 10)), grid)
    count, labels, stats, _ = cv2.connectedComponentsWithStats(ink.astype(np.uint8), 8)
    if count <= 1: return np.zeros_like(ink)
    stats = stats[1:]
    w, h, area = stats[:, 2], stats[:, 3], stats[:, 4]

    # Vết giống chữ: luật is_letter của split_rows với cỡ chữ 32
    letter = ((0.55 * LETTER <= h) & (h <= 2.2 * LETTER) & (w <= 6 * LETTER) & (area >= 0.08 * w * h)
              & ~((h > 1.5 * LETTER) & (w < 0.2 * LETTER)))

    # Vết nhỏ (dấu, dấu chấm, dấu -) gần vết giống chữ
    small = (h < 0.55 * LETTER) & (w < LETTER)
    keep = letter | keep_near(stats, letter, small)
    return np.concatenate([[False], keep])[labels]


def found_marks(page, grid):
    """Bước 1, bản 4: vết mực giống chữ theo find_letters / is_letter của split_rows (cỡ chữ đo trên ảnh này).
    Đầu vào: ảnh sạch (xám), mặt nạ kẻ (bool). Đầu ra: (mặt nạ các vết giữ lại (bool), cỡ chữ px)."""
    # Tô trắng phần kẻ (nới 2 px) để chữ hai bên kẻ không dính nhau
    page = page.copy()
    page[~without_grid(np.ones_like(grid), grid)] = 255
    letter, letters = find_letters(page)

    # Đánh dấu lại đúng các vết find_letters giữ (cùng cách lấy vết nên cùng stats)
    count, labels, stats, _ = cv2.connectedComponentsWithStats(ink_mask(page), 8)
    kept = {tuple(blob) for blob in letters}
    keep = np.array([False] + [tuple(row) in kept for row in stats[1:].tolist()])
    return keep[labels], letter


def runs(filled):
    """Các đoạn liền có giá trị True. Đầu vào: mảng bool một chiều. Đầu ra: [(đầu, cuối)] (cuối không tính)."""
    edges = np.diff(np.concatenate([[0], filled.astype(np.int8), [0]]))
    return list(zip(np.nonzero(edges == 1)[0].tolist(), np.nonzero(edges == -1)[0].tolist()))


def merge_thin(bands, letter=LETTER):
    """Bước 3, phần dải mỏng: dải thấp hơn 0,5 cỡ chữ nhập vào hàng có khe nhỏ hơn; hai khe bằng nhau thì hàng dưới.
    Đầu vào: các dải [(y0, y1)] từ trên xuống, cỡ chữ. Đầu ra: các dải sau khi nhập."""
    bands, thin_height = list(bands), int(0.5 * letter)
    while len(bands) > 1:
        thin = next((i for i, (y0, y1) in enumerate(bands) if y1 - y0 < thin_height), None)
        if thin is None: break
        above = bands[thin][0] - bands[thin - 1][1] if thin > 0 else None
        below = bands[thin + 1][0] - bands[thin][1] if thin + 1 < len(bands) else None
        other = thin + 1 if above is None or (below is not None and below <= above) else thin - 1
        low, high = sorted((thin, other))
        bands[low:high + 1] = [(bands[low][0], bands[high][1])]
    return bands


def column_groups(piece, cut_x=CUT_X):
    """Chia theo khe dọc rộng từ cut_x; khe hẹp hơn thì nối hai đoạn.
    Đầu vào: mặt nạ vết của mảnh (bool), khe nhỏ nhất để cắt (px). Đầu ra: các đoạn [x0, x1] theo toạ độ của mảnh."""
    columns = runs(piece.any(axis=0))
    groups = [list(columns[0])]
    for x0, x1 in columns[1:]:
        if x0 - groups[-1][1] >= cut_x: groups.append([x0, x1])
        else: groups[-1][1] = x1
    return groups


def sparse_cuts(piece, letter):
    """Bản 4, bước d: chỗ mực thưa để cắt ngang khi không còn khe trống.
    Dòng y là chỗ thưa nếu: số mực (làm mượt 3 dòng) nhỏ nhất trong ±0,5 cỡ chữ; ≤ 25% đỉnh thấp hơn
    (đỉnh trên: lớn nhất trong 1 cỡ chữ phía trên, đỉnh dưới: 1 cỡ chữ phía dưới); hai phần cắt ra đều cao ≥ 0,55 cỡ chữ.
    Đầu vào: mặt nạ vết của mảnh (bool), cỡ chữ. Đầu ra: các dòng cắt (toạ độ của mảnh), từ trên xuống."""
    height = piece.shape[0]
    smooth = np.convolve(piece.sum(axis=1).astype(float), np.ones(3) / 3, 'same')
    reach, span, least = int(0.5 * letter), max(1, int(letter)), 0.55 * letter

    cuts, last = [], 0
    for y in range(height):
        if y - last < least or height - y < least: continue
        if smooth[y] > smooth[max(0, y - reach):y + reach + 1].min(): continue
        peak = min(smooth[max(0, y - span):y].max(), smooth[y + 1:y + 1 + span].max())
        if smooth[y] <= SPARSE * peak:
            cuts.append(y)
            last = y
    return cuts


def cut_region(marks, loop=True, letter=LETTER, sparse=False, cut_x=CUT_X):
    """Bước 3 trong một vùng: cắt thành các ô sát vết.
    Đầu vào: mặt nạ vết của vùng (bool, đã cắt theo khung vùng); loop: cắt lặp (bản 3, 4), False: một lượt (bản 1, 2);
    cỡ chữ; sparse: hết khe thì cắt ngang ở chỗ mực thưa (bản 4); cut_x: khe dọc nhỏ nhất để cắt (px).
    Đầu ra: các ô [x0, y0, x1, y1] theo toạ độ của vùng."""
    if not loop:
        # Một lượt: cắt ngang cả vùng, mỗi dải cắt dọc, rồi thu sát
        cells = []
        for y0, y1 in merge_thin(runs(marks.any(axis=1)), letter):
            band = marks[y0:y1]
            for x0, x1 in column_groups(band, cut_x):
                rows = np.nonzero(band[:, x0:x1].any(axis=1))[0]
                cells.append([x0, y0 + int(rows[0]), x1, y0 + int(rows[-1]) + 1])
        return cells

    cells, pieces = [], [(0, 0, marks.shape[1], marks.shape[0])]
    while pieces:
        x0, y0, x1, y1 = pieces.pop()

        # a. Thu về khung từ vết đầu tới vết cuối của mảnh
        piece = marks[y0:y1, x0:x1]
        rows, cols = np.nonzero(piece.any(axis=1))[0], np.nonzero(piece.any(axis=0))[0]
        if not len(rows): continue
        x0, x1, y0, y1 = x0 + int(cols[0]), x0 + int(cols[-1]) + 1, y0 + int(rows[0]), y0 + int(rows[-1]) + 1
        piece = marks[y0:y1, x0:x1]

        # b. Cắt ngang được thì mỗi dải là mảnh mới
        bands = merge_thin(runs(piece.any(axis=1)), letter)
        if len(bands) > 1:
            pieces += [(x0, y0 + top, x1, y0 + bottom) for top, bottom in bands]
            continue

        # c. Không thì cắt dọc
        groups = column_groups(piece, cut_x)
        if len(groups) > 1:
            pieces += [(x0 + left, y0, x0 + right, y1) for left, right in groups]
            continue

        # d. Bản 4: hết khe trống thì cắt ngang ở chỗ mực thưa
        cuts = sparse_cuts(piece, letter) if sparse else []
        if cuts:
            edges = [0] + cuts + [y1 - y0]
            pieces += [(x0, y0 + top, x1, y0 + bottom) for top, bottom in zip(edges, edges[1:])]
            continue

        # e. Không cắt được nữa: mảnh là một ô
        cells.append([x0, y0, x1, y1])
    return cells


def group_rows(boxes, letter=LETTER):
    """Xếp ô các vùng thành hàng của cả trang để ghép chữ (như split_mask.group_rows).
    Đầu vào: các ô, cỡ chữ. Đầu ra: các hàng từ trên xuống, mỗi hàng là các ô từ trái sang phải."""
    middle = lambda box: (box[1] + box[3]) / 2
    rows = []
    for box in sorted(boxes, key=lambda box: box[0]):
        nearest = None
        for row in rows:
            gap = max(0, box[0] - row['right'])
            distance = abs(middle(box) - row['middle'])
            if distance < 0.6 * letter + 0.03 * gap and (nearest is None or distance < nearest[0]): nearest = (distance, row)
        if nearest:
            row = nearest[1]
            row['boxes'].append(box)
            row['right'] = max(row['right'], box[2])
            row['middle'] = float(np.median([middle(b) for b in row['boxes'][-6:]]))
        else:
            rows.append({'boxes': [box], 'right': box[2], 'middle': middle(box)})
    return [row['boxes'] for row in sorted(rows, key=lambda row: row['middle'])]


def split_cut(page, grid_image, version=4, letters_image=None):
    """Tách trang thành hàng, hàng thành ô.
    Đầu vào: ảnh sạch, mặt nạ kẻ (ảnh xám, trắng là có), cùng cỡ; bản (README, mục Tách hàng kiểu cắt);
    vết chữ (letters_image, chỉ bản 1 cần).
    Đầu ra: danh sách hàng, mỗi hàng là các ô (x0, y0, x1, y1) đã chừa viền."""
    height, width = page.shape
    grid = grid_image > 0
    letter = LETTER
    if version == 1: marks = letter_marks(letters_image > 0, grid)
    elif version in (2, 3): marks = ink_marks(page, grid)
    else: marks, letter = found_marks(page, grid)
    loop, sparse = version >= 3, version >= 4
    cut_x = 1.6 * letter if version >= 4 else CUT_X

    # Bước 2: đường kẻ (nới 2 px) chia trang thành các vùng; vùng nào có vết thì cắt trong vùng đó
    free = ~cv2.dilate(grid.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
    _, regions, stats, _ = cv2.connectedComponentsWithStats(free.astype(np.uint8), 4)
    boxes = []
    for region in np.unique(regions[marks]).tolist():
        x, y, w, h = stats[region, :4].tolist()
        inside = marks[y:y + h, x:x + w] & (regions[y:y + h, x:x + w] == region)
        boxes += [[x + x0, y + y0, x + x1, y + y1] for x0, y0, x1, y1 in cut_region(inside, loop, letter, sparse, cut_x)]

    # Bước 4: chừa viền cho dấu, xếp hàng
    pad_x, pad_y = int(0.5 * letter), int(0.45 * letter)
    padded = [(max(0, x0 - pad_x), max(0, y0 - pad_y), min(width, x1 + pad_x), min(height, y1 + pad_y)) for x0, y0, x1, y1 in boxes]
    if version < 6: return group_rows(padded, letter)

    # Bản 6: ô nhiều dòng cắt từ ảnh sạch, split_rows tách lại thành hàng, cụm; xếp hàng lại cả trang
    resplit = []
    for x0, y0, x1, y1 in padded:
        if y1 - y0 <= TALL: resplit.append((x0, y0, x1, y1)); continue
        for row in split_rows(page[y0:y1, x0:x1]):
            resplit += [(x0 + cx0, y0 + cy0, x0 + cx1, y0 + cy1) for cx0, cy0, cx1, cy1 in row]
    return group_rows(resplit, letter)
