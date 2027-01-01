"""Đáp án cho bảng bị cắt: ảnh có bảng (hay nửa bảng) không in header thì đáp án gốc để nhãn [], ở đây điền tên cột của phần bảng đứng trước.
Chạy: python3 join-truth.py. Đọc ../ground-truth/out, ghi đủ mọi ảnh vào out/joined-labels (chỉ các ảnh ở COLUMNS là khác).
COLUMNS: ảnh → [(tâm ô tới hoành độ này thì thuộc cột này, nhãn)], đọc tay từ hai phần bảng; ảnh xoay thì theo chiều đọc."""
import json, pathlib

HERE = pathlib.Path(__file__).parent
COLUMNS = {
    # Nối từ ảnh khác
    "CQB2LU260627(1).jpg": [(260, ["STT"]), (900, ["TÊN HỌC PHẦN"]), (1400, ["SỐ TC"]), (1600, ["ĐIỂM 10"]), (1820, ["ĐIỂM 4"]), (2100, ["ĐIỂM CHỮ"])],
    "CQB2LU260645(2).jpg": [(380, ["STT"]), (800, ["Học phần/Courses"]), (1070, ["Số tín chỉ Credit(s)"]), (1250, ["Điểm lần 1 1st time credit score"]), (1420, ["Điểm cao nhất Highest"]), (1540, ["Điểm chữ By letters"])],
    "CQB2LU260702_bang_diem_iuh_mat_sau.jpg": [(280, ["STT"]), (480, ["MÃ HỌC PHẦN"]), (950, ["TÊN HỌC PHẦN"]), (1190, ["STC"]), (1300, ["Thang điểm", "Hệ 10"]), (1400, ["Thang điểm", "Hệ 4"]), (1530, ["Thang điểm", "Chữ"]), (1750, ["Xếp loại"])],
    "CQB2LU260841(1).jpg": [(320, ["STT"]), (850, ["TÊN HỌC PHẦN"]), (1240, ["SỐ TÍN CHỈ"]), (1450, ["ĐIỂM SỐ"]), (1700, ["ĐIỂM CHỮ"])],
    "CQB2NA260053_Bang_diem_2.jpg": [(105, ["STT"]), (160, ["Mã Môn"]), (300, ["Tên Môn"]), (362, ["TC"]), (393, ["% KT"]), (432, ["% Thi"]), (478, ["DKT"]), (550, ["Thi L1"]), (660, ["TK1(10/100)"]), (765, ["TK(10/100)"]), (843, ["TK1(4)"]), (930, ["TK(4)"])],
    "TXB2LU260356(1).jpg": [(220, ["STT"]), (400, ["MÃ HP"]), (1200, ["TÊN HỌC PHẦN"]), (1750, ["SỐ TÍN CHỈ"]), (1990, ["ĐIỂM 10"]), (2400, ["THANG ĐIỂM 4"])],
    "TXB2LU260378(1).jpg": [(50, ["TT"]), (120, ["Mã MH"]), (260, ["Tên môn học"]), (340, ["TC"]), (385, ["Hệ 10"]), (430, ["H4"]), (475, ["Chữ"]), (520, ["TT"]), (580, ["Mã MH"]), (710, ["Tên môn học"]), (808, ["TC"]), (850, ["Hệ 10"]), (890, ["H4"]), (940, ["Chữ"])],
    "TXB2LU260527(1).jpeg": [(400, ["STT"]), (1700, ["Tên học phần"]), (2705, ["Tín chỉ"]), (2950, ["Điểm"])],
    # Khoảng cách tới cột TC, vì trang nghiêng quá nửa bề ngang cột
    "TXB2LU260409.png": [(-690, ["STT"]), (-560, ["Mã MH"]), (-200, ["Tên môn học"]), (36, ["TC"]), (108, ["KT"]), (175, ["Thi"]), (240, ["L2"]), (313, ["ĐTK"]), (384, ["Hệ 4"]), (480, ["Đ.Chữ"])],
    # Nối ngay trong ảnh
    "CQB2LU260736(1).jpg": [(915, ["Mã MH (Course ID)"]), (1300, ["Tên môn học (Course title)"]), (1465, ["TC (Credit)"]), (1600, ["Điểm (Grade)"]), (1745, ["Mã MH (Course ID)"]), (2120, ["Tên môn học (Course title)"]), (2278, ["TC (Credit)"]), (2400, ["Điểm (Grade)"])],
    "CQB2LU260810.jpeg": [(1700, ["MãMH"]), (2200, ["Tên môn học"]), (2400, ["Nhóm"]), (2520, ["ĐVHT"]), (2650, ["Lần1"]), (2800, ["Lần2"])],
    "TXB2LU260393.jpg": [(170, ["Stt"]), (450, ["Môn học"]), (610, ["Điểm", "LT"]), (690, ["Điểm", "TH"]), (770, ["Số ĐVHT", "LT"]), (860, ["Số ĐVHT", "TH"]), (950, ["Stt"]), (1250, ["Môn học"]), (1400, ["Điểm", "LT"]), (1480, ["Điểm", "TH"]), (1565, ["Số ĐVHT", "LT"]), (1660, ["Số ĐVHT", "TH"])],
    "TXB2LU260528.jpg": [(2300, ["Stt"]), (2500, ["Mã học phần"]), (3000, ["Tên học phần"]), (3280, ["Số tín chỉ"]), (3380, ["Thang điểm", "Hệ 10"]), (3480, ["Thang điểm", "Hệ 4"]), (3600, ["Thang điểm", "Chữ"])],
    "TXB2LU260539.jpg": [(2250, ["STT"]), (3000, ["Tên học phần"]), (3380, ["Số TC"]), (3520, ["Điểm hệ 10"]), (3700, ["Điểm chữ"])],
    "CQB2LU260874.jpg": [(250, ["TT"]), (650, ["TÊN MÔN HỌC"]), (800, ["ĐVHT"]), (920, ["ĐTK"])],
}
# Ảnh nghiêng: cột TC ở hoành độ nào theo tung độ (hai điểm đo ở hàng đầu, hàng cuối)
LEAN = {"TXB2LU260409.png": lambda boxes: fit([b for b in boxes if 905 < (b[0] + b[2]) / 2 < 975])}


def fit(boxes):
    """Đường thẳng x theo y qua tâm các ô."""
    points = [((b[1] + b[3]) / 2, (b[0] + b[2]) / 2) for b in boxes]
    my, mx = (sum(p[i] for p in points) / len(points) for i in (0, 1))
    slope = sum((y - my) * (x - mx) for y, x in points) / sum((y - my) ** 2 for y, _ in points)
    return lambda y: mx + slope * (y - my)


target = HERE / "out/joined-labels"
target.mkdir(parents=True, exist_ok=True)
for path in sorted((HERE / "../ground-truth/out").glob("*.json")):
    page = json.loads(path.read_text())
    name = path.name.removeprefix("BDIEM_").removesuffix(".json")
    if name in COLUMNS:
        axis = 1 if page["xoay"] in (90, 270) else 0
        blank = [o for o in page["o"] if not o["nhan"]]
        origin = LEAN[name]([o["box"] for o in blank]) if name in LEAN else lambda _: 0
        for o in blank:
            x = (o["box"][axis] + o["box"][axis + 2]) / 2 - origin((o["box"][1] + o["box"][3]) / 2)
            o["nhan"] = next((labels for limit, labels in COLUMNS[name] if x < limit), [])
        print(name, "điền", sum(bool(o["nhan"]) for o in blank), "/", len(blank))
    (target / path.name).write_text(json.dumps(page, ensure_ascii=False))
