# Nhãn trên minh chứng

## Làm gì

Thử luật ở `.claude/plan.md`, mục "Nhãn trên minh chứng": mỗi box chữ trên giấy là một giá trị, tự tìm nhãn của nó chỉ từ tờ giấy.

1. `pages.sh` (`pages.mts`): làm sạch ảnh, grid mask bản 9, tách box, đọc chữ cả trang bằng code app và dịch vụ `ai-vietocr` đang chạy.
2. `label.sh`: `labels.ts` phân vùng bảng, tìm header, gắn nhãn (khoảng 0,1 giây mỗi trang); `view.py` vẽ hình để xem.

Thêm so với luật đã bàn, vì thấy cần khi chạy ảnh thật:

- **Leo từng ô một** lên header thay vì dóng một mạch: trang cong, chụp xéo thì dóng một mạch trôi sang cột bên (mã môn nhận nhãn `STT`).
- Header lấy thêm một tầng chỉ khi **phần lớn** bề ngang ở đáy header là ô gộp: một ô như vậy thường là sót một vạch dọc.
- Hai tên cột nằm chung một ô header do sót vạch: lấy chữ nằm ngay trên cột mình.
- Ô nằm dưới nhiều cột, cột không rõ bề ngang: báo không chắc.

## So sánh gì

30 ảnh bốc ngẫu nhiên (seed 20261228) trong 546 ảnh bảng điểm và 12 ảnh mẫu (bằng, chứng chỉ, bảng điểm). Chấm bằng mắt trên hình vẽ, theo cột tên môn và cột điểm; chưa có đáp án từng ô. Ba luật thêm ở trên được chỉnh khi xem chính các ảnh này, nên số có phần lạc quan.

## Kết quả

30 ảnh ngẫu nhiên: 6 trang không có bảng, máy không nhận nhầm trang nào. 24 trang có bảng:

| | Trang | |
|---|---|---|
| Đúng cột tên môn và cột điểm | 15 | kể cả header 2 tầng, song ngữ, bảng chia hai nửa |
| Đúng một phần | 4 | nửa phải bảng không có header riêng (1) · mép trang cong (2) · sót vạch header (1) |
| Hỏng | 5 | ảnh chụp ngược (2) · header mất đường kẻ (2) · bảng kẻ nét đứt (1) |

12 ảnh mẫu: 7 trang có bảng thì đúng 3, một phần 2, hỏng 2.

- **Ngoài bảng**: bằng, chứng chỉ, phần đầu bảng điểm ra nhãn đúng gần hết (`Họ và tên`, `Ngày sinh`, `Xếp loại tốt nghiệp`…), chưa đếm từng box.
- **Bảng chia theo học kỳ**: mỗi học kỳ một bảng rời, chỉ bảng đầu có header, các bảng sau lấy hàng 1 làm nhãn, đúng luật đã chốt (nhãn không trùng tên nào nên coi như không có nhãn). Gặp ở 2 ảnh mẫu; cùng loại với nửa phải không có header ở trên.
- **Ảnh chụp ngược** (2 trang) không phải lỗi tìm nhãn: thử nghiệm đưa ảnh thô vào, trong app ảnh được xoay trước khi đọc. Không tính 2 trang này thì 22 trang: đúng 15, một phần 4, hỏng 3.
- **Hỏng thì thường ra nhãn vô nghĩa** (`Nói 2`, `7.8`) hoặc không chắc, không trùng tên cột nào. Có một trang nguy hiểm hơn: bảng xếp loại nằm dính dưới bảng điểm nên nhận nhầm nhãn `TÊN MÔN HỌC`, `MSMH`.
- Nền gỗ, vải quanh tờ giấy sinh nhiều box rác, không ảnh hưởng nhãn trong giấy.

## Kết quả 2: 5 lượt × 30 ảnh lạ (29/12/2026)

