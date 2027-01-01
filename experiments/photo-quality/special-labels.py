"""Bản nháp: gán #nhan, #tieu-de, #khac cho ô máy đọc (out/final/alpha), so với đáp án (out/joined-labels). Chưa xét #header.
Cách đã chốt: classify_by_signs. Chạy: python3 special-labels.py [xem]. Nửa A (chia theo mã hồ sơ) để chỉnh luật, nửa B chỉ để chấm; "xem" in các ô sai của nửa A (dữ liệu sinh viên, chỉ xem trên máy)."""
import collections, glob, json, os, pathlib, random, re, sys, unicodedata, zlib

KINDS = ("#nhan", "#tieu-de", "#khac")
# Mở đầu bằng cụm này là tiêu đề: quốc hiệu, tên cơ quan, tên giấy, hàng chia bảng
TITLE = re.compile(r"^(\W|\d\W|[ivx]+\W)*(cong hoa xa hoi|doc lap ?-? ?tu do|(the )?socialist rep|independence|bo (giao duc|tu phap|y te|cong thuong|tai chinh)|ministry|truong (dai hoc|cao dang|dh|cd)|dai hoc|hoc vien|(\w+ ){0,4}university|phan hieu|"
                   r"bang (diem|ket qua|ghi diem|tot nghiep|cu nhan)|ket qua hoc tap|phu luc|(\w+ )?transcript|academic (record|transcript)|hoc k[iy]\b|hk ?\d|nam (hoc|thu)\b|semester|kien thuc|khoi kien thuc|cac hoc phan|cac mon)")
# Chữ của phần kí tên, chân trang, chú thích
OTHER = re.compile(r"^(\W)*((kt|tl|tuq|q|p)\b\.? ?(hieu|giam|truong|vien|chu|pho)|(pho )?(hieu truong|giam doc|truong phong|vien truong|truong khoa)|(vice )?(rector|president|director|dean|head of)|(pgs|gs|ths|ts|dr|assoc)\b|trang \d|page \d|ghi chu|luu y|note\b|nguoi (lap|ky)|can bo|phong dao tao|\(?(ky|signed|da ky))|\bngay\b.*\bthang\b.*\bnam\b")
# Tên ô thường gặp, khi không có dấu ":"
FIELD = re.compile(r"^(\W)*(ho (va|&)? ?ten|ho ten|ten sinh vien|full name|mssv|ma (so )?(sv|sinh vien)|student (id|code|name)|ngay( thang( nam)?)? sinh|date of birth|noi sinh|place of birth|gioi tinh|sex|gender|nganh|chuyen nganh|major|lop|class|khoa( hoc)?|he dao tao|trinh do|hinh thuc|xep loai|tong (so|cong|tin)|diem trung binh|so (hieu|vao so)|dtb)\b")


def plain(text):
    text = unicodedata.normalize("NFD", (text or "").lower().replace("đ", "d"))
    return re.sub(r"\s+", " ", "".join(c for c in text if not unicodedata.combining(c))).strip()


def classify(cells, letter):
    """Nhãn # của từng ô, None: là giá trị. Ô trong bảng chỉ xét hàng chia bảng và ô kết thúc bằng ":"."""
    texts = [plain(cell["text"]) for cell in cells]

    def near(index, side):
        """Ô gần nhất cùng dòng, bên trái (-1) hay phải (1)."""
        x0, y0, x1, y1 = cells[index]["box"]
        best = None
        for j, other in enumerate(cells):
            a0, b0, a1, b1 = other["box"]
            gap = x0 - a1 if side < 0 else a0 - x1
            if j != index and texts[j] and gap > -letter / 2 and min(y1, b1) - max(y0, b0) > 0.5 * min(y1 - y0, b1 - b0) and (best is None or gap < best[0]):
                best = (gap, j)
        return best and best[1]

    def is_label(index):
        text = texts[index]
        if text.endswith(":"):
            return not TITLE.search(text) and len(text) < 90
        return not cells[index]["inTable"] and ":" not in text and len(text) < 45 and bool(FIELD.search(text)) and near(index, 1) is not None and not re.search(r"\d", text)

    labels = [is_label(i) for i in range(len(cells))]
    result = []
    for i, (cell, text) in enumerate(zip(cells, texts)):
        letters = [c for c in cell["text"] if c.isalpha()]
        kind = None
        left = near(i, -1)
        if labels[i]:
            kind = "#nhan"
        elif re.search(r":.*\w", text) or (left is not None and labels[left]) or not text:
            kind = None
        elif TITLE.search(text) and (not cell["inTable"] or re.match(r"^\W*(hoc k|hk|nam |semester|kien thuc|khoi|cac )", text) and not cell["labels"]):
            kind = "#tieu-de"
        elif cell["inTable"]:
            kind = None
        elif OTHER.search(text):
            kind = "#khac"
        elif len(letters) > 7 and sum(c.isupper() for c in letters) > 0.8 * len(letters) and " " in text:
            kind = "#tieu-de"
        elif FREE and len(letters) >= 4 and not re.match(r"^[\d.,/ -]+$", text):
            kind = "#khac"
        result.append(kind)
    return result


