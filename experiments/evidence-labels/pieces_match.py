"""So cách cũ (nối lúc gắn nhãn, ghép giống cả nhãn) với cách mới (mảnh rời, thử từng mảnh rồi thử ghép) trên cùng list nhãn câu hỏi."""
import itertools, json, os, re, unicodedata, collections
os.chdir(os.path.dirname(os.path.abspath(__file__)) + '/out/rounds')
def norm(s):
    s = unicodedata.normalize('NFD', s.lower().replace('đ', 'd')); return ' '.join(re.findall(r'[a-z0-9]+', ''.join(c for c in s if not unicodedata.combining(c))))
NAME = {norm(x) for x in ['Tên môn học', 'Môn học', 'Tên học phần', 'Học phần', 'Tên môn', 'Tên MH']}
SCORE = {norm(x) for x in ['Điểm', 'Điểm số', 'Điểm 10', 'Điểm hệ 10', 'Hệ 10', 'Thang 10', 'Thang điểm 10', 'Đ.10', 'ĐTK', 'Điểm thi', 'Điểm tổng kết', 'Điểm HP', 'Điểm L1', 'Điểm lần 1', 'Lần 1', 'TB', 'Điểm số hệ 10']}
def old(c, wanted): return any(norm(l) in wanted for l in c['labels'])
def new(c, wanted):
    parts = [p for p in map(norm, c['pieces']) if p]
    if any(p in wanted for p in parts): return True
    if len(parts) > 10: return False
    return any(' '.join(pick) in wanted for size in range(2, len(parts) + 1) for pick in itertools.combinations(parts, size))
grades = [g for g in json.load(open('grades.json', encoding='utf-8')) if g['cham'] not in ('không có bảng điểm', 'trùng ảnh')]
total = collections.Counter(); wrong = collections.Counter()
for g in grades:
    cells = json.load(open('pieces/' + g['anh'] + '.json', encoding='utf-8')); out = {}
    for kind, match in (('cũ', old), ('mới', new)):
        names = [c for c in cells if match(c, NAME) and re.search('[^\\W\\d]{2}', c['value']) and norm(c['value']) not in NAME]
        scores = [c for c in cells if match(c, SCORE) and re.search(r'\d', c['value']) and norm(c['value']) not in SCORE]
        out[kind] = (len(names), len(scores), names, scores)
    a, b = out['cũ'], out['mới']; g['cu'], g['moi'] = a[:2], b[:2]
    fresh = [c for c in b[3] if c not in a[3]]; lost = [c for k in (2, 3) for c in a[k] if c not in b[k]]
    if a[:2] != b[:2]: print(g['so'], g['cham'], 'môn', a[0], '→', b[0], '· điểm', a[1], '→', b[1], '· mất', len(lost), '·', collections.Counter(' + '.join(c['pieces']) for c in fresh).most_common(4), collections.Counter(' + '.join(c['pieces']) for c in b[2] if c not in a[2]).most_common(2))
json.dump(grades, open('pieces.json', 'w', encoding='utf-8'), ensure_ascii=False)
for kind in ('cu', 'moi'): print(kind, 'trang có cả môn và điểm:', {k: sum(g['cham'] == k and min(g[kind]) >= 3 for g in grades) for k in ('đúng', 'một phần', 'hỏng')})
print('vẫn không ghép được:', [(g['so'], g['moi']) for g in grades if g['cham'] == 'đúng' and min(g['moi']) < 3])