Đo lại trên ảnh chưa từng dùng để chỉnh luật, **giữ nguyên code app** (`api/src/ocr/labels/`). Bốc ngẫu nhiên không trùng (seed 20261229) trong 400 ảnh app nhận (79 / 80 / 85), đã bỏ 30 ảnh của Kết quả 1. Ảnh sạch và chữ lấy lại từ lần đọc 546 ảnh. Chấm bằng mắt như Kết quả 1; "đúng" là từ khoảng 90% số dòng có đúng nhãn ở cả cột tên môn và cột điểm.

| Lượt | Trang có bảng điểm | Đúng | Một phần | Hỏng |
|---|---|---|---|---|
| 1 | 26 | 17 | 4 | 5 |
| 2 | 25 | 22 | 1 | 2 |
| 3 | 27 | 20 | 5 | 2 |
| 4 | 25 | 17 | 7 | 1 |
| 5 | 27 | 18 | 4 | 5 |
| **Cộng** | **130** | **94 (72%)** | **21 (16%)** | **15 (12%)** |

20 ảnh còn lại không tính: 16 trang không có bảng điểm, 4 ảnh giống hệt ảnh khác (khác tên tệp).

- **Một phần** (21): tên cột dính chữ ô bên cạnh, dòng đầu hoặc rác, vd `Mã MH Tên môn học` (11) · một phần số dòng không ra nhãn (7) · bảng sau không có header (2) · header lệch (1).
- **Hỏng** (15): bảng không kẻ hoặc kẻ nét đứt (4) · trang sau, bảng theo học kỳ không có header (4) · trang cong, lưới vỡ (5) · bảng chỉ một dòng nên không nhận là bảng (2).
- **Nhãn sai nghĩa** (giá trị mang nhãn của cột khác, có thể sinh Khớp nhầm): thấy ở 1 trang, trang cong nên mã học phần nhận nhãn `Điểm thi LI`.
- **Tên cột in trên giấy rất đa dạng**: so với list nhãn câu hỏi 6 tên môn và 17 tên điểm thường gặp (ghép giống cả nhãn), chỉ 70 trong 94 trang đúng ghép được cả hai cột, tức 54% của 130 trang. 24 trang còn lại in kiểu khác: song ngữ (`Tên môn học/ Course Title`), tiếng Anh, `Điểm hệ số 10`, `Điểm TH`… hoặc máy đọc sai một chữ (`Điểm LI`).
- Chưa đo: chữ máy đọc đúng hay sai, và kết quả Khớp / Lệch cuối cùng.

Chạy: `sh rounds.sh` (khoảng 90 giây), rồi `python rounds_view.py`. Điểm chấm từng trang: `out/rounds/grades.json`.

## Kết quả 3: để mảnh rời, ghép lúc so khớp (29/12/2026)

Code app đang nối mọi chữ trong cùng một ô header thành một nhãn, nên dính chữ rác, dòng môn đầu, tên cột bên cạnh. Thử cách khác: mỗi mảnh là một nhãn rời; lúc so với nhãn câu hỏi thì thử từng mảnh, không trùng mới thử ghép các mảnh theo thứ tự đọc. Cùng 130 trang, cùng list 6 tên môn và 17 tên điểm.

| | Nối lúc gắn nhãn | Ghép lúc so khớp |
|---|---|---|
| Trang ghép được cả cột môn và cột điểm | 71 (55%) | 89 (68%) |

- Không ô nào đang ghép được mà bị mất. (71 gồm 70 trang ở Kết quả 2 và 1 trang chấm một phần nhưng vẫn ghép được nhờ tầng trên `ĐIỂM`.)
- **Mặt trái**: mảnh `Điểm` của `Điểm 4`, `Điểm số hệ 4` cũng trùng nhãn câu hỏi `Điểm`. Thêm 7 trang có cột khác mang nhãn điểm; ở 2 trang trong đó cột thang 10 lại không ghép được, nên sẽ báo Lệch oan.
- 13 trang nhãn đúng mà vẫn không ghép được cả hai cột: tên cột không có trong list (tiếng Anh, `Course Title`, `Điểm TH`, `Lần1`…).

