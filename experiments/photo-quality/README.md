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
| [header-by-layout.mts](header-by-layout.mts) | tìm header theo bố cục hàng, `relabel.mts` dùng khi `FIX=LAYOUT` |
| [label-loss.mts](label-loss.mts) | ô sai nhãn thì sai vì đâu, chạy sau `relabel.mts` |
| [join-tables.mts](join-tables.mts), [join-pages.mts](join-pages.mts) | nối bảng bị cắt; chạy trên các ảnh cùng hồ sơ |
| [join-truth.py](join-truth.py) | điền thêm đáp án cho phần bảng không in header |
| [page-check.mts](page-check.mts) | trang hỏng thì số đo của app có từ chối, cảnh báo không |
| [turn-probe.sh](turn-probe.sh), [turn-probe.py](turn-probe.py), [turn-score.py](turn-score.py) | đọc thử hai chiều, đọc có / không lật từng ô |
| [turn-pages.mts](turn-pages.mts) | xoay cả trang ngược đầu rồi đọc lại |
| [readable.mts](readable.mts) | mỗi ảnh đọc được bao nhiêu phần ô |
| [measure.py](measure.py) | đo nghiêng, xéo, chữ nhỏ, nét, sáng tối, lóa, bị cắt trên ảnh gốc |
| [filter.py](filter.py) | so các cách lọc: tốt cho qua, xấu bị loại, oan, lọt |
| [blur.py](blur.py) | làm mờ giả ảnh rõ để đặt ngưỡng cảnh báo mờ |
| [app-check.sh](app-check.sh) | chạy code thật của app trên bộ ảnh: [app-clean.mts](app-clean.mts) ảnh sạch, [app-labels.mts](app-labels.mts) + [app-compare.py](app-compare.py) nhãn, [app-read.mts](app-read.mts) đọc, [app-score.mts](app-score.mts) đổi ra dạng chấm |
| [tilt-text.sh](tilt-text.sh), [tilt-text.mts](tilt-text.mts), [merged-lines.py](merged-lines.py) | văn bản nghiêng và số đo dính dòng |
| [split-reference.py](split-reference.py), [split-check.mts](split-check.mts) | tách ô của app so với bản Python gốc |
| [label-rules.sh](label-rules.sh), [label-rules.mts](label-rules.mts) | so nhiều bản code gắn nhãn trên cùng một lần đọc |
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

### 5. Ba cách tìm header

465 ảnh có đáp án, đường kẻ bản 12 (chưa vào app). Cùng một lần đọc OCR, chỉ khác cách tìm header.

| Cách | Đúng nhãn | Đúng cả khung, chữ, nhãn | Cột không tên bị gắn bừa tên |
|---|---|---|---|
| 1. App: hàng trên cùng là header | 73,0 | 68,9 | 1.276 ô |
| 2. Bản nháp: theo chữ (`FIX=2`) | 73,2 | 69,1 | 262 ô |
| 3. **Theo bố cục hàng** (`FIX=LAYOUT`) | **73,8** | **69,7** | 253 ô |

Mức cao nhất nếu ô header nào cũng chọn đúng (`FIX=TRUTH`, lấy theo đáp án): 70,3.

- Cách 3: các hàng có vạch dọc trùng nhau là dữ liệu, phần phía trên là header. Header một tầng giống hệt hàng dữ liệu nên nhìn thêm kiểu chữ từng cột. Không có hai hàng cùng bố cục thì dùng cách 2.
- Trang cong làm đứt hàng là lỗi lớn nhất của bản đầu (67,7). Nối hàng theo từng cặp ô cạnh nhau, có tính độ nghiêng phần đầu bảng thì hết phần lớn.
- Chọn lại ngẫu nhiên các ảnh thì khoảng 95% mức tăng "đúng nhãn" của cách 3 là từ +0,2 tới +1,6 so với app, từ 0 tới +1,5 so với bản nháp. Có 25 ảnh hơn, 22 ảnh kém app; ảnh kém thường chỉ mất vài ô.
- Đã thử và bỏ: lấy mốc cao hơn giữa cách 2 và cách 3 (69,1).
- Chỉnh khi xem ảnh của một nửa số ảnh (chia theo mã hồ sơ); nửa còn lại cũng tăng so với app, nhưng việc chọn bản nào vẫn nhìn điểm cả bộ.
- Còn hỏng: trang chụp ngược đầu (`TXB2LU260444`, `CQB2LU260876`), bảng sót nhiều kẻ (`CQB2NA260054`).
- Chữ header đọc sai mất nhiều hơn chỗ header: cho chữ header đúng hết nữa thì lên 75,9 (`FIX=TRUTH_TEXT`).
- App ở đây 68,9, lần đo ở `table-grid` là 69,3: đọc lại từ đầu trên máy khác, chưa tìm vì sao lệch.

