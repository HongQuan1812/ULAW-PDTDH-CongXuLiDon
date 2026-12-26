"""Tách hàng bằng mặt nạ của bộ lọc cạnh (thay split_rows.py): không dò lại nét chữ.
Vùng chữ (letters) cho biết chỗ nào là chữ; đường kẻ (grid) làm ranh giới hàng, ô. Hai dòng sát nhau mà không có kẻ ngăn thì chia theo chỗ ít chữ nhất."""
import cv2
import numpy as np

# Một vùng chữ là [x0, y0, x1, y1] (x1, y1 không tính)


def letter_size(boxes):
    """Cỡ chữ: chiều cao vùng chữ nằm ngang (một cụm từ một dòng), lấy ở giữa.
    Đầu vào: các vùng chữ. Đầu ra: cỡ chữ px."""
    heights = [y1 - y0 for x0, y0, x1, y1 in boxes if x1 - x0 >= y1 - y0 and y1 - y0 >= 8]
    return float(np.median(heights)) if heights else 24.0


def split_tall(box, letters, letter):
    """Vùng cao hơn 1,7 lần cỡ chữ là nhiều dòng dính nhau: chia tại hàng điểm ít chữ nhất, lặp tới khi hết dính.
    Đầu vào: vùng, mặt nạ chữ 0 / 1, cỡ chữ. Đầu ra: các vùng một dòng."""
    x0, y0, x1, y1 = box
    if y1 - y0 <= 1.7 * letter: return [box]
    profile = letters[y0:y1, x0:x1].sum(axis=1)
    # Chỉ tìm chỗ cắt cách hai mép ít nhất nửa chữ
    low, high = int(0.5 * letter), (y1 - y0) - int(0.5 * letter)
    if high <= low: return [box]
    cut = y0 + low + int(np.argmin(profile[low:high]))
    return split_tall([x0, y0, x1, cut], letters, letter) + split_tall([x0, cut, x1, y1], letters, letter)


def tighten(box, letters):
    """Thu vùng về sát chữ sau khi chia. Đầu vào: vùng, mặt nạ. Đầu ra: vùng, hoặc None nếu không còn chữ."""
    x0, y0, x1, y1 = box
    rows, cols = np.nonzero(letters[y0:y1, x0:x1])
    if not len(rows): return None
    return [x0 + cols.min(), y0 + rows.min(), x0 + cols.max() + 1, y0 + rows.max() + 1]


def group_rows(boxes, letter):
    """Nối các vùng chữ từ trái sang phải thành hàng, chịu được ảnh hơi nghiêng (như split_rows.group_rows).
    Đầu vào: các vùng, cỡ chữ. Đầu ra: các hàng từ trên xuống, mỗi hàng là các vùng từ trái sang phải."""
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


def split_mask(letters_image, grid_image):
    """Tách trang (hoặc khung) thành hàng, hàng thành ô.
    Đầu vào: mặt nạ vùng chữ, mặt nạ đường kẻ (ảnh xám, trắng là có), cùng cỡ.
    Đầu ra: (danh sách hàng từ trên xuống, mỗi hàng là các ô (x0, y0, x1, y1) từ trái sang phải; cỡ chữ)."""
    height, width = letters_image.shape
    grid = grid_image > 0

    # Đường kẻ là ranh giới: xóa vùng chữ đè lên kẻ (nới kẻ thêm 2 px) để chữ hai bên kẻ không dính nhau
    letters = (letters_image > 0) & ~cv2.dilate(grid.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
    count, _, stats, _ = cv2.connectedComponentsWithStats(letters.astype(np.uint8), 8)
    boxes = [[x, y, x + w, y + h] for x, y, w, h, area in stats[1:].tolist() if area >= 30]
    if not boxes: return [], 24.0
    letter = letter_size(boxes)

    # Bỏ vùng quá nhỏ (vết bẩn), chia vùng nhiều dòng dính nhau
    boxes = [box for box in boxes if box[3] - box[1] >= 0.35 * letter]
    letters = letters.astype(np.uint8)
    boxes = [tight for box in boxes for part in split_tall(box, letters, letter) if (tight := tighten(part, letters))]

    # Gom hàng; trong hàng, vùng sát nhau (khoảng trống dưới 1,6 chữ, không có kẻ dọc ở giữa) là một ô
    pad_x, pad_y = int(0.5 * letter), int(0.45 * letter)
    result = []
    for row in group_rows(boxes, letter):
        cells = []
        for box in row:
            if cells:
                last = cells[-1]
                top, bottom = min(last[1], box[1]), max(last[3], box[3])
                between = grid[top:bottom, last[2]:max(last[2], box[0])]
                if box[0] - last[2] < 1.6 * letter and not between.any(axis=0).any():
                    cells[-1] = [last[0], top, max(last[2], box[2]), bottom]
                    continue
            cells.append(list(box))
        result.append([(max(0, x0 - pad_x), max(0, y0 - pad_y), min(width, x1 + pad_x), min(height, y1 + pad_y)) for x0, y0, x1, y1 in cells])
    return result, letter