Chạy: `pieces.mts` (trong container như `rounds.sh`), rồi `python pieces_match.py`.

## Kết quả 4: hai luật so khớp, đo tới Khớp / Lệch (29/12/2026)

**Phạm vi: chỉ cột điểm trong bảng.** Các ô khác xem Kết quả 5.

- **Luật 1**: BFS trên các ô trong khung, ghép đủ mảnh trước rồi bớt dần, trùng ở tầng nào thì dừng ở tầng đó.
- **Luật 2**: trùng ở tầng dưới (thiếu mảnh) mà giá trị khác thì Cần xem lại, không báo Lệch.

Giả lập người nộp khoanh cả dòng một môn rồi gõ điểm hệ 10. Đáp án là cột điểm hệ 10 chỉ tay từng trang, không dựa vào nhãn máy gắn. 118 trang, 2877 dòng; 12 trang còn lại của 130 không tính vì không có hoặc không tách được cột điểm hệ 10. So giá trị dùng nguyên code app, list 17 tên điểm như Kết quả 3.

| | Gõ đúng → Khớp | Gõ đúng → Lệch oan | Gõ sai → Lệch | Gõ số cột bên phải → Khớp nhầm |
|---|---|---|---|---|
| App đang có | 68,5% | 1 dòng | 68,5% | 245 / 1322 (18,5%) |
| Mảnh rời, chưa có luật | 81,4% | 36 dòng | 82,6% | 324 (24,5%) |
| Mảnh rời + luật 1 + 2 | 79,9% | 4 dòng | 47,7% | 305 (23,1%) |
| **BFS, đếm mảnh thừa + luật 2** | **80,0%** | **4 dòng** | **56,2%** | **132 (10,0%)** |

Phần còn lại của mỗi cột là Cần xem lại. Cột bên phải thường là điểm hệ 4, có trang là điểm lần 2, điểm thực hành.

- **Luật 2 làm đúng việc**: Lệch oan từ 78 dòng (chỉ có luật 1) còn 4. Đổi lại, gõ sai ra Cần xem lại nhiều hơn.
- **Luật 1 gần như không giảm Khớp nhầm**: header `Điểm` + `Đ.10` cạnh `Điểm` + `Đ.4`, ghép đủ thì không cột nào có trong list, bớt một mảnh thì cả hai cột cùng còn `Điểm`, trùng cùng một tầng.
- **Đếm mảnh thừa**: vẫn BFS, nhưng nhiều ô cùng trùng thì lấy ô có ít mảnh không trùng tên nào trong list nhất. `Điểm` + `Đ.10`: 0 mảnh thừa. `Điểm` + `Đ.4`: thừa `Đ.4`. Nên cột hệ 10 thắng.
- Khớp nhầm còn lại: hai cột cùng tên trên giấy hoặc nhãn y hệt nhau (một trang chiếm 39 dòng), hoặc tên cột hệ 10 không có trong list (`Điểm hệ số 10`).
- App đang có cũng bị Khớp nhầm, do tầng trên `Điểm` là một nhãn riêng chung cho cả hai cột.
- Chưa đo: máy đọc sai số (coi số máy đọc là đúng), cột tên môn, khoanh lệch.

Chạy: `sh bfs.sh` (vài giây, cần `out/rounds/pieces`).

## Kết quả 5: BFS, đếm mảnh thừa cho mọi loại ô (29/12/2026)

Một cách so chung cho mọi ô, trong bảng và ngoài bảng. Điểm, tên môn: khoanh cả dòng (118 trang, 2806 dòng). Họ tên, mã số, ngày sinh: 94, 79, 88 trang, mỗi trang một ô, khoanh cả dòng (khoanh đúng một ô thì gần như y hệt). Đáp án chỉ tay theo ô, riêng tên môn lấy ô nhiều chữ nhất bên trái ô điểm. Gõ sai là gõ giá trị của người khác, môn khác.