### 6. Nối bảng bị cắt

Phần bảng không in header (sang ảnh khác, hay nửa phải cùng ảnh) mượn tên cột của phần có header: cùng số cột, tỉ lệ bề ngang các cột gần bằng nhau, chữ từng cột cùng kiểu; STT chạy tiếp thì càng chắc. Không đủ giống thì để trống. Số trong tên tệp không phải thứ tự trang.

Đáp án gốc để trống nhãn cho phần không có header, nên [join-truth.py](join-truth.py) điền thêm tên cột cho 1.988 ô ở 15 ảnh. Điểm vì vậy không so thẳng được với mục 5.

| Cách 3, đáp án đã điền thêm | Đúng nhãn | Đúng cả khung, chữ, nhãn |
|---|---|---|
| Không nối | 72,2 | 68,2 |
| **Có nối** | **73,4** | **69,3** |

- Nối đúng 7 / 15 ảnh, thêm 2 ảnh ngoài danh sách. Không ảnh nào mất ô đang đúng.
- Một chỗ nối vô ích: `CQB2LU260540`, tên cột ở trang nguồn đã đọc thành chữ rác.
- Còn lại để trống, phần lớn vì trang nguồn mất kẻ nên không có tên cột để mượn. **Không chỉnh luật theo các trang này.**

### 7. Trang hỏng, số đo của app có báo không

[page-check.mts](page-check.mts) chạy đúng số đo, ngưỡng của app (nghiêng, chữ nhỏ, độ tự tin, từ đúng cấu tạo, độ phủ chữ, mờ, tối) trên 465 ảnh: từ chối 59, chỉ cảnh báo 15.

- Có báo: `TXB2LU260378` (chữ nhỏ), `CQB2LU260876` (ngược đầu, chữ không rõ).
- **Không báo:** `TXB2LU260409(1)`, `TXB2LU260527`, `CQB2NA260053_Bang_diem_1`, `CQB2LU260736(1)`, `TXB2LU260444` (ngược đầu). Chữ các ảnh này đọc tốt (độ tự tin 75 tới 84), cái hỏng là đường kẻ hoặc chiều giấy, mà chưa số nào đo hai thứ đó.

### 8. Bản 12 alpha: trang ngược đầu thì xoay cả trang, thay cho lật từng ô

Bản 12 alpha = bản 12 ([table-grid](../table-grid/README.md)) đổi cách xoay. Mục 5, 6 đo trên bản 12; gộp tất cả trên bản 12 alpha ở mục 9.

App xoay trái 90° khi trang nằm ngang, rồi ô nào đọc tự tin dưới 0,5 thì lật riêng ô đó 180° đọc lại. Trang phải xoay phải thì thành ngược đầu: chữ cứu được phần nào, chỗ của ô thì vẫn ngược nên header nằm dưới đáy. 9 / 465 ảnh bị vậy, số đo của app chỉ từ chối 4.

Thử: đọc thử vài ô dài theo cả hai chiều, chiều ngược tự tin hơn hẳn thì xoay cả trang 180°; bỏ lật từng ô.

| 9 ảnh ngược đầu | Khung + chữ đúng | Đúng cả nhãn |
|---|---|---|
| Lật từng ô (app) | 32,6 | 1,2 |
| **Xoay cả trang** | **94,4** | **83,5** |

Thay 9 ảnh này vào cả 465 ảnh (cách 3 ở mục 5, đáp án gốc): 69,7 → **72,1**.

- **Chọn chiều:** 8 ô, chiều ngược tự tin hơn từ 0,15 thì xoay: đúng cả 9 ảnh, không xoay nhầm ảnh nào. Ảnh ngược cách biệt ít nhất 0,28, ảnh thường nhiều nhất 0,06.
- **Bỏ lật từng ô**, 40 ảnh thường: khung + chữ 92,6 → 93,2, đúng cả nhãn 75,3 → 75,9 (lật hay làm hỏng ô đang đúng: `A` ra `v`, `B` ra `8`). Thời gian và ba số đo trên 546 ảnh: mục 10.
- Chưa đo: 2 ảnh nằm ngang mà app không nhận ra (`TXB2LU260545`, `TXB2LU260451(1)`), cả hai đang bị từ chối.

### 9. Gộp tất cả: bản 12 alpha + tìm header theo bố cục + nối bảng

