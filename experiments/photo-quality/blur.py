"""Làm mờ giả ảnh rõ từng mức rồi cho OCR đọc lại các ô cũ, xem mờ cỡ nào thì đọc khác đi, để đặt ngưỡng cảnh báo mờ.
Bộ ảnh hầu như không có ảnh mờ thật. Chạy sau readable.mts, measure.py: sh run.sh blur.py. Ghi /out/blur.json."""
import json, os, re, unicodedata, urllib.request, uuid, zlib
from concurrent.futures import ThreadPoolExecutor
import cv2
import numpy as np
from measure import PAGES, blur_share, letter_edges, load_photo

PHOTOS, CELLS = 28, 36
# Độ mờ (sigma) so với chiều cao chữ
LEVELS = [.04, .07, .10, .13, .17, .22]


def read_cells(photo, boxes):
    """Đọc các ô bằng ai-vietocr. Đầu vào: ảnh xám, khung các ô. Đầu ra: chữ từng ô, đã chuẩn hóa."""
    boundary = uuid.uuid4().hex
    body = b''.join(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{text}\r\n'.encode()
                    for name, text in (('turned', 'false'), ('boxes', json.dumps(boxes))))
    body += f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="page.png"\r\nContent-Type: image/png\r\n\r\n'.encode()
    body += cv2.imencode('.png', photo, [cv2.IMWRITE_PNG_COMPRESSION, 1])[1].tobytes() + f'\r\n--{boundary}--\r\n'.encode()
    request = urllib.request.Request(os.environ['VIETOCR_URL'] + '/v1/read', body, {'Content-Type': f'multipart/form-data; boundary={boundary}'})
    return [plain(cell['text']) for cell in json.load(urllib.request.urlopen(request, timeout=200))['cells']]


def plain(text):
    """Chuẩn hóa như app: bỏ dấu, chữ thường, chỉ giữ chữ và số. Đầu vào: chữ gốc. Đầu ra: chữ đã chuẩn hóa."""
    letters = ''.join(char for char in unicodedata.normalize('NFD', text) if not unicodedata.combining(char))
    return ' '.join(re.findall('[a-z0-9]+', letters.replace('đ', 'd').replace('Đ', 'D').lower()))


def blurred(photo, kind, sigma):
    """Đầu vào: ảnh xám, 'lệch nét' hoặc 'rung tay', độ mờ (px). Đầu ra: ảnh mờ."""
    if kind == 'lệch nét': return cv2.GaussianBlur(photo, (0, 0), sigma)
    length = max(2, round(sigma * 3.46))  # vệt đều dài L có độ lệch chuẩn L / căn 12
    return cv2.filter2D(photo, -1, np.ones((1, length), np.float32) / length)


def try_photo(name):
    """Đọc một ảnh ở mọi mức mờ. Đầu vào: tên ảnh. Đầu ra: [(kiểu mờ, mức, phần ô đọc giống lúc chưa làm mờ, phần chữ mờ đo được)]."""
    # Các ô đọc chắc, bốc ngẫu nhiên
    run = json.load(open(f'{PAGES}/{name}.json', encoding='utf-8'))
    photo, boxes = load_photo(name, run)
    sure = [index for index, cell in enumerate(run['cells']) if cell['prob'] >= .85 and len(plain(cell['text'])) >= 2]
    picked = np.random.default_rng(zlib.crc32(name.encode())).permutation(sure)[:CELLS]
    height, width = photo.shape
    boxes = np.c_[np.maximum(0, np.floor(boxes[picked, :2])), np.minimum([width, height], np.ceil(boxes[picked, 2:]))].astype(int)

    letters = letter_edges(photo, boxes)
    letter = np.median(letters[:, 1])
    before = read_cells(photo, boxes.tolist())
    tries = [('không', 0, 1., blur_share(letters))]
    for kind in ('lệch nét', 'rung tay'):
        for level in LEVELS:
            worse = blurred(photo, kind, level * letter)
            same = np.mean([now == was for now, was in zip(read_cells(worse, boxes.tolist()), before)])
            tries.append((kind, level, float(same), blur_share(letter_edges(worse, boxes))))
    return tries


if __name__ == '__main__':
    # Ảnh rõ: đọc được từ 90% ô, chữ đủ to
    readable = json.load(open('/out/readable.json', encoding='utf-8'))['app']
    measures = json.load(open('/out/measures.json', encoding='utf-8'))
    clear = sorted(name for name, run in readable.items() if run['share'] >= .9 and measures[name]['letter'] >= 18 and measures[name]['blur'] is not None)
    chosen = [clear[i] for i in np.linspace(0, len(clear) - 1, min(PHOTOS, len(clear))).astype(int)]
    with ThreadPoolExecutor(2) as pool: tries = [one for photo in pool.map(try_photo, chosen) for one in photo]
    json.dump(tries, open('/out/blur.json', 'w', encoding='utf-8'), ensure_ascii=False)

    print(len(clear), 'ảnh rõ, thử', len(chosen))
    for kind, level in dict.fromkeys((kind, level) for kind, level, *_ in tries):
        group = [one for one in tries if one[:2] == (kind, level)]
        print(kind.ljust(9), level, '| đọc giống lúc đầu %3.0f%%' % (100 * np.mean([one[2] for one in group])), '| chữ mờ, ảnh ở giữa %3.0f%%' % (100 * np.median([one[3] or 0 for one in group])))
    # Không đo được chữ nào thì coi như mờ
    share = np.array([1 if one[3] is None else one[3] for one in tries]); same = np.array([one[2] for one in tries])
    for limit in (.05, .1, .15, .2, .3):
        print('Cảnh báo từ %2.0f%%' % (100 * limit), '| đọc sai trên 10%: bắt', f'{(share[same < .9] >= limit).sum()} / {(same < .9).sum()}', '| còn đọc tốt từ 97%: báo nhầm', f'{(share[same >= .97] >= limit).sum()} / {(same >= .97).sum()}')