| | Gõ đúng → Khớp: app đang có | Gõ đúng → Khớp: BFS | Gõ sai → Lệch: app đang có | Gõ sai → Lệch: BFS |
|---|---|---|---|---|
| Điểm | 70% | 81% | 70% | 58% |
| Tên môn | 74% | 80% | 76% | 75% |
| Họ tên | 94% | 94% | 94% | 55% |
| Mã số | 92% | 92% | 92% | 61% |
| Ngày sinh | 95% | 95% | 95% | 48% |

- Gõ sai mà báo Khớp: **0**; phần không ra Lệch đều ra Cần xem lại.
- Ngoài bảng Lệch giảm nhiều vì ô có cả chữ bên trái (`Họ tên`) và chữ bên trên (`BẢNG ĐIỂM`), chữ bên trên thành mảnh thừa.
- Gõ đúng mà báo Lệch: điểm 2 dòng (khung dính bảng quy đổi bên cạnh), tên môn 57 dòng, đều ở 3 trang song ngữ khi gõ tên tiếng Anh vì list không có `Course Name`, `Course Title`; app đang có cũng vậy.
- Số của họ tên, mã số, ngày sinh có phần lạc quan: ô được tìm nhờ chữ in cạnh nó đọc được, trang đọc hỏng chữ đó thì không có trong mẫu.
- Chưa đo gõ nhầm số cột bên cạnh ở lần này, xem Kết quả 4.

**Chốt: trong bảng dùng BFS, ngoài bảng so từng nhãn riêng như app đang có.**

- Trong bảng, tên cột xuống hàng, header gộp nhiều tầng nên một tên bị cắt thành nhiều mảnh, phải ghép: Khớp tăng ở cả điểm và tên môn.
- Ngoài bảng, nhãn ngắn, gọn một dòng; bên trái và bên trên là hai chữ không liên quan, ghép không ra tên nào: BFS không thêm được Khớp nào mà làm Lệch tụt.
- Chưa gặp nhãn dài xuống hàng ở ngoài bảng; nếu có thì ra Cần xem lại.

Chạy: `sh bfs.sh spare.mts`.

## Kết quả 6: code app sau khi sửa, thêm 30 ảnh chưa dùng (29/12/2026)

**Phạm vi: chỉ cột điểm và tên môn trong bảng**; coi chữ máy đọc là đúng. Chạy thẳng code app (gắn nhãn và `matchEvidenceItem`), list nhãn như Kết quả 5. 30 ảnh mới bốc ngẫu nhiên (seed 20261230) trong 250 ảnh chưa dùng; tính 27 trang, bỏ 2 trang không phải bảng điểm và 1 trang điểm thang 100. Đáp án là cột điểm chỉ tay từng trang.

| | 118 trang cũ (2828 dòng) | 27 trang mới (610 dòng) |
|---|---|---|
| Điểm: gõ đúng → Khớp | 80,9% | 86,2% |
| Điểm: gõ đúng → Lệch oan | 1 dòng | 0 |
| Điểm: gõ sai → Lệch | 57,2% | 59,3% |
| Điểm: gõ sai → Khớp nhầm | 0 | 0 |
| Điểm: gõ số cột bên phải → Khớp nhầm | 145 / 1277 (11,4%) | 0 / 331 |
| Tên môn: gõ đúng → Khớp | 79,5% | 81,1% |
| Tên môn: gõ đúng → Lệch oan | 58 dòng (3 trang song ngữ, 1 dòng ở trang khác) | 0 |

Phần còn lại là Cần xem lại.

**So với code cũ** (trước khi sửa, commit `24d5e1e`), chạy cùng script, cùng trang, cùng khung một dòng:

