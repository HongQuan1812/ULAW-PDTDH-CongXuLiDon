# Chất lượng ảnh chụp

## Làm gì

1. Chấm pipeline đọc bảng điểm trên 177 ảnh có đáp án ([ground-truth](../ground-truth/)).
2. Tìm cách lọc ảnh lúc tải lên: ít loại oan ảnh tốt hơn, và nói được ảnh bị gì để sinh viên chụp lại. Luật đã chốt ở `.claude/plan.md`, mục "Lọc ảnh lúc tải lên theo cách chụp".

**Một ô là đọc được** khi khung máy chồng khung đáp án từ 50% (phần chung chia phần gộp) và chữ giống nguyên ô theo luật so của app (số so theo số, ngày so theo ngày, còn lại bỏ qua dấu, hoa thường, dấu câu).

**Ảnh tốt** là ảnh đọc được từ 80% số ô, tính mọi ô trong đáp án, không xét nhãn. 177 ảnh của 83 sinh viên: 125 tốt, 52 xấu.

| Tệp | Là gì |
|---|---|
| [run.sh](run.sh) | chạy một tệp trong container |
| [pages.mts](pages.mts) | OCR đọc cả trang: `MODE=app` cả pipeline · `raw` tách ô, đọc trên ảnh gốc · `raw-boxes` ô của lần chạy app, đọc trên ảnh gốc |
| [score.mts](score.mts) | chấm pipeline: khung, chữ, nhãn |
| [read-clean.mts](read-clean.mts) | đọc OCR trên ảnh đã làm sạch sẵn (thử bộ làm sạch mới, vd table-grid) |
| [measure-saved.mts](measure-saved.mts) | tính lại ba số đo từ chữ đã đọc |
| [relabel.mts](relabel.mts) | gắn nhãn lại từ chữ đã đọc, không OCR |
| [readable.mts](readable.mts) | mỗi ảnh đọc được bao nhiêu phần ô |
| [measure.py](measure.py) | đo nghiêng, xéo, chữ nhỏ, nét, sáng tối, lóa, bị cắt trên ảnh gốc |
| [filter.py](filter.py) | so các cách lọc: tốt cho qua, xấu bị loại, oan, lọt |
| [blur.py](blur.py) | làm mờ giả ảnh rõ để đặt ngưỡng cảnh báo mờ |
| [boxes.mts](boxes.mts) | ghép khung máy với khung đáp án, dùng chung |

## So sánh gì

- Lọc bằng ba số OCR 79 / 80 / 85 (app dùng lúc thực nghiệm) với OCR hạ xuống 60 / 65 / 65 cộng các mục đo cách chụp.
- OCR đọc ảnh đã làm sạch với đọc ảnh gốc.

Kiểm chéo: chọn ngưỡng trên ảnh của 4/5 sinh viên, chấm trên 1/5 còn lại, lặp 10 lần lấy trung bình.

## Kết quả

### 1. Điểm pipeline (30/12/2026)

29.411 giá trị có nhãn in trên giấy, tính theo phần trăm:

| | Đúng khung | Đúng khung và chữ | Đúng cả nhãn |
|---|---|---|---|
| Tất cả 177 ảnh | 95,7 | 87,8 | **65,9** |
| Bảng điểm (149) | 95,8 | 87,9 | 66,0 |
| Giấy khác (28) | 88,7 | 78,7 | 57,7 |
| Ảnh app nhận (124) | 96,5 | 91,4 | 72,4 |
| Ảnh app từ chối (53) | 92,4 | 72,9 | 38,8 |

- Yếu nhất là nhãn: đọc sai tên cột một lần là cả cột mất điểm. Có ảnh đúng hết 274 khung và chữ mà vẫn 0 điểm.
- Điểm khung có phần lạc quan: 88% khung đáp án giữ nguyên từ bản nháp do chính pipeline này tạo ra.
- 26% khung máy vẽ không khớp khung đáp án nào.
- Bốn nhãn `#header #nhan #tieu-de #khac` pipeline chưa có nên không chấm nhãn.

### 2. Lọc ảnh

| | Tốt, cho qua | Xấu, bị loại | Oan | Lọt |
|---|---|---|---|---|
| Đang dùng: OCR 79 / 80 / 85 | 105 | 33 | 20 | 19 |
| Chỉ OCR 60 / 65 / 65 | 125 | 12 | 0 | 40 |
| **Chọn: OCR 60 / 65 / 65, nghiêng quá 4°, chữ dưới 12 px** | 124 | 25 | 1 | 27 |
| Như trên, kiểm chéo | 123 | 25 | 2 | 27 |