def classify_by_layout(cells, letter):
    """Như classify nhưng không dùng từ vựng nào, chỉ bố cục và dáng chữ, nên giấy loại khác cũng dùng được."""
    shown = [i for i, cell in enumerate(cells) if (cell["text"] or "").strip()]
    box = lambda i: cells[i]["box"]
    text = lambda i: cells[i]["text"].strip()
    center = lambda i: (box(i)[0] + box(i)[2]) / 2
    height = lambda i: box(i)[3] - box(i)[1]
    letters = lambda i: [c for c in text(i) if c.isalpha()]
    mates = {i: [j for j in shown if j != i and min(box(i)[3], box(j)[3]) - max(box(i)[1], box(j)[1]) > 0.5 * min(height(i), height(j))] for i in shown}
    is_label = lambda i: text(i).endswith(":") and len(text(i)) < 90
    # Dòng có từ 4 ô trở lên và có ô là số: hàng dữ liệu, kể cả khi bảng không có kẻ
    data = {i for i in shown if len(mates[i]) >= 3 and sum(any(c.isdigit() for c in text(j)) and len(text(j)) < 6 for j in [i, *mates[i]]) >= 2}
    body = [i for i in shown if cells[i]["inTable"] or i in data]
    fields = [i for i in shown if is_label(i) or re.search(r"\w.*:.*\w", text(i))]
    first = min((box(i)[1] for i in [*body, *fields]), default=0)
    last = max((box(i)[3] for i in body), default=None)

    def is_centered(i):
        """Cùng tâm với dòng ngay trên hoặc ngay dưới mà mép trái lệch nhau: khối chữ căn giữa."""
        return any(j != i and abs(center(i) - center(j)) < letter and abs(box(i)[0] - box(j)[0]) > letter
                   and -letter / 2 < max(box(i)[1], box(j)[1]) - min(box(i)[3], box(j)[3]) < 2 * letter for j in shown)

    result = [None] * len(cells)
    for i in shown:
        upper = len(letters(i)) >= 5 and sum(c.isupper() for c in letters(i)) > 0.8 * len(letters(i))
        words = len(text(i).split())
        left = max((j for j in mates[i] if box(j)[2] <= box(i)[0] + letter / 2), key=lambda j: box(j)[2], default=None)
        if is_label(i):
            result[i] = "#nhan"
        elif re.search(r"\w.*:.*\w", text(i)) or len(letters(i)) < 4 or i in data or (left is not None and is_label(left)):
            continue
        elif cells[i]["inTable"]:
            # Hàng gộp chia bảng: một mình một dòng, không có tên cột nào
            if not cells[i]["labels"] and not mates[i]:
                result[i] = "#tieu-de"
        elif last is not None and box(i)[1] > last:
            if is_centered(i) or words >= 12:
                result[i] = "#khac"
        elif box(i)[1] < first:
            if is_centered(i) or upper:
                result[i] = "#tieu-de"
        elif words >= 12:
            result[i] = "#khac"
        elif not mates[i] and (upper or height(i) > 1.6 * letter or body and box(i)[1] > min(box(j)[1] for j in body)):
            result[i] = "#tieu-de"
    return result