| | 118 trang cũ: cũ → mới | 27 trang mới: cũ → mới |
|---|---|---|
| Điểm: gõ đúng → Khớp | 69,3 → 80,9% | 86,2 → 86,2% |
| Tên môn: gõ đúng → Khớp | 73,4 → 79,5% | 78,4 → 81,1% |
| Điểm: gõ số cột bên phải → Khớp nhầm | 20,1 → 11,4% | 40,2 → 0% |
| Điểm: gõ sai → Lệch | 69,3 → 57,2% | 86,2 → 59,3% |

Cách mới bớt Khớp nhầm, đổi lại nhiều trường hợp gõ sai chỉ ra Cần xem lại chứ không ra Lệch. Đây là kết quả script; chấm mắt ở Kết quả 7.

**Khoanh dính header**: lần đo trước chỉ khoanh đúng một dòng nên không thấy lỗi này. Ô header mang nhãn là chính chữ của nó (`Điểm`), thừa 0 mảnh, nên được chọn thay cho ô điểm (`Điểm` + `Đ.10`, thừa 1): gõ đúng điểm mà ra Lệch 29,4%, tên môn 15,6%. Cho ô header không có nhãn thì khoanh dính header ra đúng như khoanh một dòng.

Chạy: `sh app.sh` (118 trang cũ) · `SET=unseen sh rounds.sh`, rồi `sh app.sh unseen` (cột điểm chỉ tay: `out/unseen/truth.txt`). Mỗi lệnh dưới 30 giây.

## Kết quả 7: chấm mắt cách cũ và cách mới, 5 lượt × 30 ảnh (29/12/2026)

**Phạm vi: chỉ cột điểm hệ 10 và tên môn trong bảng.** 150 ảnh bốc ngẫu nhiên (seed 20261231), chưa dùng ở lần nào, 5 lượt không trùng nhau. Khoanh từng dòng, tô màu các box máy chọn, cách cũ (commit `24d5e1e`) và cách mới (code app) cạnh nhau. Claude nhìn từng trang và chấm một lần, biết bên nào là cũ, bên nào là mới; chưa có người chấm lại. List nhãn như Kết quả 5.

Đúng: chỉ chọn đúng cột đó, sót không quá khoảng 1/10 số dòng. Bỏ các trang không có bảng điểm hoặc không có header; cột điểm bỏ thêm trang không có điểm hệ 10.

| Trang đúng | Lượt 1 | Lượt 2 | Lượt 3 | Lượt 4 | Lượt 5 | Tổng |
|---|---|---|---|---|---|---|
| Điểm, cách cũ | 11/27 | 12/24 | 10/27 | 7/26 | 16/26 | 56/130 (43%) |
| Điểm, cách mới | 18/27 | 15/24 | 16/27 | 14/26 | 22/26 | **85/130 (65%)** |
| Tên môn, cách cũ | 17/27 | 16/25 | 16/28 | 14/26 | 26/28 | 89/134 (66%) |
| Tên môn, cách mới | 18/27 | 16/25 | 18/28 | 15/26 | 26/28 | **93/134 (69%)** |
| Đúng cả hai cột | | | | | | 51 → 76/130 (39 → 58%) |

Các trang còn lại:

| | Dính thêm cột khác | Chỉ chọn cột sai | Đúng cột, sót dòng | Không chọn ô nào |
|---|---|---|---|---|
| Điểm: cũ → mới | 24 → 10 | 3 → 4 | 7 → 9 | 40 → 22 |
| Tên môn: cũ → mới | 2 → 4 | 0 → 1 | 12 → 14 | 31 → 22 |

