# Đường kẻ bảng (grid mask)

## Làm gì

Tìm vì sao grid mask của app (bản 9) sót đường kẻ có thật trên giấy, và thử cách sửa. Mask sót kẻ thì không tìm ra bảng, cột, header, nên nhãn minh chứng sai.

Không tự nối, tự vẽ thêm kẻ: chỉ nhận ra kẻ có thật. Bản mới nhất (bản 12 alpha) đã vào app; các tệp nháp ở đây thay vào code app của commit `a381def`, muốn chạy lại thì checkout commit đó.

Các bước tạo mask (`api/src/ocr/clean/erase-table-lines/`): 1 tách mực, đo cỡ chữ · 2 tìm vệt thẳng · 3 tìm vùng chữ · 4 ghép vệt thành thanh · 5 chọn đoạn là cạnh ô · 6 vẽ mask.

| Tệp | Là gì |
|---|---|
| [run.sh](run.sh) | chạy một tệp trong container, không gọi OCR |
| [trace.mts](trace.mts), [trace_view.py](trace_view.py) | xem kẻ rớt ở bước nào |
| [letters.mts](letters.mts), [letter_size.py](letter_size.py) | so các cách đo cỡ chữ |
| [masks.mts](masks.mts), [compare.py](compare.py) | tạo mask với cỡ chữ mới, ghép ảnh gốc, mask trước, mask sau |
| [draft/](draft/) | bản nháp cách tìm kẻ mới (mục 4): các tệp thay cho tệp cùng tên của app khi chạy với `DRAFT=1`; `letter-size.txt`, `smooth-dots.txt` (mục 7) là tệp mới |
| [grid.mts](grid.mts), [score.py](score.py) | tạo mask app và mask bản nháp, chấm theo nhãn |
| [clean-pages.mts](clean-pages.mts) | làm sạch ảnh bằng bản nháp, để đọc OCR (mục 5) |
| [view.py](view.py), [segments.py](segments.py) | xem mask hai bên; cắt cảnh các khúc kẻ chạm chữ |
| [page.mts](page.mts) | mở ảnh như app, dùng chung |

## So sánh gì

- Kẻ rớt ở bước nào, trên 11 ảnh hỏng.
- Bốn cách đo cỡ chữ, trên 177 ảnh có đáp án. Mốc là chiều cao khung chữ app đã tách (chỉ gần đúng, không phải đo tay).
- Mask trước và sau khi đổi cách đo cỡ chữ, xem bằng mắt.
- Mask của app và của bản nháp (mục 4) trên 177 ảnh, chấm theo nhãn.

## Kết quả

### 1. Kẻ rớt ở bước nào (30/12/2026)

11 ảnh chọn trong số ảnh hỏng, không phải bốc ngẫu nhiên. Bước 2 bắt được kẻ chính ở 10 / 11 ảnh; phần lớn rớt ở bước 5.

| Ảnh | Bước 2 | Hỏng ở đâu |
|---|---|---|
| `VLB2LU260168(3)` | được | bước 5: ba lượt lệch nhịp, mất cả header |
| tờ mẫu Trường Đại học Nha Trang | được | bước 4: hai kẻ dọc sát nhau (cách khoảng 13 px) bị gộp làm một, tim rơi vào khe trắng nên bị bỏ; OCR đọc hai vạch thành `11` |
| `CQB2LU260557`, `CQB2LU260750(3)` | được | bước 5: bảng chỉ có kẻ ngang, không có chỗ cắt với kẻ dọc |
| `CQB2LU260669`, `CQB2LU260643(1)`, `CQB2LU260560` | được | bước 5: kẻ đứt nét dày bị chê không đều |
| `CQB2LU260679` | được | bước 5: mất kẻ ở header bảng trái, chưa rõ lí do |
| `CQB2LU260626`, `CQB2LU260704(1)` | được | mask gần đủ, sai ở phần tìm bảng, header phía sau |
| `CQB2LU260615` | rớt | kẻ đứt nét thưa (gạch dài, gạch ngắn xen nhau) |

**Ba lượt lệch nhịp**: kẻ ngang và kẻ dọc phải làm chứng cho nhau, nhưng mỗi bên lại nhìn kết quả lượt trước của bên kia. Kẻ dọc ngắn ở header được giữ ở lượt 1, kẻ ngang được giữ ở lượt 2, tới lượt 3 thì cả hai rớt. Thử cho kẻ dọc nhìn kẻ ngang mới nhất trong cùng lượt: giữ được header, chạy 6 lượt vẫn ổn định. Mới thử trên đúng ảnh này, bằng bản nháp, không giữ code.