Đọc lại cả 465 ảnh bằng bản 12 alpha (`MODE=alpha`), chấm bằng đáp án đã điền thêm ở mục 6. Mốc cũ cũng chấm bằng đáp án này nên thấp hơn 68,9 ở mục 5.

| | Khung + chữ đúng | Đúng nhãn | Đúng cả khung, chữ, nhãn |
|---|---|---|---|
| Bản 12 + header của app | 87,2 | 71,5 | 67,4 |
| **Bản 12 alpha + header theo bố cục + nối bảng** | **89,5** | **76,2** | **72,3** |

- 55 ảnh hơn, 22 ảnh kém, 388 ảnh bằng (đếm ô đúng nhãn). Khoảng một nửa số ô đúng thêm đến từ 9 ảnh ngược đầu.
- Ô ngoài bảng hoặc ở cột không tên bị gắn bừa tên: 879 → 124.
- Kém nhiều nhất: `CQB2NA260054` (bảng sót nhiều kẻ), mất 40 / 666 ô. Các ảnh kém khác mất tối đa 16 ô.
- Chọn lại ngẫu nhiên các ảnh: 95% mức tăng "đúng nhãn" từ +2,6 tới +7,3. Luật được chỉnh trên chính các ảnh này nên ảnh mới có thể tăng ít hơn.

### 10. Số liệu chính thức của bản mới nhất (01/01/2027)

Ba số đo trên cả 546 ảnh; khung, chữ, nhãn trên 465 ảnh có đáp án (đã điền thêm ở mục 6). Cả hai bản đo trên cùng một máy.

| | Bản 12 + header của app | **Bản 12 alpha + header theo bố cục + nối bảng** |
|---|---|---|
| Độ tự tin | 80,7 | **80,9** |
| Từ đúng cấu tạo | 91,4 | **92,2** |
| Độ phủ chữ | **95,3** | 94,4 |
| Ảnh đạt ngưỡng 60 / 65 / 65 | 516 | 517 |
| Khung + chữ đúng | 87,2 | **89,5** |
| Đúng cả khung, chữ, nhãn | 67,4 | **72,3** |
| Thời gian tách + đọc một ảnh | **10,9 giây** | 11,6 giây |

- **Thời gian:** 60 ảnh ngẫu nhiên, 6 tiến trình cùng lúc, mỗi tiến trình một luồng, như các bản trước; nhưng khác máy nên không so với số giây ở `vietocr`. Chưa tính làm sạch ảnh. Đọc thử hai chiều tốn 1,4 giây, lật từng ô chỉ tốn 0,7 giây, nên bản 12 alpha chậm hơn 0,7 giây. Tìm header + nối bảng: cả 465 ảnh hết 31 giây.
- **Độ phủ giảm** vì lật từng ô hay đọc ô rác ra chữ bừa mà vẫn tự tin trên 0,3, nên vùng đó bị tính là đã đọc. Ở 2.158 ô tụt xuống dưới 0,3, chữ trùng với một giá trị trong đáp án của trang: bản 12 có 325 ô, bản 12 alpha 454 ô.
- **Ngưỡng 60 / 65 / 65:** thêm 7 ảnh đạt (4 ảnh ngược đầu), 6 ảnh rớt: `CQB2LU260709`, `CQB2LU260709(1)`, `CQB2LU260888`, `TXB2LU260453(3)`, `TXB2LU260513(1)`, `VLB2LU260176`. `TXB2LU260513(1)` (đúng 29 / 40 ô) và `CQB2LU260888` (14 / 19) là bị loại hơi oan.
- **81 ảnh chưa từng dùng để chọn mức xoay:** tìm thêm 3 trang ngược đầu (`VLB2LU260131`, `VLB2LU260131(1)`, `VLB2LU260216(1)`), xem tận mắt đều ngược thật, xoay xong đúng chiều. Từ đúng cấu tạo 71 / 67 / 51 lên 94 / 96 / 92. Chưa xem mắt các ảnh không xoay.

### 11. Bảng không có kẻ dọc: tìm cột theo chữ thẳng hàng (01/01/2027)

App chỉ nhận ra bảng khi kẻ ngang cắt kẻ dọc thành ô kín. Trong 400 ảnh có bảng, 24 ảnh nhận chưa tới nửa bảng: 6 ảnh chỉ thiếu kẻ dọc, 5 ảnh không kẻ dọc và chỉ có vài kẻ ngang, 4 ảnh thiếu cả hai, 7 ảnh có đủ kẻ nhưng máy sót, 2 ảnh không phải bảng điểm.