- Điểm: 30 trang sai thành đúng, 1 trang đúng thành sai (#8: dòng đầu bị tính vào header, `Điểm 10` + `Miễn` thừa 1 mảnh, ngang với `Điểm` + `4`).
- Tên môn: 5 trang sai thành đúng, 1 trang đúng thành sai (#37: tên mục nằm chung header, `Mã` + `học phần` cũng thừa 1 mảnh như cột tên môn).
- 30 trong 85 trang điểm đúng còn mảnh thừa: gõ sai chỉ ra Cần xem lại, không ra Lệch.
- Không so được với 72% ở Kết quả 2: ở đó chấm chữ của nhãn, ở đây chấm ô được chọn theo list tên.

Chạy: `SET=eye sh rounds.sh`, `sh eye.sh` (ảnh: `out/eye/sheet-<lượt>-<tấm>.jpg`), `python eye_count.py`. Điểm từng trang: `eye_grades.txt`.

## Kết quả 8: đo thử trước khi dùng thật, tính cả lỗi đọc chữ (29/12/2026)

30 ảnh bốc ngẫu nhiên (seed 20270101) trong 70 ảnh chưa dùng, 146 khung. Claude đọc giá trị thật bằng mắt trên ảnh gốc, giả làm người nộp gõ đúng rồi cố ý gõ sai, cho chạy qua code app (`readEvidenceItem`). Khác các kết quả trước: đáp án là chữ trên giấy, không phải chữ máy đọc, nên lỗi VietOCR cũng tính vào; đo thêm họ tên, MSSV, ngày sinh.

**Gõ đúng** (cần ra Khớp):

| | Khớp | Lệch (oan) | Cần xem lại | Không đọc được |
|---|---|---|---|---|
| Điểm | 42 | 6 | 32 | 0 |
| Tên môn | 43 | 9 | 29 | 0 |
| Họ tên | 9 | 0 | 13 | 1 |
| MSSV | 12 | 0 | 9 | 1 |
| Ngày sinh | 16 | 2 | 2 | 0 |
| **Tổng 226** | **122 (54%)** | **17 (7,5%)** | 85 | 2 |

**Gõ sai** (không được ra Khớp):

| | Khớp (nhầm) | Lệch | Cần xem lại | Không đọc được |
|---|---|---|---|---|
| Điểm lệch 1 | 0 | 44 | 36 | 0 |
| Gõ số tín chỉ vào điểm | 0 | 43 | 36 | 0 |
| Gõ điểm hệ 4 vào điểm hệ 10 | **3** | 22 | 16 | 0 |
| Tên môn khác | 0 | 60 | 20 | 0 |
| Họ tên người khác, họ tên sai một chữ | 0 | 18 | 26 | 2 |
| MSSV sai (2 kiểu) | 0 | 24 | 18 | 2 |
| Ngày sinh sai (2 kiểu) | 0 | 36 | 4 | 0 |
| **Tổng 410** | **3 (0,7%)** | 247 | 156 | 4 |

**3 chỗ Khớp nhầm** đều là gõ điểm hệ 4: trang 13 (2 dòng) máy chỉ nhận ra cột hệ 4 là cột điểm, trang 20 (1 dòng) máy lấy cả cột hệ 10 lẫn hệ 4.

**Vì sao gõ đúng mà không ra Khớp**:

- Giấy chụp nghiêng, một dòng bị tính thành hai hàng: môn và điểm đều đúng mà ra Cần xem lại. 12 dòng trong 80.
- Không ghép được nhãn cột: bảng không kẻ đường, trang không có header, header đọc hỏng.
- Nhãn định danh trên giấy không có trong list app điền sẵn: `Sinh viên`, `Họ và tên SV`, `Họ và tên sinh viên`, `Họ và tên/Full Name`, `Mã SV`, `MSSV/Roll No`; 3 trang in họ tên không kèm nhãn.
- Lệch oan: VietOCR đọc sai chữ, số · tên môn xuống dòng hoặc bị tách thành nhiều box · chú thích `(1)` dính vào tên môn · cột `ĐIỂM SỐ` thật ra là hệ 4.

**Giới hạn**: mẫu nhỏ, chỉ gồm ảnh đã qua ngưỡng 79 / 80 / 85. Khung do Claude đặt, không phải người nộp kéo. Dòng chọn trong các dòng máy đã nhận ra, nên có thể đẹp hơn thực tế. Giá trị thật đọc một lần, chưa ai soát lại; 1 điểm quá mờ nên bỏ. 0 Khớp nhầm ở một loại không có nghĩa là không bao giờ xảy ra.

Chạy: `python final_pick.py`, `SET=final sh rounds.sh`, `python final_view.py`, ghi giá trị thật vào `out/final/truth.py`, `python final_frames.py`, `sh final.sh`. Mỗi lệnh dưới 30 giây.

## Kết quả 9: khoanh riêng một phần của box dài (29/12/2026)

Khoanh riêng tên trong box `Họ tên sinh viên: …` thì khung phủ chưa tới nửa box nên app bỏ box, không đọc ra chữ. So ba luật nhận box:

- **Cũ**: khung phủ hơn nửa box.
- **Nới cả hai chiều**: box dài hoặc cao hơn khung thì tính theo khung.
- **Nới ngang**: chỉ bề ngang tính theo khung, bề cao vẫn tính theo box.

Box thật của 360 trang đã đọc, khung giả do script vẽ quanh box, mỗi cạnh lệch ngẫu nhiên như kéo tay. Mỗi ô: nhận đủ box cần / dính thêm box khác.

| Khoanh | Số khung | Cũ | Nới cả hai chiều | Nới ngang |
|---|---|---|---|---|
| Riêng phần sau dấu `:` | 1891 | 49,2% / 5,8% | 99,0% / 14,3% | **98,1% / 11,7%** |
| Đúng một box | 10767 | 99,8% / 7,4% | 100% / 14,7% | 99,9% / 8,6% |
| Hai box cạnh nhau | 7667 | 99,8% / 21,7% | 99,9% / 26,2% | 99,8% / 21,8% |
| Cả hàng, hết bề ngang trang | 7610 | 93,4% / 51,1% | 96,2% / 62,1% | 93,4% / 51,1% |

Chọn **nới ngang**. Nới cả hai chiều thì khoanh một dòng dính cả box rác đứng dọc ở mép giấy (chữ kí, con dấu).

Đã thử nới ngang với mức cao hơn 1/2 (áp cho mọi box): nhận đủ / dính thêm. Giữ **1/2**: mất box thì không có chữ để so, dính thêm thì còn lọc theo nhãn.

| Mức | Riêng phần sau dấu `:` | Đúng một box | Hai box cạnh nhau | Cả hàng |
|---|---|---|---|---|
| 1/2 | 98,1% / 11,7% | 99,9% / 8,6% | 99,8% / 21,8% | 93,4% / 51,1% |
| 2/3 | 87,4% / 3,3% | 96,5% / 3,1% | 95,6% / 13,3% | 75,6% / 39,6% |
| 3/4 | 73,2% / 1,6% | 90,4% / 1,9% | 86,7% / 10,8% | 59,8% / 33,7% |

Chạy lại 146 khung ở Kết quả 8 bằng code app đã sửa: 636 / 636 chỗ giống hệt trước khi sửa.

Giới hạn: chỗ bắt đầu của phần sau dấu `:` ước lượng theo số chữ; độ lệch tay do Claude đặt. Chỉ đo nhận box, không đo chữ đọc đúng hay sai. "Dính thêm" không có nghĩa là so sai, vì lúc so còn lọc theo nhãn.

Chạy: `python frame_rule.py` (khoảng 15 giây), `sh final.sh`.

## Chạy lại

Chép ảnh vào `out/in/`, rồi `sh pages.sh`, `sh label.sh` (Git Bash; container dev api và `ai-vietocr` đang bật). Đọc chữ lâu nhất, khoảng 20 giây mỗi trang; lần đầu 5 trang lỗi `fetch failed`, chạy lại là đọc nốt. Xem `out/view/`, `out/summary.txt`.