### 2. Đo cỡ chữ (30/12/2026)

App lấy cụm mực đứng giữa làm cỡ chữ. Ảnh nhiều vụn (gạch của kẻ đứt, hạt, hoa văn) thì vụn đông hơn chữ nên cỡ đo ra quá nhỏ, vd 10 px thay vì 27 px.

| Cách đo | Lệch quá 25% | Lệch quá 40% |
|---|---|---|
| Đang dùng: cụm đứng giữa | 35 / 177 ảnh | 18 |
| Bỏ cụm đặc (mực từ 70% khung) | 30 | 15 |
| Cỡ tạm theo lượng mực, rồi cụm đứng giữa trong 0,4–2 lần cỡ tạm | 12 | 5 |
| **Cả hai** | **12** | **2** |

### 3. Mask khi đổi cách đo cỡ chữ (30/12/2026)

Tạo lại mask cho 58 ảnh có cỡ chữ đổi trên 12%, xem bằng mắt 12 ảnh thay đổi nhiều:

- Kẻ đứt dày (3 ảnh): vẫn hỏng. Bớt kẻ giả, nhưng các hàng kẻ đứt vẫn mất.
- Ảnh không có bảng (vân gỗ, hoa văn, bìa): bớt kẻ giả ở phần lớn; có ảnh viền tờ giấy lại bị nhận thành khung.
- Bảng đang khá tốt: vài ảnh mất thêm kẻ thật ở mép hoặc mấy hàng đầu, vd `CQB2LU260704`.

**Kết luận: đổi cách đo có thể đóng góp tích cực, nhưng riêng nó chưa có lợi rõ, chưa đưa vào app.** Cỡ chữ đúng hơn và bớt kẻ giả, nhưng chưa cứu được bảng nào. Các mức ở bước 5 đang chỉnh theo cách đo cũ, nên sửa bước 5 xong thì chấm lại hai bản, có và không đổi cỡ chữ, bản nào hơn thì lấy.

### 4. Bản nháp cách tìm kẻ mới (30/12/2026)

Mọi khoảng cách tính theo cỡ chữ của chính ảnh đó.

| Bước | Bản nháp làm gì |
|---|---|
| 1 | Đo cỡ chữ cách mới (mục 2) chỉ để tìm kẻ. Lúc phóng ảnh vẫn đo cách của app: đo cách mới ở đó làm 110 / 546 ảnh ra cỡ khác, có ảnh bị thu còn 369×780 nên không đọc được (mục 5) |
| 2, 3 | Vùng chữ chỉ trừ vệt dài; vệt ngắn chưa chắc là kẻ nên không trừ |
| 4 | Đo, kiểm, nối rồi đo lại. Chỉ nối hai đoạn nối đuôi, thẳng hàng, giống nhau, hở không quá 1,5 chữ, chỗ hở không đè chữ |
| 5 | Làm lại, xem dưới |

**Bước 5:**

1. Bỏ nét chữ (kẻ ngắn nằm quá nửa trên chữ) và gạch chân.
2. Chọn kẻ của bảng. Kẻ ngang dài đạt một trong bốn: thẳng hai đầu với ít nhất 2 kẻ ngang khác; cùng một kẻ ngang khác bị ít nhất 3 kẻ dọc cắt qua; chạm ít nhất 2 kẻ dọc của bảng; cách đều các kẻ sát nó. Kẻ dọc dài phải chạm ít nhất 2 kẻ ngang của bảng. Kẻ ngắn phải chạm kẻ của bảng ở cả hai đầu. Chạm: cách không quá 1/4 chữ.
3. Bỏ kẻ dọc lạc loài: chỉ dài một hàng trong bảng nhiều hàng, không có kẻ dọc nào cùng hàng hay cùng cột.
4. Gọt cho vuông: phần từ chỗ cắt đầu tới chỗ cắt cuối là chắc chắn; phần thò ra chỉ giữ khi các kẻ cùng nhóm cũng thò như vậy, hoặc kẻ chạy tới mép ảnh.
5. Kẻ chạm nét chữ: xét từng khúc, từ chỗ cắt này tới chỗ cắt kế. Chỗ hở trên khúc không có mực kẻ thì xóa cả khúc, có thì giữ cả khúc. Bản 11 hỏi thêm vùng chữ đã loang, xem mục 6.

**Kết quả so với app**, 170 ảnh có ô bảng trong nhãn:

| | |
|---|---|
| Ảnh tốt hơn / kém hơn / như nhau | **30 / 6 / 134** |
| Chỗ ngăn giữa hai ô: chỉ bản nháp có | 2.376 |
| Chỗ ngăn giữa hai ô: chỉ app có | 173 |
| Ô bị kẻ cắt qua chữ, trên 29.411 ô | app 1.259, bản nháp **1.426** |

Tốt hơn, kém hơn: lệch từ 6 chỗ ngăn trở lên.

- Lợi nhiều nhất ở bảng kẻ đứt và bảng chỉ có kẻ ngang: `CQB2LU260669`, `CQB2LU260629(1)`, `CQB2LU260557`, `CQB2LU260599`, `CQB2LU260750(3)`, `CQB2LU260560`.
- Luật 3 kẻ dọc cứu bảng chỉ có khung và kẻ dưới header (`CQB2LU260709(1)`, trước đó mất cả bảng); khung con mộc chỉ có 2 kẻ dọc nên không lọt.
- Luật xóa khúc: xóa 84 khúc, xem hết từng khúc thì 82 đúng (đa số là hàng gộp ô như "Học kỳ 2"), 2 nhầm kẻ thật ở ảnh nghiêng (`CQB2LU260597`, `TXB2LU260437(1)`).

**Đã thử và bỏ:** khoét khỏi mask đúng những mẩu nằm trên vùng chữ. Kẻ thật bị lỗ chỗ, vì vùng chữ loang qua kẻ nằm giữa hai dòng sát nhau: số ảnh kém hơn app tăng từ 6 lên 12.

**Còn hỏng:**

- Ảnh cong, nghiêng nhiều: `CQB2LU260574(2)`, `CQB2LU260574(4)`, `TXB2LU260437(1)`.
- Vân gỗ, vải, hoa văn bị nhận thành kẻ: `CQB2LU260704`, `CQB2LU260538`, `CQB2LU260552`.
- Hai bảng cạnh nhau, khe dưới 1,5 chữ thì bị nối qua khe; khe không có chữ nên chấp nhận.

Các số ở mục này đo lúc bản nháp còn phóng ảnh theo cỡ chữ mới, và bằng `score.py` còn lỗi xoay ảnh chụp ngang (mục 6); chưa đo lại.

### 5. Đọc OCR bằng bản nháp (bản 10), so với app (bản 9) (30/12/2026)

546 ảnh, 177 ảnh có đáp án. "Phóng mới": phóng ảnh theo cỡ chữ mới. "Chốt": phóng ảnh như app, chỉ tìm kẻ theo cỡ chữ mới.

| | Bản 9 | Bản 10, phóng mới | **Bản 10, chốt** |
|---|---|---|---|
| Tìm đúng khung (177 ảnh) | 95,7 | 95,7 | 95,7 |
| Khung + chữ đúng | 87,8 | 87,9 | 87,9 |
| Đúng cả nhãn | 65,9 | 67,5 | **67,5** |
| Độ tự tin (546 ảnh) | 81,0 | 80,6 | **81,1** |
| Từ đúng cấu tạo | 91,5 | 90,9 | **91,6** |
| Độ phủ chữ | 95,2 | 94,9 | **95,3** |
| Ảnh đạt ngưỡng 60 / 65 / 65 | 515 | 510 | **515** |

- Đúng cả nhãn, bản chốt so với bản 9: 32 ảnh tốt hơn, 44 kém hơn. Mức tăng 1,6 nhờ ít ảnh tăng mạnh (`CQB2LU260538(1)`, `CQB2LU260669`, `CQB2LU260626`, `CQB2LU260599`); chọn lại ngẫu nhiên các ảnh (đo ở bản phóng mới) thì khoảng 95% là từ −2,2 tới +5,6, nên chưa chắc.
- Phóng như app: lưới 82 / 110 ảnh gần như không đổi, `TXB2LU260570` (nộp trùng ở `VLB2LU260194`) đọc lại được. Mất `TXB2LU260451(1)`: độ tự tin 72 về lại 30 như bản 9.
- Header hai bảng cạnh nhau (`CQB2LU260679`, `CQB2LU260564`): khe giữa hai bảng thành một ô cao suốt bảng, `findHeaderBottom` tưởng cả bảng là header nên bỏ nhãn. Thử không lấy ô như vậy để đo header (`photo-quality/relabel.mts`, trên bản phóng mới): 67,5 lên **68,8**, 3 ảnh tốt hơn, không ảnh nào kém.
- Còn chữ header bị nhận thành kẻ dọc: `CQB2LU260707`.