[columns-by-text.mts](columns-by-text.mts) dựng bảng từ chữ nằm ngoài bảng có kẻ: nối chữ ngang tầm thành dòng, khe trống suốt các dòng là ranh giới cột. Bảng dựng xong đi qua đúng cách tìm header (mục 5) và nối bảng (mục 6). Luật chỉ nhìn hình dạng bảng và chữ nào là số.

| 465 ảnh, 77.145 ô có nhãn trên giấy | Mục 9 | Thêm bảng không kẻ |
|---|---|---|
| Nhãn đúng | 76,2% | **77,4%** |
| Đúng cả box, chữ, nhãn | 72,3% | **73,4%** |
| Nửa A (xem lỗi để chỉnh) | 73,6% | 74,9% |
| Nửa B | 71,1% | 71,9% |

- 11 ảnh hơn (41 tới 150 ô mỗi ảnh), 5 ảnh kém (3 tới 15 ô), 449 ảnh giữ nguyên. Nửa B không hoàn toàn lạ: đã xem hình 24 ảnh trên và 2 trang của nửa B trong lúc làm.
- Thời gian thêm: trung bình 1,1 ms một ảnh, lâu nhất 11,8 ms (cả bước gắn nhãn 61 ms, chưa tính nối bảng).
- 81 ảnh chưa có đáp án: dựng bảng ở đúng 1 ảnh, xem mắt là bảng thật.
- **Chưa cứu được:** bảng nhiều nửa lệch dòng nhau (`CQB2LU260736(1)`, `CQB2LU260737`), dòng thông tin cá nhân nằm sát header bị lấy làm header (`CQB2LU260569`, mất cột tên môn), header không nhận ra (`TXB2LU260401(1)`), hầu hết bảng có kẻ mà máy sót.
- Ba nhãn `#nhan`, `#tieu-de`, `#khac` ([special-labels.py](special-labels.py), cách ghép cặp) gần như không đổi: precision của `#khac` ở nửa B từ 44% lên 47%. Cách mới ở mục 12.

### 12. Ba nhãn `#nhan`, `#tieu-de`, `#khac` (01/01/2027)

Chạy sau bước tìm bảng (mục 11), trên chữ của bản 12 alpha. Không dùng từ vựng của giấy tờ hành chính. Code: [special-labels.py](special-labels.py), hàm `classify_by_signs`.

**Luật đã chốt**, xét theo thứ tự:

1. `#tieu-de`: chữ ở giữa (căn giữa với dòng kề, hoặc giữa trang và một mình một dòng) hoặc IN HOA, và không nằm ở 30% cuối trang (phần kí tên). Trong bảng: ô một mình một hàng, không có tên cột.
2. `#nhan`: ô kết thúc bằng dấu hai chấm, hoặc ô được ô bên phải nhận làm nhãn.
3. `#khac`: chữ ngoài bảng không thuộc hai loại trên và không phải giá trị.

Nửa B, chỉ dùng để chấm (precision / recall / F1, %):

| Cách | `#nhan` | `#tieu-de` | `#khac` | Nhãn đúng, tính cả ô `#` |
|---|---|---|---|---|
| Ghép cặp + cỡ chữ + căn giữa (trước) | 76 / 73 / 74 | 58 / 44 / 50 | 47 / 32 / 38 | 71,2 |
| Ở giữa | 77 / 73 / 75 | 92 / 30 / 45 | 45 / 52 / 48 | 71,3 |
| Ở giữa + cỡ chữ | 77 / 73 / 75 | 76 / 35 / 48 | 44 / 45 / 44 | 71,3 |
| Ở giữa + IN HOA | 82 / 72 / 77 | 73 / 61 / 66 | 49 / 41 / 45 | 71,7 |
| Ở giữa + IN HOA, bỏ phần dưới bảng cuối | 81 / 72 / 76 | 80 / 61 / 69 | 52 / 46 / 49 | 71,8 |
| **Ở giữa + IN HOA, bỏ 30% cuối trang** | **80 / 72 / 76** | **86 / 61 / 71** | **54 / 49 / 51** | **71,9** |
| Như trên, thêm cỡ chữ | 80 / 72 / 76 | 83 / 62 / 71 | 54 / 47 / 50 | 71,8 |
| Từ vựng, để so | 93 / 72 / 81 | 83 / 75 / 79 | 92 / 27 / 42 | 71,8 |