def classify_by_pairs(cells, letter, big=1.3, centered=False):
    """Ô có ô khác nhận làm nhãn là #nhan; chữ to là #tieu-de; ngoài bảng không thuộc loại nào là #khac. Không dùng từ vựng.
    centered: khối chữ căn giữa không ghép nhãn – giá trị; nằm trên nội dung là #tieu-de."""
    shown = [i for i, cell in enumerate(cells) if (cell["text"] or "").strip()]
    box = lambda i: cells[i]["box"]
    text = lambda i: cells[i]["text"].strip()
    height = lambda i: box(i)[3] - box(i)[1]
    letters = {i: sum(c.isalpha() for c in text(i)) for i in shown}
    sure = [height(i) for i in shown if cells[i]["prob"] > 0.5] or [height(i) for i in shown]
    usual = sorted(sure)[len(sure) // 2] if sure else letter
    mates = {i: [j for j in shown if j != i and min(box(i)[3], box(j)[3]) - max(box(i)[1], box(j)[1]) > 0.5 * min(height(i), height(j))] for i in shown}
    # Dòng có từ 4 ô trở lên và có ít nhất 2 ô số ngắn: hàng dữ liệu của bảng không kẻ
    data = {i for i in shown if len(mates[i]) >= 3 and sum(any(c.isdigit() for c in text(j)) and len(text(j)) < 6 for j in [i, *mates[i]]) >= 2}
    has_both = {i for i in shown if re.search(r"\w.*:.*\w", text(i))}
    first = min((box(i)[1] for i in shown if cells[i]["inTable"] or i in data or i in has_both or text(i).endswith(":")), default=0)
    middle = lambda i: (box(i)[0] + box(i)[2]) / 2
    stacked = {i for i in shown if centered and any(
        j != i and abs(middle(i) - middle(j)) < letter and abs(box(i)[0] - box(j)[0]) > letter
        and -letter / 2 < max(box(i)[1], box(j)[1]) - min(box(i)[3], box(j)[3]) < 2 * letter for j in shown)}

    result, values = [None] * len(cells), set()
    free = lambda i: not cells[i]["inTable"] and i not in data and i not in has_both
    for i in sorted((i for i in shown if free(i) or text(i).endswith(":")), key=lambda i: box(i)[0]):
        if i in values:
            continue
        right = min((j for j in mates[i] if box(j)[0] >= box(i)[2] - letter / 2), key=lambda j: box(j)[0], default=None)
        ends = text(i).endswith(":")
        if ends or right is not None and free(right) and letters[i] >= 2 and height(i) < big * usual and i not in stacked:
            result[i] = "#nhan"
            if right is not None and not text(right).endswith(":"):
                values.add(right)
    for i in shown:
        if result[i] or i in values or i in data or i in has_both:
            continue
        if cells[i]["inTable"]:
            if not cells[i]["labels"] and not mates[i] and letters[i] >= 4:
                result[i] = "#tieu-de"
        elif letters[i] >= 4 and (height(i) >= big * usual or i in stacked and box(i)[1] < first):
            result[i] = "#tieu-de"
        else:
            result[i] = "#khac"
    return result


def classify_general(cells, letter, big=1.3):
    """Bản gộp: #nhan theo ghép cặp; #tieu-de theo cỡ chữ, in hoa, căn giữa, hàng gộp của bảng; ngoài bảng còn lại là #khac. Không dùng từ vựng."""
    result = classify_by_pairs(cells, letter, big, centered=True)
    layout = classify_by_layout(cells, letter)
    shown = [i for i, cell in enumerate(cells) if (cell["text"] or "").strip()]
    box = lambda i: cells[i]["box"]
    rows = {i: sum(1 for j in shown if min(box(i)[3], box(j)[3]) - max(box(i)[1], box(j)[1]) > 0.5 * min(box(i)[3] - box(i)[1], box(j)[3] - box(j)[1])) for i in shown}
    # Vùng bảng không kẻ: từ hàng dữ liệu đầu tới hàng cuối (từ 4 ô một hàng)
    wide = [i for i in shown if rows[i] >= 4 and not cells[i]["inTable"]]
    top, bottom = (min(box(i)[1] for i in wide), max(box(i)[3] for i in wide)) if len(wide) >= 12 else (0, 0)
    for i in shown:
        in_body = top <= box(i)[1] and box(i)[3] <= bottom
        if layout[i] == "#tieu-de" and not (result[i] == "#nhan" and cells[i]["text"].strip().endswith(":")):
            result[i] = "#tieu-de"
        elif in_body and not cells[i]["text"].strip().endswith(":"):
            # Tên môn, điểm của bảng không kẻ: không đủ chắc thì để nguyên
            result[i] = None
    return result


def classify_by_signs(cells, letter, size=False, caps=True, below=True, foot=0.3):
    """Như classify_by_pairs, nhưng xét #tieu-de trước rồi mới ghép cặp nhãn – giá trị.
    Ở giữa: căn giữa với dòng kề, hoặc giữa trang và một mình một dòng. size: chữ to mà ở giữa hoặc một mình một dòng cũng là tiêu đề; caps: IN HOA cũng là tiêu đề.
    below=False: nằm dưới bảng cuối cùng (phần kí tên) thì không phải tiêu đề. foot: nằm trong chừng này phần cuối của trang (tính theo phần có chữ) thì không phải tiêu đề."""
    shown = [i for i, cell in enumerate(cells) if (cell["text"] or "").strip()]
    if not shown:
        return [None] * len(cells)
    box = lambda i: cells[i]["box"]
    text = lambda i: cells[i]["text"].strip()
    height = lambda i: box(i)[3] - box(i)[1]
    center = lambda i: (box(i)[0] + box(i)[2]) / 2
    letters = {i: [c for c in text(i) if c.isalpha()] for i in shown}
    sure = [i for i in shown if cells[i]["prob"] > 0.5] or shown
    usual = sorted(height(i) for i in sure)[len(sure) // 2]
    wordy = [i for i in sure if len(letters[i]) >= 4] or sure
    # Mép trái, mép phải của phần có chữ, bỏ 5% ngoài cùng cho khỏi dính chữ rác
    left_edge, right_edge = sorted(box(i)[0] for i in wordy)[len(wordy) // 20], sorted(box(i)[2] for i in wordy)[-1 - len(wordy) // 20]
    width = right_edge - left_edge
    top_edge, bottom_edge = sorted(box(i)[1] for i in wordy)[len(wordy) // 50], sorted(box(i)[3] for i in wordy)[-1 - len(wordy) // 50]
    mates = {i: [j for j in shown if j != i and min(box(i)[3], box(j)[3]) - max(box(i)[1], box(j)[1]) > 0.5 * min(height(i), height(j))] for i in shown}
    data = {i for i in shown if len(mates[i]) >= 3 and sum(any(c.isdigit() for c in text(j)) and len(text(j)) < 6 for j in [i, *mates[i]]) >= 2}
    has_both = {i for i in shown if re.search(r"\w.*:.*\w", text(i))}
    ends = lambda i: text(i).endswith(":")
    first = min((box(i)[1] for i in shown if cells[i]["inTable"] or i in data or i in has_both or ends(i)), default=0)
    last = max((box(i)[3] for i in shown if cells[i]["inTable"] and cells[i]["labels"] or i in data), default=None)
    stacked = {i for i in shown if any(
        j != i and abs(center(i) - center(j)) < letter and abs(box(i)[0] - box(j)[0]) > letter
        and -letter / 2 < max(box(i)[1], box(j)[1]) - min(box(i)[3], box(j)[3]) < 2 * letter for j in shown)}

    def is_title(i):
        if len(letters[i]) < 4 or ends(i) or i in data or i in has_both:
            return False
        if cells[i]["inTable"]:
            return not cells[i]["labels"] and not mates[i]
        if not below and last is not None and box(i)[1] > last:
            return False
        if foot and box(i)[1] > bottom_edge - foot * (bottom_edge - top_edge):
            return False
        middle = not mates[i] and abs(center(i) - (left_edge + right_edge) / 2) < 0.05 * width and box(i)[0] > left_edge + 0.1 * width
        upper = sum(c.isupper() for c in letters[i]) > 0.8 * len(letters[i])
        return middle or i in stacked and box(i)[1] < first or size and height(i) >= 1.3 * usual and (i in stacked or not mates[i]) or caps and upper

    titles = {i for i in shown if is_title(i)}
    result, values = [None] * len(cells), set()
    free = lambda i: not cells[i]["inTable"] and i not in data and i not in has_both
    for i in sorted((i for i in shown if free(i) or ends(i)), key=lambda i: box(i)[0]):
        if i in values:
            continue
        right = min((j for j in mates[i] if box(j)[0] >= box(i)[2] - letter / 2), key=lambda j: box(j)[0], default=None)
        if ends(i) or right is not None and free(right) and right not in titles - values and len(letters[i]) >= 2 and i not in titles and i not in stacked and height(i) < 1.3 * usual:
            result[i] = "#nhan"
            if right is not None and not ends(right):
                values.add(right)
        elif right is not None and right in titles and i not in titles and free(right) and len(letters[i]) >= 2 and i not in stacked and height(i) < 1.3 * usual and box(right)[0] - box(i)[2] < 6 * letter:
            # "Họ và tên   NGUYỄN VĂN A": chữ hoa ngay cạnh một ô chữ thường là giá trị của nó
            result[i] = "#nhan"
            values.add(right)
    for i in shown:
        if result[i] or i in values or i in data or i in has_both:
            continue
        if i in titles:
            result[i] = "#tieu-de"
        elif not cells[i]["inTable"]:
            result[i] = "#khac"
    return result


def match(truth, run):
    """Ghép box đáp án với ô máy như boxes.mts."""
    (w, h), turned = run["clean"], run["turned"]
    sx, sy = truth["size"][0] / w, truth["size"][1] / h
    area = lambda b: (b[2] - b[0]) * (b[3] - b[1])
    machine = [(lambda l, t, r, b: [(w - b) * sx, l * sy, (w - t) * sx, r * sy] if turned else [l * sx, t * sy, r * sx, b * sy])(*c["box"]) for c in run["cells"]]
    pairs = []
    for i, o in enumerate(truth["o"]):
        a = o["box"]
        for j, b in enumerate(machine):
            x, y = min(a[2], b[2]) - max(a[0], b[0]), min(a[3], b[3]) - max(a[1], b[1])
            if x > 0 and y > 0 and x * y / (area(a) + area(b) - x * y) >= 0.5:
                pairs.append((x * y / (area(a) + area(b) - x * y), i, j))
    matched, used = {}, set()
    for _, i, j in sorted(pairs, reverse=True):
        if i not in matched and j not in used:
            matched[i] = j
            used.add(j)
    return matched


def upright(run):
    """Ô theo chiều đọc: bản 12 alpha lưu khung theo chiều chưa xoay 180°."""
    if not run.get("upside"):
        return run["cells"]
    w, h = run["clean"][::-1] if run["turned"] else run["clean"]
    return [{**c, "box": [w - c["box"][2], h - c["box"][3], w - c["box"][0], h - c["box"][1]]} for c in run["cells"]]


FREE = False
# Lần chạy để chấm: RUN=out/text-columns/TEXT thì có thêm bảng không kẻ
RUN = os.environ.get("RUN", "out/final/alpha")
WAYS = {"từ vựng": classify, "bố cục": classify_by_layout, "ghép cặp + cỡ chữ": classify_by_pairs,
        "ghép cặp + cỡ chữ + căn giữa": lambda cells, letter: classify_by_pairs(cells, letter, centered=True), "gộp": classify_general}
# Các tổ hợp dấu hiệu của #tieu-de đã so; "chốt" là cách được chọn (README mục 12)
SIGNS = {"ở giữa": dict(caps=False, foot=None), "ở giữa + cỡ chữ": dict(size=True, caps=False, foot=None), "ở giữa + IN HOA": dict(foot=None),
         "ở giữa + IN HOA, bỏ phần dưới bảng cuối": dict(below=False, foot=None), "ở giữa + IN HOA + cỡ chữ, bỏ 30% cuối trang": dict(size=True),
         "ở giữa + IN HOA, bỏ 25% cuối trang": dict(foot=0.25), "ở giữa + IN HOA, bỏ 40% cuối trang": dict(foot=0.4), "chốt: ở giữa + IN HOA, bỏ 30% cuối trang": {}}
WAYS |= {name: (lambda cells, letter, signs=signs: classify_by_signs(cells, letter, **signs)) for name, signs in SIGNS.items()}
# ONLY="IN HOA": chỉ chạy các cách có chữ này trong tên, cho nhanh
WAYS = {name: way for name, way in WAYS.items() if os.environ.get("ONLY", "") in name}


def score(path):
    """Một ảnh: nửa, và với từng cách: số đếm (nhãn đúng, nhãn máy gán), giá trị đang đúng mà bị mất nhãn, các ô sai."""
    truth, run = json.loads(pathlib.Path(path).read_text()), json.loads(pathlib.Path(RUN, "pages/app", pathlib.Path(path).name).read_text())
    folder = re.match(r"BDIEM_[A-Z0-9]+?2(LU|NA)\d{6}", truth["file"])
    half = "AB"[zlib.crc32((folder.group() if folder else truth["file"]).encode()) % 2]
    matched, cells, found = match(truth, run), upright(run), {}
    for way, classify_way in WAYS.items():
        got, table, wrong = classify_way(cells, run["letter"]), collections.Counter(), []
        for i, j in matched.items():
            o = truth["o"][i]
            want = o["nhan"][0] if o["nhan"] and o["nhan"][0].startswith("#") else "giá trị"
            if want == "#header":
                continue
            kind = got[j] or "giá trị"
            table[want, kind] += 1
            if want == "giá trị" and kind != want:
                labels, paper = plain(" ".join(cells[j]["labels"])), plain(" ".join(o["nhan"]))
                table["mất"] += bool(labels and paper and (paper in labels or labels in paper))
            if want != kind:
                wrong.append((want, kind, cells[j]["text"][:60]))
        found[way] = table, wrong
    return half, found


if __name__ == "__main__":
    from multiprocessing import Pool
    with Pool(8) as pool:
        scored = pool.map(score, sorted(glob.glob("out/joined-labels/*.json")), chunksize=4)
    # Ô đang đúng nhãn và tổng số ô của đáp án (photo-quality mục 10)
    whole = json.loads(pathlib.Path(RUN, "score.json").read_text())["tallies"]["Tất cả"]
    RIGHT, ALL = whole["labelRight"], whole["boxes"]
    for way in WAYS:
        both = collections.Counter()
        for half in "AB":
            t = sum((found[way][0] for side, found in scored if side == half), collections.Counter())
            both += t
            print(f"\nTheo {way} | nửa {half}")
            for kind in KINDS:
                right, real, said = t[kind, kind], sum(v for k, v in t.items() if k[0] == kind), sum(v for k, v in t.items() if isinstance(k, tuple) and k[1] == kind)
                print(f"  {kind:9} có {real:5} | recall {100 * right / real:4.0f}% | precision {100 * right / max(1, said):4.0f}% | đang là giá trị mà gán nhầm {t['giá trị', kind]}")
            print("  giá trị đang đúng nhãn bị mất:", t["mất"])
        print(f"  đúng nhãn, tính cả ô #: {100 * (RIGHT + sum(both[k, k] for k in KINDS) - both['mất']) / ALL:.1f} (chưa gán #: {100 * RIGHT / ALL:.1f})")
        if "xem" in sys.argv and way == list(WAYS)[-1]:
            wrong = collections.defaultdict(list)
            for half, found in scored:
                for want, kind, text in found[way][1] if half == "A" else []:
                    wrong[want, kind].append(text)
            for pair, texts in sorted(wrong.items(), key=lambda x: -len(x[1])):
                print(pair, len(texts), random.Random(1).sample(texts, min(14, len(texts))))