**Kết luận: chọn bản 10 (bản chốt).** Đọc chữ giữ được, lưới tốt hơn, nhãn nhích lên. Chưa đưa vào app.

### 6. Bản 11: bước 5 xóa thêm kẻ giả đè chữ (31/12/2026)

Bản 11 = bản 10 chốt (mục 5), chỉ khác bước 5. Bản 10 nằm ở commit `44df813`.

`TXB2LU260482`: hai kẻ dọc giả xuyên qua "Kết quả học tập" mà bước 5 không xóa. Bước 3 đã xóa mất nét chữ nằm ngay trên vệt kẻ, nên bước 5 nhìn sát kẻ không thấy chữ nào.

Giờ mỗi khúc kẻ được hỏi hai cách, một cách bảo xóa là xóa:

| | Cách cũ (bản 10) | Cách thêm (bản 11) |
|---|---|---|
| Biết khúc chạm chữ nhờ | nét chữ sát kẻ | nét chữ sát kẻ hoặc vùng chữ đã loang |
| Mực dưới 10% | xóa | xóa |
| Mực từ 10% tới nửa mức của cả đường | xóa | chỉ xóa khi kẻ cắt vào chữ (bên nhỏ từ 1/10 bề ngang chữ) |
| Nhiều mực hơn | giữ | giữ |

Kết quả trên 465 ảnh có nhãn (452 ảnh có bảng, 75.157 ô):

| | Bản 10 | Bản 11 |
|---|---|---|
| Ô bị kẻ cắt qua chữ (tính cả ô header) | 301 | **274** |
| Chỗ ngăn giữa hai ô | 119.019 | 119.008 |

- Không ảnh nào lệch từ 6 chỗ ngăn trở lên.
- Bản đầu của mục này ghi số sai (3.555 / 3.535 và 113.080 / 113.069). `score.py` khi đó xoay nhầm mask của 39 ảnh chụp ngang, và tính cả ô khoanh rộng chạm vào kẻ thật là bị đè. Đã sửa cả hai.
- Xóa thêm 134 khúc trên 60 ảnh, xem hình từng khúc: khoảng 5 khúc là kẻ thật bị xóa nhầm (`TXB2LU260409`, `TXB2LU260409(1)`, `TXB2LU260428_Bang_diem_2`, `CQB2LU260704`, `TXB2LU260393`), phần lớn do kẻ máy vẽ lệch sang bên kẻ thật nên đo ra giấy trắng.
- Mức 10% và 1/10 chọn trên chính các khúc này. Không đọc OCR riêng cho bản 11; bản 12 (mục 7) đã gồm nó.

**Đã thử và bỏ:**

- Chỉ hỏi vùng chữ đã loang: khoảng 32 khúc cách cũ đã xóa lại hiện ra, đa số là kẻ giả.
- Xóa hết khúc dưới nửa mức mực, không hỏi kẻ có cắt chữ: xóa 159 khúc, khoảng 10 khúc là kẻ thật.
- Bỏ lấp chỗ hở ở bước 2: mất nhiều kẻ chấm có thật.

**Còn hỏng:** header in nền xám bằng chấm li ti (`TXB2LU260356`): hàng chấm bị nhận thành kẻ ngang xuyên qua chữ. Bước 5 so mực từng khúc với chính đường đó, mà cả đường đều là chấm, nên khúc nào cũng được giữ. Bản 12 sửa chỗ này.

### 7. Bản 12: làm mịn nền chấm, xét chỗ hở của kẻ dọc (31/12/2026)

Bản 12 = bản 11 thêm hai việc. Các tệp trong `draft/` giờ là bản 12; bản 11 là commit ngay trước.

**Làm mịn nền chấm** (`smooth-dots.txt`), làm trước cả 5 bước, chỉ trên bản sao dùng để tìm kẻ. Ảnh gốc và ảnh đưa đi đọc chữ giữ nguyên.

1. Tìm vùng chấm rải kín: header in nền xám bằng chấm li ti, vân vải, vân giấy. Một hàng kẻ chấm đứng riêng không lọt vào.
2. Trong vùng đó chỉ giữ nét dài từ 0,35 cỡ chữ (chữ, đường kẻ), còn lại đưa về màu nền trơn.