- Cột cuối tính trên cả 465 ảnh, mọi ô của đáp án kể cả `#header` (máy chưa được chấm ô này nên luôn tính là sai); chưa gán ba nhãn thì 67,8.
- Bỏ 25%, 30% hay 40% cuối trang ra gần như nhau. Chọn cách bỏ cuối trang vì không phụ thuộc máy có tìm ra bảng hay không.
- Cỡ chữ không giúp thêm: nhiều tiêu đề in cỡ bằng chữ thường, khung chữ của giá trị lại cao thấp thất thường.
- Cái giá: 187 giá trị đang đúng nhãn bị gán nhầm thành `#`, tức khoảng 0,2 điểm trên 77,4% ở mục 11.
- **Còn yếu:** tiêu đề chữ thường hay sót ("Độc lập - Tự do - Hạnh phúc", "Học kỳ 2 - Năm học 2020 - 2021"); `#khac` nhầm 200 giá trị ở nửa B, chủ yếu là số lẻ, tên, ngày sinh rơi ra ngoài.

### 13. Đưa vào app (01/01/2027)

Cụm ở mục 9 tới 12 đã nằm trong `api/src/ocr/`: xoá kẻ bản 12, xoay cả trang ngược đầu, tìm header theo bố cục, bảng không kẻ, nối bảng bị cắt, ba nhãn `#`. Chạy lại bằng chính code của app, với `ai-vietocr` bản mới (`turn` chọn chiều đọc, độ tự tin đã sửa):

| Kiểm | Kết quả |
|---|---|
| Ảnh sạch và mặt nạ kẻ so với bản 12 | 546/546 ảnh y hệt từng điểm ảnh |
| Nhãn, loại ô so với thực nghiệm, cùng chữ đã đọc | 465 ảnh, không lệch ô nào |
| Trang ngược đầu | 12/12, không xoay nhầm trang nào trong 546 ảnh |
| Đúng nhãn / đúng cả 3 (465 ảnh) | **77,4% / 73,4%**, bằng thực nghiệm |
| Tìm thấy ô / chữ đúng (ô có nhãn trên giấy) | 96,3% / 89,4% |
| Chữ đạt ngưỡng nhận 60 / 65 / 65 | 516/546 ảnh (chưa xét nghiêng, chữ nhỏ) |
| Từ ảnh gốc qua `OcrService.check`, 10 ảnh | 9 ảnh ra y hệt lượt trên, 1 ảnh bị từ chối vì chữ quá nhỏ |
| Thời gian cả bước kiểm, 2 ảnh cùng lúc | 11 tới 24 giây một ảnh được nhận (trang ngược lâu nhất) |

Dòng "App nhận ảnh" của `score.mts` vẫn dùng ngưỡng cũ 79 / 80 / 85, không phải ngưỡng của app bây giờ.

**Còn yếu lúc đó:** đoạn văn dài bị nghiêng, xem mục 14.

### 14. Dính dòng (01/01/2027)

Dòng chữ dài chỉ cần nghiêng chừng 1,5° là hết khe trống giữa các dòng: máy gộp nhiều dòng vào một ô, VietOCR chỉ đọc một dòng nên mất gần hết chữ. Góc nghiêng không báo được (giới hạn 4°, có trang không đo ra góc), độ tự tin và độ phủ chữ vẫn cao.

**Số đo:** phần vết chữ nằm trong các ô cao hơn 4 lần cỡ chữ. Dùng luôn các vết chữ bước tách ô đã tìm, không quét lại ảnh. Không tính theo diện tích ô vì con dấu cũng ra ô to. **Quá 60% thì không nhận ảnh.** Code: `api/src/ocr/split/`.

| Bộ thử | Trước | Thêm dính dòng |
|---|---|---|
| Văn bản nghiêng, trang hỏng (đọc đúng dưới 80% số từ): 13 | chặn 4 | **chặn 12** |
| Văn bản nghiêng, trang tốt (từ 89%): 23 | chặn 0 | chặn 0 |
| 546 ảnh thật: qua ba số đo chữ | 516 | 514 |

- Văn bản nghiêng: 6 trang PDF (kết luận, giao ban, bài báo) giả ảnh chụp ở 0 / 0,5 / 1 / 1,5 / 2 / 3°.
- Hai ảnh thật bị chặn thêm chỉ đọc được 25%, 40% số ô: `TXB2LU260464(4)`, `CQB2LU260574(1)`. Còn lọt `TXB2LU260502` (57%, đọc được 44% số ô).
- Lọt một trang: `giaoban2` nghiêng 3°, đúng 65% số từ, dính dòng 43%.
- Ngưỡng chọn trên chính các ảnh này. Ảnh thật đọc tốt mà dính nhiều nhất là 49% (`TXB2LU260399(1)`, đọc được 97% số ô).

### 15. Tách ô về app (01/01/2027)