Thêm từng mục vào bộ đã chọn (kiểm chéo):

| Thêm | Oan | Lọt | |
|---|---|---|---|
| Xéo (không trực diện) | 2 | 27 | không đổi gì |
| Nền tối | 5 | 27 | chỉ thêm oan |
| Sáng không đều | 8 | 26 | hay chê bìa màu, nền bàn tối |
| Chữ nhạt | 13 | 22 | oan thêm nhiều hơn bắt thêm |
| Chữ mờ | 3 | 27 | bộ này hầu như không có ảnh mờ thật |
| Lóa | 2 | 27 | 18 ảnh bị chấm lóa nhất chỉ khoảng 2 ảnh lóa thật |
| Bị cắt | 3 | 26 | hay bắt nhầm trang bên cạnh của sổ mở đôi |

Đã thử thêm ở bản nháp, không giữ code: gộp các mục thành một điểm (không hơn xét từng mục) · tìm bốn góc tờ giấy (chỉ thấy đủ ở 10 / 177 ảnh) · đo nét trên cả ảnh thay vì ở mép chữ (hay chê ảnh ít chữ, chữ to là mờ).

### 3. OCR trên ảnh gốc

| OCR đọc trên | Tìm thấy khung | Đọc được |
|---|---|---|
| Ảnh đã làm sạch (app) | 94,3% | 85,6% |
| Ảnh gốc, ô lấy từ ảnh đã làm sạch | 94,2% | 85,0% |
| Ảnh gốc, tự tách ô | 75,8% | 65,5% |

Không làm sạch thì tách ô hỏng (còn đường kẻ). Tách đúng rồi thì đọc trên ảnh nào cũng gần như nhau, nên giữ cách của app.

### 4. Ngưỡng cảnh báo

- **Mờ: từ 15% số chữ.** Làm mờ giả 28 ảnh rõ (lệch nét, rung tay) rồi đọc lại: mờ tới mức đọc sai trên 10% số ô thì bắt được 161 / 186 lần; còn đọc tốt (từ 97%) thì báo nhầm 6 / 146 lần. Trên ảnh thật: 6 ảnh dính, cả 6 đã bị loại vì mục khác.
- **Tối: nền dưới 155** (thang 255), đặt bằng mắt. 10 ảnh dính, khoảng 8 ảnh nhìn tối thật; 9 ảnh trong số đó được nhận.

### Giới hạn

- Ngưỡng nghiêng 4°, chữ 12 px chọn trên chính 177 ảnh này; số đáng tin là dòng kiểm chéo.
- Chưa thử trên PDF scan.

## Chạy lại

Cần dịch vụ `ai-vietocr` đang bật và container dev api đã tạo (đang tắt cũng được).

```sh
export IMAGES=D:/... LABELS=D:/...   # ảnh gốc, tệp đáp án; bỏ trống thì lấy ở samples/ và ground-truth/out/
sh run.sh pages.mts                  # khoảng 25 phút, chạy tiếp được
sh run.sh score.mts                  # điểm pipeline
sh run.sh readable.mts && sh run.sh measure.py && sh run.sh filter.py
sh run.sh blur.py                    # vài phút

# Thử bộ làm sạch khác: ảnh sạch, lưới để sẵn ở CLEAN. PAR=8 thì khoảng 3 giây một ảnh; chạy lại tới khi hết ảnh
CLEAN=D:/... ONLY=40 PAR=8 sh run.sh read-clean.mts && sh run.sh score.mts
READ=D:/... CLEAN=D:/... sh run.sh measure-saved.mts
READ=D:/.../pages/app CLEAN=D:/... FIX=1 OUT=D:/... sh run.sh relabel.mts
```

Code đã dọn lại từ bản nháp. `score.mts`, `readable.mts`, `measure.py`, `filter.py` đã chạy lại, ra đúng số ở trên. **`pages.mts`, `blur.py` chưa chạy lại sau khi dọn**: số ở mục 4 (Mờ) là của bản nháp; `blur.py` bốc ảnh, bốc ô hơi khác nên chạy lại số có thể lệch chút.
