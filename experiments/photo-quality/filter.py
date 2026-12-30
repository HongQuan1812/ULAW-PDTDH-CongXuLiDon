"""So các cách lọc ảnh: tốt cho qua, xấu bị loại, oan (tốt bị loại), lọt (xấu cho qua). Chạy sau readable.mts, measure.py: sh run.sh filter.py [mốc tốt, mặc định 0.8]
Ảnh tốt: máy đọc được từ mốc trở lên số ô của đáp án."""
import itertools, json, re, sys
import numpy as np

GOOD_FROM = float(sys.argv[1]) if len(sys.argv) > 1 else 0.8
readable = json.load(open('/out/readable.json', encoding='utf-8'))
measures = json.load(open('/out/measures.json', encoding='utf-8'))
photos = sorted(readable['app'])
# Kiểm chéo chia theo sinh viên: ảnh cùng một người thường chụp giống nhau
students = np.array([(re.search(r'LU(\d+)', name) or re.search(r'(.*)', name)).group(1) for name in photos])
student_names = np.unique(students)
is_good = np.array([readable['app'][name]['share'] for name in photos]) >= GOOD_FROM


def column(key):
    """Một số đo của mọi ảnh, không đo được thì nan. Đầu vào: tên số đo. Đầu ra: mảng theo photos."""
    return np.array([measures[name][key] for name in photos], float)


def ocr_passes(confidence, real_words, coverage, mode='app'):
    """Ảnh đạt ngưỡng OCR. Đầu vào: ba ngưỡng, kiểu chạy. Đầu ra: mảng đúng / sai."""
    runs = [readable[mode][name] for name in photos]
    return np.array([run['hasText'] and run['confidence'] >= confidence and run['realWords'] >= real_words and run['coverage'] >= coverage for run in runs])


def confusion(passes):
    """Đầu vào: ảnh nào cho qua. Đầu ra: [tốt cho qua, xấu bị loại, oan, lọt]."""
    return np.array([(passes & is_good).sum(), (~passes & ~is_good).sum(), (~passes & is_good).sum(), (passes & ~is_good).sum()])


def cross_validate(candidates, repeats=10, folds=5):
    """Chọn bộ ngưỡng trên 4/5 sinh viên (trung bình của tỉ lệ tốt cho qua và xấu bị loại cao nhất), chấm trên 1/5 còn lại.
    Đầu vào: mảng (bộ ngưỡng × ảnh) cho qua hay không. Đầu ra: confusion trung bình các lần lặp."""
    counts = []
    for seed in range(repeats):
        fold = (np.random.default_rng(seed).permutation(len(student_names)) % folds)[np.searchsorted(student_names, students)]
        passes = np.zeros(len(photos), bool)
        for held_out in range(folds):
            learn = fold != held_out
            tried, good = candidates[:, learn], is_good[learn]
            best = ((tried & good).sum(1) / good.sum() + (~tried & ~good).sum(1) / (~good).sum()).argmax()
            passes[~learn] = candidates[best][~learn]
        counts.append(confusion(passes))
    return np.mean(counts, 0)


def show(name, counts):
    """In một dòng kết quả. Đầu vào: tên cách lọc, confusion."""
    print(name.ljust(52), 'tốt qua %5.1f  xấu loại %5.1f  OAN %5.1f  LỌT %5.1f' % tuple(counts))


tilt, letter = column('tilt'), column('letter')
ocr = ocr_passes(60, 65, 65)
print(len(photos), 'ảnh,', len(student_names), 'sinh viên: tốt', is_good.sum(), 'xấu', (~is_good).sum())
show('Hiện tại, OCR 79 / 80 / 85', confusion(ocr_passes(79, 80, 85)))
show('Chỉ OCR 60 / 65 / 65', confusion(ocr))
show('CHỌN: OCR 60 / 65 / 65, nghiêng 4°, chữ 12 px', confusion(ocr & (tilt <= 4) & (letter >= 12)))
show('  dò ngưỡng nghiêng, chữ nhỏ, kiểm chéo',
     cross_validate(np.array([ocr & (tilt <= max_tilt) & (letter >= min_letter) for max_tilt in (2, 3, 4, 5, 99) for min_letter in (0, 9, 12, 15)])))

# Thêm từng mục đã bỏ vào bộ đã chọn: mục nào cũng được phép tắt (mức đầu)
chosen = np.array([ocr & (tilt <= max_tilt) & (letter >= min_letter) for max_tilt in (3, 4, 99) for min_letter in (0, 9, 12)])
extras = {
    'xéo': [column('skew') <= limit for limit in (99, 9, 7, 6, 5)],
    'nền tối': [column('paper') >= limit for limit in (0, 140, 150, 155)],
    'sáng không đều': [column('evenness') >= limit for limit in (0, .55, .6, .65)],
    'chữ nhạt': [column('contrast') >= limit for limit in (0, 65, 70, 80, 90)],
    'chữ mờ': [np.nan_to_num(column('blur')) <= limit for limit in (1, .3, .2, .15, .1, .05)],
    'lóa': [column('glare') <= limit for limit in (1, .03, .02, .01)],
    'bị cắt': [column('cut') <= limit for limit in (1, .15, .1, .05)],
}
for name, levels in extras.items(): show(f'  thêm {name}, kiểm chéo', cross_validate(np.array([base & level for base, level in itertools.product(chosen, levels)])))

# Cảnh báo, không loại
kept = ocr & (tilt <= 4) & (letter >= 12)
for name, warned in (('mờ từ 15% số chữ', np.nan_to_num(column('blur')) >= .15), ('nền dưới 155', column('paper') < 155)):
    print('Cảnh báo', name + ':', warned.sum(), 'ảnh dính, trong đó', (warned & kept).sum(), 'ảnh được nhận')