`ai-vietocr` dùng chung nhiều dự án nên chỉ còn đọc chữ (`/v1/read`: ảnh và các ô → chữ). Tách ô, xoay trang dọc, xoay trang ngược chuyển từ Python sang `api/src/ocr/split/`, `ocr.service.ts`.

| Kiểm | Kết quả |
|---|---|
| Tách ô so với bản Python gốc (ô, thứ tự hàng, cỡ chữ, trang dọc) | **546/546 ảnh y hệt** |
| Từ ảnh gốc tới chữ và nhãn, 20 ảnh gồm cả 12 trang ngược | 19 ảnh y hệt mục 13, 1 ảnh bị chặn vì dính dòng (`TXB2LU260464(4)`) |
| Thời gian tách ô | khoảng 1 giây một ảnh, chạy ở luồng riêng |
| Cả bước kiểm, 9 ảnh được nhận, 2 ảnh cùng lúc | trung bình 16,9 giây (trước khi chuyển 16,0 giây) |

Bản đầu lệch 0–1 ô ở khoảng 7% số ảnh: chỗ tìm hàng mực thưa phải nhân 1/3 rồi cộng đúng thứ tự như numpy, vì hai hàng mực ngang nhau thì phần lẻ quyết định cắt ở đâu.

### Giới hạn

- Ngưỡng nghiêng 4°, chữ 12 px chọn trên chính 177 ảnh này; số đáng tin là dòng kiểm chéo.
- Chưa thử trên PDF scan.

### 16. Chặn oan khi gửi đơn: người nộp gõ đúng mà bị bắt làm lại (01/01/2027)

Từ 01/01/2027, chỗ Lệch, Chưa thấy trong khung, Không đọc được thì không gửi được đơn. Giả làm người nộp gõ đúng như giấy, khoanh đúng từng dòng (tên môn + điểm), họ tên, MSSV, ngày sinh trên 387 bảng điểm có đáp án mà app nhận; so bằng code app, dùng kết quả đọc đã lưu (`false-block.mts`).

| | Số chỗ | Khớp | Cần xem lại | Lệch | Chưa thấy | Không đọc được | Chặn oan |
|---|---|---|---|---|---|---|---|
| Điểm | 10756 | 65,2% | 32,4% | 1,3% | 1,0% | 0,1% | 2,3% |
| Tên môn | 10756 | 62,5% | 26,4% | 5,7% | 5,3% | 0,1% | 11,1% |
| Họ tên | 186 | 65,1% | 31,7% | 1,1% | 1,1% | 1,1% | 3,2% |
| MSSV | 227 | 52,0% | 40,1% | 1,8% | 1,8% | 4,4% | 7,9% |
| Ngày sinh | 258 | 73,6% | 17,1% | 4,3% | 1,9% | 3,1% | 9,3% |
| Tất cả | 22183 | 63,8% | 29,4% | 3,5% | 3,1% | 0,1% | **6,7%** |

Một dòng (tên môn + điểm) bị chặn: 12,7%. Đơn có ít nhất một dòng bị chặn: 3 môn 22,9% · 5 môn 29,4% · 10 môn 41,1%.

Nguyên nhân (1495 chỗ): tên môn đọc đúng nhưng xuống dòng nên thành nhiều box, không box nào đủ tên 620 · đọc sai chữ 720 · không có box 101 · đọc đúng mà lấy nhầm cột 54.

Giới hạn: giả định gõ y như in trên giấy, kể cả phần tiếng Anh của tên song ngữ; người thật gõ khác đi thì bị chặn nhiều hơn. Khung do đáp án đặt, chừa viền 1/4 cỡ chữ. Một chỗ bị chặn chưa tính lần chụp lại, trích lại. Chưa loại các ảnh bị từ chối vì nghiêng, chữ nhỏ, dính dòng. So với 7,5% Lệch oan đo trước đó (30 ảnh khác, 226 chỗ) thì nay là 3,5%, nhưng hai bộ ảnh khác nhau.

### 17. Ghép box của chữ xuống dòng (01/01/2027)

Không box nào đủ giá trị thì ghép các box liền nhau rồi so lại; luật ở `docs/business-rules.md`, mục So giá trị. Cùng bộ khung như mục 16, mỗi khung so hai lần: không ghép (ra lại đúng số mục 16) và có ghép.

| Gõ đúng mà bị chặn | Không ghép | Có ghép |
|---|---|---|
| Tên môn | 11,1% | 5,4% |
| Điểm | 2,3% | 2,3% |
| Tất cả các chỗ | 6,7% | **4,0%** |
| Một dòng (tên môn + điểm) | 12,7% | 7,1% |
| Đơn 3 / 5 / 10 môn | 22,9 / 29,4 / 41,1% | 13,5 / 18,5 / 27,9% |