**Xét chỗ hở ở bước 5**, chỉ cho kẻ dọc. Khúc bị chữ phủ gần kín thì không còn chỗ trống để đo mực, trước đây luôn được giữ. Giờ khúc nào có chỗ trắng dài hơn 1,5 lần chỗ hở thường gặp của chính đường đó, và hơn 0,15 chữ, thì xóa. Kẻ giả xuyên qua chữ "Điểm" ở header `TXB2LU260393` mất nhờ luật này.

**Đường kẻ**, 465 ảnh có nhãn (452 ảnh có bảng, 75.157 ô):

| | Bản 10 | Bản 11 | Bản 12 |
|---|---|---|---|
| Ô bị kẻ cắt qua chữ (tính cả ô header) | 301 | 274 | **250** |
| Chỗ ngăn giữa hai ô | 119.019 | 119.008 | **119.057** |

So với bản 10: 3 ảnh hơn từ 6 chỗ ngăn trở lên, không ảnh nào kém như vậy.

**Đọc OCR**, chấm cả hai bản trên 465 nhãn (mục 5 chỉ có 177 nhãn nên số bản 10 khác đi):

| | Bản 10 | Bản 12 |
|---|---|---|
| Tìm đúng khung (465 ảnh) | 96,5 | 96,5 |
| Khung + chữ đúng | 87,4 | 87,5 |
| Đúng cả nhãn | 67,6 | **69,3** |
| Độ tự tin (546 ảnh) | 81,1 | 81,1 |
| Từ đúng cấu tạo | 91,6 | 91,6 |
| Độ phủ chữ | 95,3 | 95,3 |
| Ảnh đạt ngưỡng 60 / 65 / 65 | 515 | 515 |

- 366 / 546 ảnh ra lưới và ảnh sạch y hệt bản 10 nên dùng lại kết quả đọc cũ, chỉ đọc lại 180 ảnh.
- Đúng cả nhãn: 30 ảnh tốt hơn, 10 kém hơn, còn lại như cũ. Chọn lại ngẫu nhiên các ảnh thì khoảng 95% mức tăng là từ +0,7 tới +2,9. Tăng nhiều nhất: `CQB2LU260564`, `TXB2LU260356`, `TXB2LU260545`, `VLB2LU260231`, `TXB2LU260482`. Kém nhất: `CQB2LU260810`, `CQB2LU260794`, chưa xem vì sao.
- Các mức của hai luật chọn trên chính bộ ảnh này. Đổi 0,35 thành 0,25 hay 0,5 (thử 70 ảnh) thì điểm gần như không đổi.

**Đã thử và bỏ:**

- Xét chỗ hở cho cả kẻ ngang: xóa nhầm kẻ thật nhiều hơn xóa đúng.
- Chừa hàng chấm đơn trong vùng nền chấm: vân gỗ lại lọt thành kẻ.

**Còn hỏng:**

- Hình chìm, con dấu đè lên bảng: `TXB2LU260507` (36 ô bị cắt), `CQB2LU260704` (19), `TXB2LU260412` (18).
- Kẻ chấm có thật nằm sát nền chấm bị mất: `TXB2LU260393`; mất khung thật ở đầu trang: `TXB2LU260401`.
- Thêm vài ô bị cắt: `TXB2LU260403`, `TXB2LU260527`. Vân gỗ dài vẫn còn: `CQB2LU260704(1)`.

**Kết luận: chọn bản 12.** Chưa đưa vào app.

### 8. Bản 12 alpha: đổi cách xoay trang ngược đầu (01/01/2027)

**Bản 12 alpha = bản 12, chỉ đổi cách xoay.** Đường kẻ giữ nguyên.

| | Bản 12 | Bản 12 alpha |
|---|---|---|
| Trang nằm ngang | xoay cả trang 90° | như cũ |
| Trang ngược đầu | lật riêng từng ô đọc yếu 180° | đọc thử 8 ô hai chiều, ngược thì xoay cả trang 180° |
| Khung + chữ đúng, 9 ảnh ngược đầu | 32,6 | **94,4** |
| Khung + chữ đúng, 40 ảnh thường | 92,6 | **93,2** |
| Khung + chữ đúng, 465 ảnh | 87,2 | **89,5** |
| Độ tự tin (546 ảnh) | 80,7 | **80,9** |
| Từ đúng cấu tạo | 91,4 | **92,2** |
| Độ phủ chữ | **95,3** | 94,4 |
| Ảnh đạt ngưỡng 60 / 65 / 65 | 516 | 517 |
| Tách + đọc một ảnh | **10,9 giây** | 11,6 giây |

Cách đo, cách chọn chiều: [photo-quality](../photo-quality/README.md) mục 8.

