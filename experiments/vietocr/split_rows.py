"""Tách hàng: chia một khung chữ thành từng hàng, mỗi hàng thành từng cụm chữ (ô bảng), vì VietOCR chỉ đọc được mỗi lần một dòng.
Các số nhân với cỡ chữ (letter) chỉnh trên ảnh sạch của app (chữ khoảng 32 px, đã xóa kẻ bảng)."""
import cv2
import numpy as np

# Một vết mực là (x, y, rộng, cao, số điểm mực); một cụm chữ là (x0, y0, x1, y1)


def middle(blob):
    """Vị trí giữa theo chiều dọc của một vết mực."""
    return blob[1] + blob[3] / 2


def row_middle(row):
    """Vị trí giữa theo chiều dọc của một hàng (danh sách vết mực)."""
    return float(np.median([middle(blob) for blob in row]))


def ink_mask(gray):
    """Điểm mực: tối hơn ngưỡng tự tìm theo ảnh (Otsu).
    Đầu vào: ảnh xám. Đầu ra: mặt nạ mực (uint8, 1 là mực)."""
    level, _ = cv2.threshold(cv2.GaussianBlur(gray, (3, 3), 0), 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    return (gray < min(200, max(130, level + 10))).astype(np.uint8)


def find_letters(gray):
    """Tìm các nét chữ.
    Đầu vào: ảnh xám. Đầu ra: (cỡ chữ px, danh sách vết mực là chữ)."""
    height = gray.shape[0]

    # Vết mực, cỡ chữ là trung vị chiều cao các vết cỡ chữ
    blobs = cv2.connectedComponentsWithStats(ink_mask(gray), 8)[2][1:].tolist()
    letter_heights = [h for _, _, w, h, _ in blobs if 12 <= h <= 70 and w <= 4 * h]
    letter = float(np.median(letter_heights)) if letter_heights else 24.0
    return letter, [blob for blob in blobs if is_letter(blob, letter, height)]


def is_letter(blob, letter, height):
    """Vết mực có giống chữ theo cỡ chữ không: bỏ vết nhỏ, nét kẻ ngang, nét kẻ dọc, chữ bị mép khung cắt cụt.
    Đầu vào: vết (x, y, w, h, diện tích mực), cỡ chữ px, chiều cao ảnh. Đầu ra: True nếu giữ."""
    _, y, w, h, area = blob
    if not (0.55 * letter <= h <= 2.2 * letter and w <= 6 * letter and area >= 0.08 * w * h): return False
    if h > 1.5 * letter and w < 0.2 * letter: return False
    return not (touches_edge(blob, height) and h < 0.75 * letter)


def touches_edge(blob, height):
    """Vết mực có chạm mép trên / mép dưới của khung không."""
    return blob[1] <= 1 or blob[1] + blob[3] >= height - 1


def group_rows(letters, letter):
    """Nối các chữ kề nhau từ trái sang phải thành hàng, chịu được ảnh hơi nghiêng.
    Đầu vào: các vết mực, cỡ chữ. Đầu ra: danh sách hàng, từ trên xuống."""
    rows = []
    for blob in sorted(letters, key=lambda blob: blob[0]):
        nearest = None
        for row in rows:
            gap = max(0, blob[0] - row['right'])
            distance = abs(middle(blob) - row['middle'])
            if distance < 0.6 * letter + 0.03 * gap and (nearest is None or distance < nearest[0]): nearest = (distance, row)
        if nearest:
            row = nearest[1]
            row['blobs'].append(blob)
            row['right'] = max(row['right'], blob[0] + blob[2])
            row['middle'] = row_middle(row['blobs'][-6:])
        else:
            rows.append({'blobs': [blob], 'right': blob[0] + blob[2], 'middle': middle(blob)})
    return sorted((row['blobs'] for row in rows), key=row_middle)


def merge_accents(rows, letter):
    """Dấu mũ, dấu thanh tách rời khỏi chữ bị coi là một hàng: nhập vào hàng chữ ngay cạnh.
    Đầu vào: các hàng, cỡ chữ. Đầu ra: các hàng còn lại."""
    ink_width = lambda row: sum(blob[2] for blob in row)
    overlaps = lambda a, b: a[0] < b[0] + b[2] and b[0] < a[0] + a[2]
    merged = set()
    for index in sorted(range(len(rows)), key=lambda index: ink_width(rows[index])):
        for other in range(len(rows)):
            if other == index or ink_width(rows[other]) <= ink_width(rows[index]): continue
            if abs(row_middle(rows[other]) - row_middle(rows[index])) > 1.25 * letter: continue
            if all(any(overlaps(blob, base) for base in rows[other]) for blob in rows[index]):
                rows[other] = sorted(rows[other] + rows[index], key=lambda blob: blob[0])
                merged.add(index)
                break
    return [row for index, row in enumerate(rows) if index not in merged]


def split_rows(gray):
    """Tách khung thành hàng, hàng thành cụm chữ cách nhau khoảng trống rộng.
    Đầu vào: ảnh xám của khung. Đầu ra: danh sách hàng từ trên xuống, mỗi hàng là các cụm từ trái sang phải;
    không thấy chữ: một cụm là cả khung."""
    height, width = gray.shape
    letter, letters = find_letters(gray)
    if not letters: return [[(0, 0, width, height)]]

    # Bỏ hàng của dòng trên, dòng dưới bị khung cắt ngang; hàng nào cũng bị cắt thì giữ
    rows = group_rows(letters, letter)
    if len(rows) > 1: rows = [row for row in rows if 0.3 * letter < row_middle(row) < height - 0.3 * letter] or rows
    rows = merge_accents(rows, letter)
    if len(rows) > 1: rows = [row for row in rows if sum(touches_edge(blob, height) for blob in row) <= 0.5 * len(row)] or rows

    # Cắt hàng thành cụm, chừa viền đủ cho dấu
    pad_x = int(0.5 * letter)
    pad_y = int((0.45 if len(rows) > 1 else 0.8) * letter)
    result = []
    for row in rows:
        groups = []
        for x, y, w, h, _ in row:
            if groups and x - groups[-1][2] < 1.6 * letter:
                x0, y0, x1, y1 = groups[-1]
                groups[-1] = [x0, min(y0, y), max(x1, x + w), max(y1, y + h)]
            else:
                groups.append([x, y, x + w, y + h])
        result.append([(max(0, x0 - pad_x), max(0, y0 - pad_y), min(width, x1 + pad_x), min(height, y1 + pad_y)) for x0, y0, x1, y1 in groups])
    return result