Trong 620 tên môn bị tách box, còn 15 chưa ghép được. Phần bị chặn còn lại (882 chỗ) chủ yếu do đọc sai chữ.

Cố ý gõ sai, đếm số dòng mà mọi ô đều ra Khớp:

| Gõ sai | Số dòng | Không ghép | Có ghép |
|---|---|---|---|
| Tên môn của dòng dưới | 10725 | 67 | 67 |
| Điểm của dòng dưới | 9612 | 43 | 44 |
| Tên môn thiếu từ cuối | 9762 | 59 | 65 |
| Dính tên hai môn liền nhau | 10756 | 0 | 17 |

- Tên môn dòng dưới: các ca đã xem đều do khung chạm dòng dưới, mà dòng đó đúng là có môn và điểm ấy.
- Dính tên hai môn: bảng không có đường kẻ giữa hai dòng, hoặc máy không thấy đường kẻ, nên không biết là hai môn. Khung phải chứa cả hai dòng và người nộp phải gõ liền hai tên vào một ô.

**Ngoài bảng** (họ tên, MSSV, ngày sinh: 666 chỗ), khoanh vừa khít và khoanh rộng thêm 4 cỡ chữ mỗi bên: có ghép hay không thì kết quả y nhau, không chỗ nào đổi. Khoanh rộng thì 582 chỗ có box nằm chung cụm, nhưng không cụm nào ghép ra đúng giá trị nên không dùng tới. 194 chỗ từ 3 từ trở lên, gõ sai bốn kiểu (thiếu từ đầu, thiếu từ cuối, thừa một từ, đảo hai từ cuối): không chỗ nào ra Khớp. Chưa thử đoạn văn dài ngoài bảng vì đáp án không có.

Giới hạn như mục 16.

### 18. Nhãn có sẵn `#tiêu đề` (01/01/2027)

Người soạn chọn `#tiêu đề` thì key so với các ô máy nhận là tiêu đề. Cùng bộ 387 bảng điểm, mỗi tiêu đề trong đáp án là một khung (`false-block.mts`). "Tên loại giấy": tiêu đề có chữ bảng điểm, bảng kết quả, kết quả học tập, transcript, giấy xác nhận…

| Gõ | Số chỗ | Khớp | Cần xem lại | Bị chặn |
|---|---|---|---|---|
| Đúng, mọi tiêu đề | 1688 | 48,5% | 34,7% | 16,8% |
| Đúng, tên loại giấy | 260 | 61,5% | 27,3% | 11,2% |
| Chỉ hai từ đầu, tên loại giấy | 175 | 0 | 93,1% | 6,9% |
| Tiêu đề của dòng khác | 1644 | 0 | 0,4% | 99,6% |

- Bị chặn đều do máy đọc sai chữ hoặc không thấy chữ. Cần xem lại: chữ đúng nhưng máy không biết đó là tiêu đề.
- Khoanh rộng thêm 4 cỡ chữ mỗi bên: Khớp như cũ, bị chặn 17,8%.

### 19. Tìm bảng, header không dùng danh sách từ (02/01/2027)

Trước đó code nhận tên cột bằng danh sách từ (`stt`, `ma`, `ten`, `diem`…), nhận ô điểm chữ bằng `mien`, `dat`, `vang`… Bỏ hết, chỉ nhìn bố cục và dáng chữ. 476 ảnh có đáp án, đọc OCR một lần, chỉ khác code gắn nhãn:

| Bản | Đúng nhãn | Đúng cả khung, chữ, nhãn | Ô đúng cả 3 |
|---|---|---|---|
| Trước 02/01 | 77,91 | 73,87 | 61.892 |
| Sửa mép trên bảng không kẻ, còn danh sách từ (`f677ea1`) | 77,96 | 73,92 | 61.935 |
| Bỏ danh sách tên cột, còn `mien`, `dat`… | 77,97 | 73,93 | 61.943 |
| Bỏ hết danh sách, không thay bằng gì | 77,90 | 73,87 | 61.889 |
| Thay bằng chữ lặp trong một cột, dùng ở mọi loại bảng | 77,72 | 73,69 | 61.748 |
| **Chốt: chữ lặp, chỉ dùng ở bước tìm theo bố cục hàng của bảng có kẻ** | **77,85** | **73,81** | **61.845** |