Số bản chỉ nói về chất lượng chữ đọc được (kẻ, tách ô, xoay, OCR). Tìm header, nối bảng là phần **nhãn**, làm riêng, không tính vào số bản: [photo-quality](../photo-quality/README.md) mục 5, 6.

**Kết luận: chọn bản 12 alpha.** Chưa đưa vào app.

### 9. Header tô nền và bảng quá ngắn (02/01/2027)

Chạy bản 12 trên cả 546 ảnh, tìm ảnh mất đường kẻ.

**Header tô nền** (46 trong 401 ảnh có header): tìm được 79% vạch ngăn cột ở header (251 / 317), header không tô là 90% (2.579 / 2.865). Nền chấm xám đã sửa ở mục 7; còn lại là nền đặc, vạch trắng trên nền xám. Thử tẩy trắng nền thì ảnh hỏng tìm lại được kẻ, nhưng ảnh tốt mất kẻ mờ. **Không dùng.**

**Bảng quá ngắn** (1 tới 2 hàng dữ liệu): 4 ảnh mất hết đường kẻ. Bước chọn lưới chỉ đếm kẻ dọc dài từ 6 lần cỡ chữ; bảng ngắn thì kẻ dọc nào cũng ngắn hơn. Thử cho đếm cả kẻ dọc ngắn (`isFrame` trong `rule-grid.ts`), trên bản chép:

| | |
|---|---|
| Ảnh đổi lưới | 20 / 546 |
| Xem bằng mắt | 15 tốt hơn, 1 lẫn lộn, 4 thêm kẻ giả |
| Vạch ngăn ô, 16 ảnh có đáp án | thêm đúng 97, mất 9 |

Đọc OCR lại 20 ảnh đó, kèm các trang chung tập (43 ảnh, 6.971 ô có nhãn):

| | Bản 12 alpha | Đếm cả kẻ ngắn |
|---|---|---|
| Đúng chữ | 85,8 | 86,4 |
| Đúng chữ, chỉ ô header | 54,4 | 61,6 |
| Đúng cả chữ và nhãn | **4.262** | 4.254 |
| Ảnh được nhận / bị loại | như nhau | như nhau |

Lưới tốt hơn nhưng nhãn không hơn: thêm kẻ thì vài ảnh đoán lại header sai (một ảnh từ 143 còn 43 / 262 ô đúng), bù hết phần được.

**Kết luận: chưa dùng.** Thử lại khi bước tìm header (`header-by-layout.ts`) tốt hơn.

### Giới hạn

- Các mức 70%, 0,4 và 2 chọn trên chính 177 ảnh này, chưa thử trên phần còn lại của 546 ảnh.
- Mục 3 mới xem bằng mắt, chưa chấm. Mục 4 chấm chỗ ngăn giữa các ô, nhãn minh chứng chấm ở mục 5.
- Các luật và mức ở mục 4 cũng chỉnh trên chính 177 ảnh này.

### Tiếp theo

Đã vào app cùng phần nhãn: [photo-quality](../photo-quality/README.md), mục 13.

## Chạy lại

Cần container dev api đã tạo (đang tắt cũng được) và image `ai-vietocr:cpu`; không cần dịch vụ OCR đang bật.

```sh
export IMAGES=D:/... LABELS=D:/... PAGES=D:/... MASKS=D:/...   # bỏ trống thì lấy ở chỗ ghi trong run.sh
sh run.sh letters.mts && sh run.sh letter_size.py              # khoảng 40 giây
sh run.sh masks.mts && sh run.sh compare.py                    # khoảng 1 phút
ONLY="260168(3),260669" sh run.sh trace.mts && sh run.sh trace_view.py

DRAFT=1 OUT=D:/.../out/grid sh run.sh grid.mts                 # app và bản nháp, khoảng 4 phút; WAYS=draft: chỉ bản nháp, khoảng 3 phút
DRAFT=1 OUT=D:/.../clean sh run.sh clean-pages.mts            # ảnh sạch, lưới bản 12 cho 546 ảnh, khoảng 10 phút
# Đọc OCR và chấm: sang ../photo-quality, CLEAN=D:/.../clean sh run.sh read-clean.mts (xem README ở đó)
python score.py "$LABELS" D:/.../out/grid                      # khoảng 10 giây
docker run --rm -v D:/.../out/grid:/d -v D:/.../table-grid:/c:ro --entrypoint python ai-vietocr:cpu /c/segments.py /d over xoa   # view.py gọi giống vậy
```