- Bản chốt so với `f677ea1`: 473 ảnh bằng, 2 ảnh hơn (9 ô), 1 ảnh kém (100 ô): `CQB2LU260794(1)`, mất kẻ nên 6 dòng dính một ô. 6 số đo của app không báo ảnh này. Không chỉnh luật theo nó.
- Chữ lặp dùng cho bảng không kẻ thì hỏng: tên cột in lại ở mỗi học kỳ cũng lặp.
- Các bản được chọn trên chính 476 ảnh này nên ảnh mới có thể khác chút.
- Chạy lại: `sh label-rules.sh read` (khoảng 35 phút), `sh label-rules.sh label <bản>`, `sh label-rules.sh score <bản>`; `RULES=<thư mục>` để thử bản khác của bốn tệp trong `api/src/ocr/labels`. Đáp án lấy từ `labels-476.zip`, chạy `join-truth.py` trước.

## Chạy lại

Cần dịch vụ `ai-vietocr` đang bật và container dev api đã tạo (đang tắt cũng được).

```sh
export IMAGES=D:/... LABELS=D:/...   # ảnh gốc, tệp đáp án; bỏ trống thì lấy ở samples/ và ground-truth/out/
sh run.sh pages.mts                  # khoảng 25 phút, chạy tiếp được
sh run.sh score.mts                  # điểm pipeline
sh run.sh readable.mts && sh run.sh measure.py && sh run.sh filter.py
sh run.sh blur.py                    # vài phút

# Số liệu chính thức (mục 10): thời gian, đọc ảnh còn thiếu; rồi measure-pages.mts cho từng bản, rồi gộp
MODE=official sh turn-probe.sh       # khoảng 5 phút
python3 official-sum.py

# Bảng không kẻ (mục 11), không OCR lại: khoảng 35 giây; bỏ TEXT thì ra lại số ở mục 9
sh text-columns.sh TEXT
RUN=out/text-columns/TEXT python3 special-labels.py   # mục 12; ONLY="chốt" để chỉ chạy cách đã chốt

# Code thật của app (mục 13). Đọc cả bộ khoảng 45 phút, chạy tiếp được; mỗi tiến trình khoảng 0,5 GB
MODE=clean JOBS=5 MEMORY=3500m VIETOCR_URL=http://... sh app-check.sh app-read.mts
sh app-check.sh app-score.mts && JOBS=1 sh app-check.sh score.mts
MODE=photo EVERY=55 JOBS=2 VIETOCR_URL=http://... sh app-check.sh app-read.mts

# Dính dòng (mục 14): PDF để ở out/tilt/pdf; chạy sau app-read.mts, app-score.mts, readable.mts của mục 13
VIETOCR_URL=http://... sh tilt-text.sh                # khoảng 3 phút

# Chặn oan, Khớp nhầm (mục 16, 17), sau app-read.mts, app-score.mts của mục 13: khoảng 20 giây
JOBS=5 sh app-check.sh false-block.mts && python3 false-block.py

# Tách ô so với bản Python (mục 15). split_cut.py: lấy ở ai-service, git show a80a283:services/vietocr/app/split_cut.py
docker run --rm -u 0 -v <thư mục split_cut.py>:/app:ro -v $PWD/split-reference.py:/r.py:ro -v $PWD/out/split:/out -v $PWD/../table-grid/out/clean-v12:/clean:ro --entrypoint python ai-vietocr:cpu /r.py
OUT=$PWD/out/split EVERY=1 sh app-check.sh split-check.mts   # khoảng 2 phút
python3 merged-lines.py

# Thử bộ làm sạch khác: ảnh sạch, lưới để sẵn ở CLEAN. VietOCR 4 GB thì gửi khoảng 6 ảnh một lúc (24 ảnh là hết RAM, đứng 5 phút); chạy lại tới khi hết ảnh
CLEAN=D:/... LABELLED=1 ONLY=40 PAR=6 sh run.sh read-clean.mts && sh run.sh score.mts
READ=D:/... CLEAN=D:/... sh run.sh measure-saved.mts
READ=D:/.../pages/app CLEAN=D:/... FIX=TRUTH OUT=D:/... sh run.sh relabel.mts   # rồi score.mts, label-loss.mts cùng OUT
```

Các tệp của mục 1 tới 12 vá thẳng vào code app lúc đó: muốn chạy lại thì lấy `api/src` ở commit `a381def`.

Code đã dọn lại từ bản nháp. `score.mts`, `readable.mts`, `measure.py`, `filter.py` đã chạy lại, ra đúng số ở trên. **`pages.mts`, `blur.py` chưa chạy lại sau khi dọn**: số ở mục 4 (Mờ) là của bản nháp; `blur.py` bốc ảnh, bốc ô hơi khác nên chạy lại số có thể lệch chút.
