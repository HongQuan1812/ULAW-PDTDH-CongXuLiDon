# Đọc chữ bằng VietOCR

Code thử, **chưa nối vào app**.

## Làm gì

Thử VietOCR thay Tesseract đọc chữ trong bảng điểm. VietOCR chỉ đọc mỗi lần một dòng, nên phải **tách hàng** trước (chia ảnh thành hàng, hàng thành cụm chữ) rồi mới đọc.

## So sánh gì

1. **Máy đọc** (25/12/2026): Tesseract (app đang dùng) / VietOCR bản nhanh `vgg_seq2seq` / bản nặng `vgg_transformer`, trên cùng ảnh sạch, 17 bảng điểm có đáp án (266 khung tên môn, 106 ô điểm, 87 khung cả dòng, 77 khung bốn dòng). Thêm: có cần tiền xử lí ảnh không.
2. **Cách tách hàng** (27/12/2026): `split_rows` (dò lại nét chữ trên ảnh) / `split_mask` (dùng mặt nạ vùng chữ, đường kẻ của bộ lọc cạnh), trên cả 546 ảnh [VB2 2026 Đợt 1](../samples/vb2-2026-batch1-transcripts/), không có đáp án nên chấm bằng ba số đo của app, perplexity (chữ có giống tiếng Việt thật không), thời gian. Đọc chữ và chấm perplexity **qua dịch vụ** `ai-vietocr` (CPU), `ai-perplexity` (GPU) của ai-service, đúng lớp RAM: script ở đây không tự nạp model.
3. **Tách hàng kiểu cắt**: cách thứ ba, cắt ngang / dọc thay vì gom; bản 1 trên vết chữ, bản 2 trên vết mực, bản 3 trên vết mực và cắt lặp, bản 4 lọc vết bằng `find_letters` của `split_rows` (đo cỡ chữ từng ảnh) và cắt cả ở chỗ mực thưa (mục [Tách hàng kiểu cắt](#tách-hàng-kiểu-cắt)), so với `split_rows`, `split_mask` như mục 2.
4. **Bản 5: bỏ đổi cỡ ảnh**: cách cắt của bản 4 trên ảnh sạch làm từ ảnh giữ nguyên cỡ (không đổi cỡ cho chữ về 32 px), so với bản 4 (mục [Bản 5](#bản-5-bỏ-đổi-cỡ-ảnh)).
5. **Bản 6: ô nhiều dòng tách lại bằng `split_rows`**: bản 4, ô nào cao hơn 110 px thì cắt ô đó từ ảnh sạch, `split_rows` tách thành hàng và cụm, so với bản 4 và `rows` (mục [Bản 6](#bản-6-ô-nhiều-dòng-tách-lại-bằng-split_rows)).
6. **Bản 7: cỡ chữ theo mảnh, vết quá to cắt riêng**: bản 4, khe dọc theo cỡ chữ của mảnh; vết bị bỏ vì quá to cắt riêng theo cỡ của chúng; so với bản 4 (mục [Bản 7](#bản-7-cỡ-chữ-theo-mảnh-vết-quá-to-cắt-riêng)).

## Tên gọi

| Tên | Là gì | Có ở bước nào |
|---|---|---|
| **Vết chữ** | các điểm ảnh vụn mà bước xóa kẻ coi là nét chữ, để không xóa nhầm (`findLetterZones` của app; tệp `letters/` của `clean_pages.mts`) | xóa kẻ (app, giữ nguyên) |
| **Mặt nạ kẻ** | đường kẻ bảng đã xóa (tệp `grid/`) | xóa kẻ (app, giữ nguyên) |
| **Vết mực** | các điểm tối liền nhau trên ảnh sạch (sau khi xóa kẻ), thường mỗi chữ cái một vết; cách lấy của `split_rows` | tách hàng |
| **Mặt nạ chữ** | các **hình chữ nhật** che lên vùng chữ, mỗi hình là một ô đưa VietOCR đọc | tách hàng |

Lúc xóa kẻ **chưa có mặt nạ chữ**. Vết chữ không phải mặt nạ chữ: chỉ là thông tin để biết chỗ nào có chữ.

Vết chữ chỉ dùng ở bước xóa kẻ (lúc đó kẻ còn trên ảnh, chữ chạm kẻ dính với kẻ thành một vết mực lớn, nên phải nhận nét chữ kiểu vụn). Bước tách hàng dùng **vết mực** (bản 2), không dùng vết chữ.

## Tách hàng kiểu cắt

Thay đổi chỉ ở bước tách hàng; bước xóa kẻ của app giữ nguyên (đang tốt).

### Bản 4

Xem tận mắt 20 trang ngẫu nhiên của bản 3 (27/12/2026) thấy hai lỗi chính:

- **Khung to**: chỉ cắt được ở dòng không có vết nào; dòng nghiêng, hai dòng chạm nhau, con dấu đè chữ kí, đoạn văn dày thì không có dòng như vậy → cả khối thành một ô, VietOCR không đọc ra chữ (vd `CQB2LU260809(1)` cả đoạn văn một ô; ngày tháng + "HIỆU TRƯỞNG" + con dấu một ô ở `TXB2LU260510`, `CQB2LU260629(1)`, `TXB2LU260364(1)`).
- **Mất chữ giữa từ** ("infor|ation", "Political c|nics"): cỡ chữ cố định 32 px, các chữ thường dính nhau ("rma" cao 14 px, rộng 45 px) không giống chữ (cao < 17,6 px) mà cũng không phải vết nhỏ (rộng ≥ 32 px) → bị bỏ, để lại khe. `split_rows` không mất vì đo cỡ chữ trên từng ảnh.

Bản 4 đổi hai chỗ, còn lại như bản 3:

1. **Lọc vết bằng `find_letters` của `split_rows`** (dùng lại code, không viết luật riêng): đo cỡ chữ trên từng ảnh (trung vị chiều cao vết), giữ vết theo `is_letter`. Mọi ngưỡng tính theo cỡ chữ đo được (gọi là L) thay cho 32 px.
2. **Cắt ngang ở chỗ mực thưa** khi không còn khe trống: dòng chữ chạm nhau vẫn có chỗ ít mực hơn hẳn hai dòng bên cạnh.

```
Vào: ảnh sạch, mặt nạ kẻ

1. Vết mực: tô trắng phần kẻ (kẻ nới 2 px) trên ảnh sạch, chạy find_letters của split_rows
   → cỡ chữ L và các vết giữ lại (cao 0,55–2,2 L, rộng ≤ 6 L, mực ≥ 8% khung bao,
     không phải nét dọc mảnh, không phải vết thấp chạm mép trên / dưới)
2. Vùng ban đầu: như bản 3
3. Cắt lặp, mỗi vùng là mảnh đầu tiên; với mỗi mảnh:
   a. thu về khung từ vết đầu tới vết cuối của mảnh
   b. cắt ngang ở khe trống; dải mỏng hơn 0,5 L nhập vào dải bên cạnh (như bản 3) → mỗi mảnh làm lại từ a
   c. không được thì cắt dọc ở khe trống rộng ≥ 1,6 L → mỗi mảnh làm lại từ a
   d. không được thì cắt ngang ở chỗ mực thưa:
      - đếm số điểm vết trên từng dòng điểm ảnh của mảnh, làm mượt 3 dòng
      - dòng là chỗ thưa nếu: là đáy (ít nhất trong khoảng ± 0,5 L);
        số mực ≤ 25% đỉnh thấp hơn trong hai đỉnh (nhiều nhất trong 1 L phía trên, 1 L phía dưới);
        hai phần cắt ra đều cao ≥ 0,55 L
      - cắt ở mọi chỗ thưa → mỗi mảnh làm lại từ a
   e. không cắt được nữa → mảnh là một ô
4. Mỗi ô chừa viền 0,5 L hai bên, 0,45 L trên dưới (như split_rows) → mặt nạ chữ
```

```
số điểm vết theo dòng:
dòng chữ 1   ████████████   ← đỉnh
             ██             ← đuôi chữ dòng trên chạm đầu chữ dòng dưới: thưa → cắt
dòng chữ 2   ████████████   ← đỉnh
```

- Chỗ thưa chỉ xét **sau** khe trống: mảnh cắt được theo khe thì cắt theo khe như bản 3, không đổi.
- Chỉ cắt ngang ở chỗ thưa, cắt dọc vẫn cần khe trống: trong một dòng, các chữ chạm nhau thưa ở giữa, cắt dọc chỗ thưa dễ chặt đôi từ.
- Số 25% chọn thử; xem kết quả rồi chỉnh.
- Khe dọc so với 1,6 L không làm tròn (như `split_rows`: khe < 1,6 L thì nối); bản 1–3 giữ 51 px để chạy lại ra đúng kết quả đã ghi.
- Dấu bị `is_letter` bỏ (thấp hơn 0,55 L) nên không thành dải riêng; viền trên dưới đủ chứa dấu (như `split_rows`).

### Bản 9: bản 8, nhận trang dọc rồi xoay

Bản 8 cắt trang nằm nguyên hướng; trang chụp ngang thì chữ nằm dọc, bị cắt thành từng chữ cái, VietOCR đọc ra rác.

```
Bước A: trang nằm dọc hay ngang (chưa xoay)
   cắt thử như bản 8 ở hướng gốc và xoay trái 90°, đếm phần ô chứa ≥ 3 vết (ô chứa cả từ)
   hướng xoay hơn hướng gốc ≥ 0,05 → trang dọc
Bước B: xoay
   trang dọc → xoay trái 90° → cắt như bản 8 → đọc;   trang ngang → cắt như bản 8 → đọc
   ô tự tin ≥ 0,5 → giữ
   không → xoay ô 180°, đọc lại → tự tin ≥ 0,5 → giữ bản lật;  không → giữ bản nào tự tin cao hơn
```

- Hướng chữ nằm ngang có nhiều ô chứa cả từ; hướng sai thì chữ rời nhau, thành nhiều ô 1 vết. Hình dáng ô không dùng được: chữ cái nằm nghiêng cũng rộng hơn cao.
- Xoay trái mà sai chiều (trang nghiêng qua phải) thì chữ lộn ngược, ô đọc ra rác, xoay ô 180° là đúng chiều. Trang ngang lộn ngược cũng vậy.
- Thử bước A trên 546 trang: 44 trang dọc với chênh > 0; xem tận mắt, 43 trang dọc thật, 1 trang đứng nhận nhầm (chênh 0,03, dưới ngưỡng 0,05); sót `TXB2LU260559` (nền gỗ nhiều vết rác).
- Ô lưu toạ độ trên trang gốc (ô của trang xoay đổi về trang gốc), thêm `turn`: 0 / 180 (ô lật), trang có `turned`: true nếu trang dọc.
- `read_cut.py` với `VERSION=9`, trên `out/clean/`, khóa `cut_turn`.

### Bản 8: chỉ cắt dọc theo L mảnh, khe 1,8 L

Bản 7:

```
find_letters với L nhỏ (L cả trang) → giữ vết mực giống chữ                        → lượt 1
                                    → vết quá to (> 2,2 L nhỏ): đo L to,
                                      is_letter theo L to → giữ                     → lượt 2
mỗi lượt: mỗi vùng là một mảnh, lặp:
     L của mảnh = trung vị chiều cao các vết trong mảnh
     cắt ngang được? (dải < 0,5 × L của mảnh thì nhập) → mảnh mới
     không → cắt dọc được? (khe ≥ 1,6 × L của mảnh) → mảnh mới
     không → chỗ mực thưa? (theo L của mảnh) → mảnh mới
     không → mảnh xong
→ gộp mảnh của hai lượt → đưa VietOCR đọc
```

Bản 8:

```
find_letters với L nhỏ (L cả trang) → giữ vết mực giống chữ                        → lượt 1
                                    → vết quá to (> 2,2 L nhỏ): đo L to,
                                      is_letter theo L to → giữ                     → lượt 2
mỗi lượt: mỗi vùng là một mảnh, lặp:
     L của mảnh = trung vị chiều cao các vết trong mảnh
     cắt ngang được? (dải < 0,5 × L của lượt thì nhập) → mảnh mới                  ← SỬA
     không → cắt dọc được? (khe ≥ 1,8 × L của mảnh) → mảnh mới                     ← SỬA
     không → chỗ mực thưa? (theo L của lượt) → mảnh mới                            ← SỬA
     không → mảnh xong
→ gộp mảnh của hai lượt → đưa VietOCR đọc
```

- `read_cut.py` với `VERSION=8`, trên `out/clean/`, khóa `cut_local_x`.

### Bản 7: cỡ chữ theo mảnh, vết quá to cắt riêng

Bản 4 dùng một L cho cả trang (trung vị, theo chữ nhỏ), nên chữ to hỏng hai kiểu: tiêu đề cao khoảng 2 L bị chặt từng chữ cái (khe giữa chữ cái ≥ 1,6 L, vd "OFFICIAL SCORE CERTIFICATE" ở `TOEIC_MAT_TRUOC_Copy`), chữ cao hơn 2,2 L bị `is_letter` bỏ (vd "BẢNG ĐIỂM" ở `TXB2LU260559`, cao 4,7–7 L).

Bản 4:

```
find_letters với L cả trang → giữ vết mực giống chữ
→ mỗi vùng là một mảnh, lặp:
     cắt ngang được? → mảnh mới
     không → cắt dọc được? (khe ≥ 1,6 × L cả trang) → mảnh mới
     không → chỗ mực thưa? → mảnh mới
     không → mảnh xong
→ đưa VietOCR đọc
```

Bản 7:

```
find_letters với L nhỏ (L cả trang) → giữ vết mực giống chữ                        → lượt 1
                                    → vết quá to (> 2,2 L nhỏ): đo L to,           ← THÊM 1
                                      is_letter theo L to → giữ                     → lượt 2
mỗi lượt: mỗi vùng là một mảnh, lặp:
     L của mảnh = trung vị chiều cao các vết trong mảnh                            ← THÊM 2
     cắt ngang được? (dải < 0,5 × L của mảnh thì nhập) → mảnh mới                  ← SỬA 2
     không → cắt dọc được? (khe ≥ 1,6 × L của mảnh) → mảnh mới                     ← SỬA 2
     không → chỗ mực thưa? (theo L của mảnh) → mảnh mới                            ← SỬA 2
     không → mảnh xong
→ gộp mảnh của hai lượt → đưa VietOCR đọc
```

- L nhỏ, L to chỉ dùng để tìm chữ lúc đầu (`is_letter`); phân mảnh chỉ cắt, không tìm chữ nữa.
- L của mảnh: đo lại trong mảnh, từ chiều cao các vết của lượt đó (vết bị cắt qua tính đủ chiều cao); mảnh dưới 5 vết thì dùng L của lượt (L nhỏ hoặc L to).
- L to: trung vị chiều cao các vết mực cao hơn 2,2 L nhỏ (rộng ≤ 4 lần cao, như cách đo L của `find_letters` nhưng không giới hạn 70 px). Trang không có vết quá to thì không có lượt 2.
- Viền mỗi ô: 0,5 / 0,45 lần L của lượt.
- `is_letter` tách ra thành hàm riêng trong `split_rows.py` để dùng với L khác, `find_letters` không đổi.
- `read_cut.py` với `VERSION=7`, trên `out/clean/`, khóa `cut_local`.

### Bản 6: ô nhiều dòng tách lại bằng split_rows

Bản 4 còn 0,72% ô cao hơn 110 px (`rows`: 0,33%): chỗ không có khe trống, cũng không có chỗ mực thưa. `split_rows` gom vết theo hàng nên không cần khe.

```
ảnh sạch (có đổi cỡ) → bản 4 → các ô đã chừa viền
                                 ├─ cao ≤ 110 px: giữ
                                 └─ cao > 110 px: cắt ô đó từ ảnh sạch → split_rows → hàng, cụm (đổi về tọa độ trang)
                       → xếp hàng lại cả trang (group_rows của bản 4) → VietOCR
```

- 110 px là ngưỡng "ô nhiều dòng" đang dùng để đo (khoảng 3,4 × 32 px, ảnh đã đổi cỡ); ô tách lại không xét lại lần nữa.
- `split_rows` tự đo cỡ chữ trong ô, tự chừa viền; không thấy chữ thì giữ nguyên ô.
- `read_cut.py` với `VERSION=6`, trên `out/clean/`, khóa `cut_split`.

### Bản 5: bỏ đổi cỡ ảnh

Bản 4 đã tự đo cỡ chữ trên từng ảnh, VietOCR tự co mỗi ô về cao 32 px; bước xóa kẻ cũng tự đo cỡ chữ. Vậy bước đổi cỡ cả trang cho chữ về 32 px có còn cần không?

```
bản 4 (cut_sparse):  ảnh gốc → xoay, xám → đổi cỡ (chữ ≈ 32 px) → làm sáng nền → xóa kẻ → khử nhiễu → bản 4 → VietOCR
bản 5 (cut_native):  ảnh gốc → xoay, xám ─────────────────────────→ làm sáng nền → xóa kẻ → khử nhiễu → bản 4 → VietOCR
```

- Chỉ bỏ bước đổi cỡ, kể cả giới hạn cạnh dài 4000 px; các bước khác giữ nguyên số (làm mờ nền 40, median 3, Gaussian 0,7).
- Ảnh sạch mới ở `out/clean-native/` (`clean_pages.mts` với `RESIZE=0`); `read_cut.py` với `VERSION=5` đọc trên thư mục đó, khóa `cut_native`; cách cắt giống hệt bản 4.
- Ba số đo của `cut_native` tính trên ảnh sạch không đổi cỡ (`measure_pages.mts` nhận thêm tên cách tách, gộp vào tệp số đo đã có).
- Ô nhiều dòng tính theo 3,4 lần cỡ chữ đo được của trang (ảnh đổi cỡ: 110 px).

### Bản 3

Cỡ chữ lấy cố định **32 px** (app đã đổi cỡ ảnh cho chữ về cỡ này), không đo lại. Vết mực như bản 2, và **cắt lặp**: mảnh nào cắt ra cũng là mảnh mới, cắt tiếp trong khung của chính nó đến khi không còn khe để cắt. Bản 1, 2 chỉ cắt ngang một lần rồi dọc một lần.

```
Vào: ảnh sạch, mặt nạ kẻ

1. Vết mực, lọc vết:
   - mực: điểm tối hơn ngưỡng Otsu (như split_rows); điểm mực liền nhau (8 hướng) là một vết;
     bỏ phần đè lên kẻ (kẻ nới 2 px)
   - giữ vết giống chữ (luật is_letter của split_rows, cỡ chữ 32): cao 18–70 px, rộng ≤ 192 px,
     mực chiếm ≥ 8% khung bao, không phải nét dọc mảnh (cao > 48 px mà rộng < 6 px)
   - giữ vết nhỏ (cao < 18 px VÀ rộng < 32 px) nằm gần vết chữ: khe ngang < 32 px VÀ khe dọc < 32 px
     giữa hai khung bao (dấu, dấu chấm, dấu -)
   - bỏ phần còn lại: vết to (con dấu, chữ kí, nền sần dính thành mảng), gạch dài, hạt nhiễu xa chữ
2. Vùng ban đầu: đường kẻ chia trang thành các vùng hình chữ nhật (ô bảng, phần ngoài bảng)
3. Cắt lặp, mỗi vùng là mảnh đầu tiên; với mỗi mảnh:
   a. thu về khung từ vết đầu tới vết cuối của mảnh (khe chỉ xét trong khung này, không xét cả vùng)
   b. cắt ngang: dòng điểm ảnh không có vết là khe → cắt ở các khe;
      dải mỏng hơn 16 px (thường là dấu) nhập vào dải có khe nhỏ hơn, hai khe bằng nhau thì nhập dải dưới;
      ra từ 2 mảnh → mỗi mảnh làm lại từ a
   c. không cắt ngang được thì cắt dọc: khe trống rộng ≥ 51 px (1,6 cỡ chữ) → cắt;
      ra từ 2 mảnh → mỗi mảnh làm lại từ a
   d. không cắt được nữa → mảnh là một ô
4. Mỗi ô chừa viền cho dấu → mỗi ô là một hình chữ nhật của mặt nạ chữ
```

Vd vùng ngoài bảng của `TXB2LU260389(1)`: vết mực ở mép ảnh (mặt bàn) chắn mọi đường cắt ngang → cắt dọc tách mép ảnh ra → mảnh chữ không còn vết mép ảnh, cắt ngang tiếp được từng dòng. Không nát tới từng chữ: khe giữa các chữ, các từ (~5–15 px) nhỏ hơn 51 px; dải dấu mỏng hơn 16 px thì nhập lại.

Bản 2 lấy vết mực ở bước 1 như trên, nhưng chỉ cắt một lượt: cắt ngang cả vùng một lần, trong mỗi dải cắt dọc một lần, rồi thu sát. Vết mực ở xa (mép ảnh, con dấu) chắn khe ngang của các dòng chung dải nên dòng sát nó dính nhau (Kết quả 3b).

Bản 1 (Kết quả 3) dùng vết chữ ở bước 1: giữ vết có khung bao cao hoặc rộng ≥ 11 px (0,35 cỡ chữ), hoặc vết nhỏ gần vết lớn (khe ngang < 32 px VÀ khe dọc < 32 px). Đổi sang vết mực vì vết chữ đứt nét, và nền sần quanh tờ giấy đầy vết chữ nên cả vùng thành một ô (Kết quả 3); vết mực là nét chữ liền, vết nền sần không giống chữ thì bị lọc.

Lí do (từ kết quả 2): `split_mask` gom các mảng của vết chữ, và đo cỡ chữ từ chính các mảng đó. Trang có vết chữ đứt nét (vd `VLB2LU260217`: chữ ~34 px, vết chỉ cao ~12 px) thì cỡ chữ đo ra 12 px, mọi ngưỡng co lại gần 3 lần: 201 hàng, 1.961 ô (`split_rows`: 43 hàng, 262 ô), đọc ra toàn chữ vụn. Cắt theo khe thì vết vụn hay liền cũng vậy: chỉ cần biết dòng / cột điểm ảnh nào có vết.

## Kết quả

**1. Máy đọc**: VietOCR hơn hẳn Tesseract ở mọi loại khung. Tỉ lệ khung đọc đúng hoàn toàn (%):

| Khung | Tesseract | VietOCR nhanh | VietOCR nặng |
|---|---|---|---|
| Tên môn, bỏ dấu | 77,1 | **93,2** | 92,9 |
| Tên môn, đúng cả dấu | 65,8 | 82,0 | **84,6** |
| Ô điểm | 75,5 | **100** | 99,1 |
| Cả dòng | 62,1 | **95,4** | 94,3 |
| Bốn dòng | 50,3 | 91,9 | 91,9 |

- VietOCR gần như không cần tiền xử lí (ảnh gốc chỉ kém 0–3 điểm), nhưng **tách hàng cần ảnh sạch** (tách trên ảnh gốc: bốn dòng còn 57,5%).
- Bản nhanh, một nhân CPU: khung một dòng 0,05–0,2 giây, bốn dòng ~1 giây. Bản nặng chậm gấp 2–3 lần.
- Giới hạn: tách hàng được chỉnh ngay trên bộ khung này, số có thể đẹp hơn thực tế.
- Chi tiết: [docs/ocr-experiments.md](../../docs/ocr-experiments.md), mục "VietOCR thay Tesseract".

**2. Cách tách hàng** (27/12/2026, 546 ảnh, qua `ai-vietocr`, `ai-perplexity`): **chưa kết luận**, các số đo nghiêng về hai phía.

| | `rows` (cũ) | `mask` (mới) | trang `mask` tốt hơn / kém hơn / ngang |
|---|---|---|---|
| Độ tự tin (trung bình) | **76,4** | 65,9 | 19 / 466 / 61 |
| Từ đúng cấu tạo (trung bình) | **87,9** | 83,0 | 73 / 310 / 163 |
| Độ phủ chữ (trung bình) | 91,0 | 90,4 | 142 / 86 / 318 |
| Perplexity (trung vị, thấp là tốt) | 70,3 | **61,2** | 280 / 171 / 95 (ngang: chênh dưới 5%) |
| Số ô / số hàng mỗi trang (trung bình) | 313 / 65 | 454 / 90 | |

- Có bảng (481 ảnh): như cả bộ. Không bảng (65 ảnh): perplexity `mask` hơn rõ (60,3 so với 78,3), ba số đo vẫn kém.
- Ba số đo của app nghiêng về `rows`, perplexity nghiêng về `mask`. `mask` cắt vụn hơn (nhiều hơn 45% số ô, 38% số hàng): ô nhỏ có thể làm VietOCR kém tự tin, và cũng làm perplexity lệch; không có đáp án nên chưa biết số nào đúng. Xem bằng mắt các trang hai bên lệch nhiều:
  - **Perplexity bị lừa bởi chữ rác lặp lại**: `TXB2LU260389(1)` (ảnh chụp, nền sần quanh tờ giấy), `split_mask` đọc ra chuỗi kiểu `0010000000001000` mà perplexity chỉ 5,6. Trong 280 trang `split_mask` thắng perplexity, 121 trang có ≥ 5% ô là chuỗi số dài vô nghĩa. Perplexity cả trang không dùng để chấm được.
  - **`split_mask` cắt vụn khi vết chữ đứt nét**: xem mục [Tách hàng kiểu cắt](#tách-hàng-kiểu-cắt), phần Lí do.
  - Trang sạch, chữ rõ (vd `CQB2LU260529(2)`): hai cách đọc gần như nhau.
- **Thời gian chưa dùng được**: `seconds` dịch vụ trả gồm cả lúc chờ trong hàng của lớp RAM (gửi 30 trang cùng lúc, 18 trang chờ): 43,8 / 46,8 giây mỗi trang. Thử 5 trang không phải chờ: `mask` nhanh hơn (~9 so với ~15 giây).

**3. Tách hàng kiểu cắt** (27/12/2026, cùng 546 ảnh sạch, `split_cut.py` + `read_cut.py`): **chưa hơn `split_rows`**. Cắt gọn hơn hẳn `split_mask`, nhưng dòng sát nhau không có khe thì dính thành một ô, đọc kém.

| | `rows` | `mask` | `cut` | `cut` so `rows`: tốt hơn / kém hơn / ngang | `cut` so `mask` |
|---|---|---|---|---|---|
| Độ tự tin (trung bình) | **76,4** | 65,9 | 72,4 | 108 / 290 / 148 | 349 / 115 / 82 |
| Từ đúng cấu tạo (trung bình) | **87,9** | 83,0 | 87,7 | 200 / 173 / 173 | 309 / 95 / 142 |
| Độ phủ chữ (trung bình) | **91,0** | 90,4 | 68,3 | 32 / 446 / 68 | 38 / 437 / 71 |
| Perplexity (trung vị) | 70,3 | 61,2 | 63,7 | 299 / 174 / 73 | 220 / 253 / 73 |
| Số ô / số hàng mỗi trang | 313 / 65 | 454 / 90 | 183 / 38 | | |
| Trang có ≥ 5% ô là chuỗi số dài vô nghĩa | 9 | 127 | 30 | | |

- Có bảng (481 ảnh): `cut` gần `rows` (độ tự tin 75,3 / 77,4; từ đúng 88,5 / 88,7), độ phủ vẫn kém (72,3 / 92,1). Không bảng (65 ảnh): kém rõ (độ tự tin 51,0, độ phủ 38,8; chỉ 23 ô mỗi trang).
- **Lỗi chính: ô nhiều dòng.** 7,2% ô của `cut` cao hơn 110 px (hơn hai dòng), `rows` 0,3%, `mask` 0,8%; độ tự tin trung bình của các ô này 0,32. Cắt ngang cần một dòng điểm ảnh trống giữa hai hàng chữ; không có khi:
  - ảnh hơi nghiêng, hoặc dấu, chân chữ của hai dòng chạm nhau (vd `VLB2LU260217`: "Đã tốt nghiệp… / Khóa K2007" thành một ô);
  - nền quanh tờ giấy đầy vết (ảnh chụp trên bàn, vd `TXB2LU260389(1)`): cả vùng ngoài bảng thành **một ô to bằng trang**, nuốt luôn chữ "Tổng số tín chỉ…"; 119 trang có ô chiếm hơn 1/4 trang;
  - con dấu, chữ kí dính với chữ bên cạnh (vô hại hơn: vùng này vốn không cần đọc).
- Ô một dòng thì cắt gọn: bảng điểm mỗi ô bảng một ô, không vụn như `mask` (`VLB2LU260217`: 327 ô / 60 hàng, `mask` 1.961 / 201). Trang sạch (`CQB2LU260529(2)`): mỗi dòng một ô.
- Độ phủ chữ của `cut` thấp một phần vì ô nhiều dòng đọc ra ít chữ, độ tự tin < 30 thì app coi như chưa đọc.
- Thời gian: tách 0,1–0,2 giây mỗi trang; tách + đọc 6,2 giây mỗi trang (6 tiến trình chạy cùng lúc, mỗi tiến trình một luồng, không chờ hàng; không so được với số của mục 2).

**3b. Tách hàng kiểu cắt, bản 2: vết mực** (27/12/2026, cùng 546 ảnh, `read_cut.py` mặc định, khóa `cut_ink`): **hơn bản 1 rõ, vẫn chưa hơn `split_rows`** (độ phủ kém).

| | `rows` | `mask` | cắt vết chữ (bản 1) | cắt vết mực (bản 2) | bản 2 so `rows`: tốt hơn / kém hơn / ngang | bản 2 so bản 1 |
|---|---|---|---|---|---|---|
| Độ tự tin | **76,4** | 65,9 | 72,4 | 73,9 | 87 / 257 / 202 | 209 / 174 / 163 |
| Từ đúng cấu tạo | 87,9 | 83,0 | 87,7 | **88,9** | 203 / 108 / 235 | 191 / 123 / 232 |
| Độ phủ chữ | **91,0** | 90,4 | 68,3 | 79,2 | 21 / 323 / 202 | 379 / 58 / 109 |
| Perplexity (trung vị) | 70,3 | 61,2 | 63,7 | 61,4 | 292 / 127 / 127 | 243 / 194 / 109 |
| Số ô / số hàng mỗi trang | 313 / 65 | 454 / 90 | 183 / 38 | 214 / 46 | | |
| Trang có ≥ 5% ô là chuỗi số dài | 9 | 127 | 30 | 28 | | |
| Ô cao hơn 110 px (nhiều dòng) | 0,3% | 0,8% | 7,2% | 4,0% | | |

- Có bảng (481 ảnh): từ đúng 89,9 (rows 88,7), độ tự tin 75,6 / 77,4, độ phủ 81,9 / 92,1. Không bảng (65 ảnh): còn kém (độ phủ 59,3 / 82,7).
- Đỡ được ô to bằng trang (vết nền sần không giống chữ bị lọc), nhưng **ô nhiều dòng vẫn 4%**. Nguyên nhân thấy trên `TXB2LU260389(1)`: phần ngoài bảng là **một vùng rộng cả trang**, cắt ngang xét cả bề ngang vùng; nền sần ở mép ảnh (x 0–167) còn vài vết giống chữ ở mọi dòng điểm ảnh, nên khe thật giữa "Tổng số tín chỉ…" và "Điểm trung bình…" (y 1847–1875, khi bỏ mép trái) biến mất. Trong bảng mỗi ô bảng là một vùng hẹp nên tách đúng.
- Chữ in nhạt (vd số thứ tự 52, 53, 55, 57 của `389`) không tối hơn ngưỡng Otsu nên không có vết, bị bỏ sót (như `split_rows`).
- Thời gian tách + đọc 7,3 giây mỗi trang (6 tiến trình cùng lúc).

**3c. Tách hàng kiểu cắt, bản 3: vết mực + cắt lặp** (27/12/2026, cùng 546 ảnh, `read_cut.py` mặc định, khóa `cut_loop`): **hơn bản 2 ở mọi số đo trừ từ đúng; gần `split_rows` nhưng vẫn chưa hơn** (độ phủ, độ tự tin kém).

| | `rows` | cắt vết mực (bản 2) | cắt lặp (bản 3) | bản 3 so `rows`: tốt hơn / kém hơn / ngang | bản 3 so bản 2 |
|---|---|---|---|---|---|
| Độ tự tin | **76,4** | 73,9 | 75,2 | 90 / 210 / 246 | 156 / 58 / 332 |
| Từ đúng cấu tạo | 87,9 | **88,9** | 88,5 | 198 / 107 / 241 | 48 / 80 / 418 |
| Độ phủ chữ | **91,0** | 79,2 | 85,1 | 35 / 230 / 281 | 221 / 14 / 311 |
| Perplexity (trung vị) | 70,3 | 61,4 | 62,5 | 303 / 121 / 122 | 130 / 156 / 260 |
| Số ô / số hàng mỗi trang | 313 / 65 | 214 / 46 | 235 / 52 | | |
| Trang có ≥ 5% ô là chuỗi số dài | 9 | 28 | 18 | | |
| Ô cao hơn 110 px (nhiều dòng) | 0,3% | 4,0% | 2,4% | | |

- Có bảng (481 ảnh): độ tự tin 76,6 / 77,4, từ đúng 89,8 / 88,7, độ phủ 87,0 / 92,1. Không bảng (65 ảnh): độ phủ 71,1 / 82,7, từ đúng 78,9 / 82,1.
- Cắt lặp tách được các dòng mà bản 2 làm dính vì vết mực ở xa chắn khe (`TXB2LU260389(1)`: "Tổng số tín chỉ…" / "Điểm trung bình…"; `VLB2LU260217`: "Họ tên…" / "Ngày sinh…", khối "Thực tập và thi tốt nghiệp").
- Còn 2,4% ô nhiều dòng: hai dòng chạm nhau thật (vd `217`: "Đã tốt nghiệp…" / "Khóa K2007"), con dấu đè chữ kí, mặt bàn sần ở mép ảnh.
- Thời gian tách + đọc 8,2 giây mỗi trang (6 tiến trình cùng lúc); riêng phần tách 0,1–0,2 giây.

**3d. Tách hàng kiểu cắt, bản 4: lọc vết theo cỡ chữ đo được + cắt ngang ở chỗ mực thưa** (27/12/2026, cùng 546 ảnh, `read_cut.py` mặc định, khóa `cut_sparse`): **lần đầu hơn `split_rows` ở độ tự tin và perplexity, từ đúng nhỉnh hơn; độ phủ còn kém 1,5 điểm**. Hơn bản 3 rõ ở độ tự tin, độ phủ.

| | `rows` | cắt lặp (bản 3) | cắt chỗ thưa (bản 4) | bản 4 so `rows`: tốt hơn / kém hơn / ngang | bản 4 so bản 3 |
|---|---|---|---|---|---|
| Độ tự tin | 76,4 | 75,2 | **77,2** | 114 / 56 / 376 | 225 / 54 / 267 |
| Từ đúng cấu tạo | 87,9 | **88,5** | 88,3 | 137 / 62 / 347 | 103 / 124 / 319 |
| Độ phủ chữ | **91,0** | 85,1 | 89,5 | 37 / 82 / 427 | 225 / 32 / 289 |
| Perplexity (trung vị) | 70,3 | 62,5 | 64,8 | 266 / 85 / 195 | 167 / 210 / 169 |
| Số ô / số hàng mỗi trang | 313 / 65 | 235 / 52 | 286 / 60 | | |
| Ô cao hơn 110 px (nhiều dòng) | 0,33% | 2,42% | 0,72% | | |

- Có bảng (481 ảnh): độ tự tin 78,4 / 77,4 (`rows`), từ đúng 89,1 / 88,7, độ phủ 90,7 / 92,1. Không bảng (65 ảnh): độ tự tin 68,5 / 68,9, từ đúng 82,2 / 82,1, độ phủ 80,3 / 82,7 (bản 3: 71,1).
- Thời gian tách + đọc 9,7 giây mỗi trang (6 tiến trình cùng lúc; bản 3: 8,2), vì nhiều ô hơn.
- Xem tận mắt 13 trong 20 trang cũ (`rows` / bản 3 / bản 4):
  - Hết khung to ở đoạn văn: trang `CQB2LU260809(1)` tách từng dòng (bản 3: một khung cả đoạn); còn vài khung 2–3 dòng ở đoạn chữ nghiêng.
  - Tiêu đề hai dòng tách được (`CQB2LU260746_…`); con dấu, chữ kí tách nhỏ như `rows` thay vì một khung to (`TXB2LU260510`, `CQB2LU260629(1)`, `CHUNG_CHI_QUOC_PHONG`).
  - Lấy lại phần thông tin sinh viên `TXB2LU260389` (bản 3 mất vì vết mực ở mép chặn khe), chữ "information" trong khung ABILITIES của `TOEIC_MAT_TRUOC_Copy`, "KHOA Y" ở trang bìa `CQB2LU260826`.
  - Còn: nền sần ngoài tờ giấy vẫn ra ô rác (ít ô to thay vì hàng trăm ô nhỏ như `rows`, vd `TXB2LU260399`, `TXB2LU260389(1)`); tiêu đề chữ to giãn rộng bị chặt từng chữ cái (khe giữa chữ cái ≥ 1,6 L của chữ thường, `split_rows` cũng vậy); vài ô rất nhỏ khi cắt chỗ thưa để sót mẩu chân chữ.

**3e. Bản 5: bỏ đổi cỡ ảnh** (27/12/2026, cùng 546 ảnh, `read_cut.py` `VERSION=5`, khóa `cut_native`): **kém bản 4 ở mọi số đo, giữ đổi cỡ**. Ảnh gốc phần lớn nhỏ hơn ảnh đã đổi cỡ (trung vị 0,64 lần, nhỏ nhất 0,16, lớn nhất 2,6).

| | `rows` | bản 4 | bản 5 | bản 5 so `rows`: tốt hơn / kém hơn / ngang | bản 5 so bản 4 |
|---|---|---|---|---|---|
| Độ tự tin | 76,4 | **77,2** | 74,8 | 116 / 139 / 291 | 61 / 131 / 354 |
| Từ đúng cấu tạo | 87,9 | **88,3** | 87,1 | 142 / 145 / 259 | 77 / 130 / 339 |
| Độ phủ chữ | **91,0** | 89,5 | 87,1 | 51 / 157 / 338 | 61 / 113 / 372 |
| Perplexity (trung vị) | 70,3 | **64,8** | 70,0 | 223 / 181 / 142 | 89 / 203 / 254 |
| Số ô / số hàng mỗi trang | 313 / 65 | 286 / 60 | 254 / 55 | | |
| Ô nhiều dòng (bản 5: cao hơn 110 px × tỉ lệ ảnh gốc / ảnh đổi cỡ) | 0,33% | 0,72% | 1,34% | | |

- Có bảng (481 ảnh): độ tự tin 75,7 / 78,4 (bản 4), độ phủ 88,2 / 90,7. Không bảng (65 ảnh): độ tự tin 68,1 / 68,5, độ phủ 79,2 / 80,3.
- Thời gian 9,9 giây mỗi trang (bản 4: 9,7).
- Xem tận mắt 6 trong 20 trang cũ (bản 4 / bản 5):
  - Ảnh nhỏ thì chữ nhỏ, mất chữ: `TXB2LU260389` mất nhiều ô điểm, số thứ tự (vd "7.0" chỉ còn ô "0").
  - Tiêu đề chữ to không bị chặt từng chữ cái nữa nhưng bị bỏ gần hết: `TOEIC_MAT_TRUOC_Copy` mất "OFFICIAL SCORE CERTIFICATE", "LISTENING AND READING", "TOTAL SCORE".
  - Đoạn văn nhiều khung 2–3 dòng hơn (`CQB2LU260809(1)`); nền sần ngoài tờ giấy nhiều ô rác hơn (`CQB2LU260557`).
  - Trang ảnh vốn to (`CQB2LU260746_…`, `CQB2LU260886(7)`, `CHUNG_CHI_QUOC_PHONG`) gần như giống bản 4.

**3f. Bản 6: ô nhiều dòng của bản 4 tách lại bằng `split_rows`** (27/12/2026, cùng 546 ảnh, `read_cut.py` `VERSION=6`, khóa `cut_split`): **độ phủ bằng `rows`, độ tự tin vẫn hơn `rows` nhưng kém bản 4 chút; nhiều ô rác hơn**. Đoạn văn tách được từng dòng; nền sần, viền chấm thì từ vài ô to thành hàng trăm ô nhỏ như `rows`.

| | `rows` | bản 4 | bản 6 | bản 6 so `rows`: tốt hơn / kém hơn / ngang | bản 6 so bản 4 |
|---|---|---|---|---|---|
| Độ tự tin | 76,4 | **77,2** | 76,8 | 84 / 38 / 424 | 35 / 42 / 469 |
| Từ đúng cấu tạo | 87,9 | **88,3** | 87,7 | 89 / 81 / 376 | 21 / 57 / 468 |
| Độ phủ chữ | 91,0 | 89,5 | **91,1** | 37 / 40 / 469 | 69 / 10 / 467 |
| Perplexity (trung vị) | 70,3 | **64,8** | 68,3 | 230 / 102 / 214 | 40 / 119 / 387 |
| Số ô / số hàng mỗi trang | 313 / 65 | 286 / 60 | 322 / 64 | | |
| Ô cao hơn 110 px (nhiều dòng) | 0,33% | 0,72% | **0,19%** | | |

- Có bảng (481 ảnh): độ tự tin 77,8 / 78,4 (bản 4) / 77,4 (`rows`), độ phủ 92,2 / 90,7 / 92,1. Không bảng (65 ảnh): độ tự tin 68,9 / 68,5 / 68,9, độ phủ 82,5 / 80,3 / 82,7.
- Thời gian 11,9 giây mỗi trang (bản 4: 9,7).
- Độ phủ tính phần mực nằm trong ô, nên ô rác trên nền sần cũng làm độ phủ tăng: một phần độ phủ tăng thêm đến từ đó.
- Xem tận mắt 20 trang cũ (bản 4 / bản 6), 12 trang có ô được tách lại:
  - Tốt hơn: đoạn văn của `CQB2LU260809(1)` thành từng dòng, VietOCR đọc được ("Năm tốt nghiệp (Year ofGraduation): 2025", "Vietnam credits, Security and Defense Education credits: 5 Vietnam credits"); vẫn còn vài cụm chặt giữa từ ("Physical", "al Edu", "ducation credits: 3") và vài khung 2 dòng ở chữ nghiêng.
  - Kém hơn: ô to trên nền gỗ, nền sần thành hàng trăm ô rác (`TXB2LU260559` thêm 1219 ô, `TXB2LU260399` 790, `TXB2LU260389(1)` 582); dải chấm ở `TOEIC_MAT_TRUOC_Copy` thành gần 90 ô nhỏ.
  - Con dấu đè chữ (`TXB2LU260510`, `CHUNG_CHI_QUOC_PHONG`, `CQB2LU260764(1)`) thành nhiều mẩu nhỏ đọc ra chữ rác ("T", "S", "EHA"); chỉ "HÒNG ĐÀO TẠO", "ĐẠI HỌC" là có nghĩa.

**3g. Bản 7: cỡ chữ theo mảnh, vết quá to cắt riêng** (27/12/2026, cùng 546 ảnh, `read_cut.py` `VERSION=7`, khóa `cut_local`): **kém bản 4 về độ tự tin, perplexity, ô nhiều dòng tăng gấp gần 5; độ phủ tăng chủ yếu nhờ ô rác của lượt 2**.

| | `rows` | bản 4 | bản 7 | bản 7 so `rows`: tốt hơn / kém hơn / ngang | bản 7 so bản 4 |
|---|---|---|---|---|---|
| Độ tự tin | 76,4 | **77,2** | 76,7 | 92 / 84 / 370 | 11 / 63 / 472 |
| Từ đúng cấu tạo | 87,9 | 88,3 | **88,4** | 133 / 69 / 344 | 39 / 32 / 475 |
| Độ phủ chữ | **91,0** | 89,5 | 90,6 | 104 / 73 / 369 | 101 / 8 / 437 |
| Perplexity (trung vị) | 70,3 | **64,8** | 65,9 | 262 / 110 / 174 | 54 / 100 / 392 |
| Số ô / số hàng mỗi trang | 313 / 65 | 286 / 60 | 299 / 63 | | |
| Ô cao hơn 110 px (nhiều dòng) | **0,33%** | 0,72% | 3,38% | | |

- Thời gian 11,9 giây mỗi trang (bản 4: 9,7).
- Xem tận mắt 20 trang cũ (bản 4 / bản 7):
  - Tốt hơn: vài dòng chữ to được đọc ("TRƯỜNG ĐẠI HỌC", "Ngành đào tạo:", "Quan hệ công chúng", "Ngôn ngữ đào tạo: Tiếng Việt" ở `TXB2LU260389`); "SCORE CERTIFICATE" của TOEIC thành một ô (nhưng đọc ra "IRTIFICATESS"), "605" có ô.
  - Kém hơn: lượt 2 lấy vết to là hình, khung, con dấu, nền sần: ô to chồng lên ô của lượt 1 (ảnh chân dung, logo, vòng tròn 355 / 250, khung ngày ở TOEIC; con dấu ở `CQB2LU260764(1)`; nền gỗ ở `TXB2LU260559` thêm 229 ô). Chữ VietOCR đọc ra từ các ô này là rác ("L", "E", "1", "LUSTING").
  - Trang chữ nhỏ dày (`TXB2LU260365(1)`, 112 ô mới): vết dính nhiều dòng bị coi là vết to, thành khung to chồng lên đoạn văn đã tách.
  - "BẢNG ĐIỂM" (chữ dọc) có ô nhưng VietOCR không đọc chữ xoay; "OFFICIAL" vẫn bị chặt ở chữ "I".

**3h. Bản 8: chỉ cắt dọc theo L mảnh, khe 1,8 L** (27/12/2026, cùng 546 ảnh, `read_cut.py` `VERSION=8`, khóa `cut_local_x`): **gần như bản 7, vẫn kém bản 4**.

| | `rows` | bản 4 | bản 7 | bản 8 | bản 8 so `rows`: tốt hơn / kém hơn / ngang | bản 8 so bản 4 |
|---|---|---|---|---|---|---|
| Độ tự tin | 76,4 | **77,2** | 76,7 | 76,5 | 83 / 92 / 371 | 5 / 72 / 469 |
| Từ đúng cấu tạo | 87,9 | 88,3 | 88,4 | **88,5** | 148 / 69 / 329 | 45 / 22 / 479 |
| Độ phủ chữ | **91,0** | 89,5 | 90,6 | 90,5 | 101 / 76 / 369 | 94 / 14 / 438 |
| Perplexity (trung vị) | 70,3 | **64,8** | 65,9 | 65,3 | 266 / 105 / 175 | 67 / 74 / 405 |
| Số ô / số hàng mỗi trang | 313 / 65 | 286 / 60 | 299 / 63 | 293 / 63 | | |
| Ô cao hơn 110 px (nhiều dòng) | **0,33%** | 0,72% | 3,38% | 3,45% | | |

- Thời gian 12,1 giây mỗi trang.
- Thời gian của `rows` (43,8 giây) đo qua dịch vụ, gửi 4 trang cùng lúc, có cả chờ hàng đợi: không so được. Đo lại trong cùng một tiến trình trên 20 trang, phần tách chỉ 0,18 giây (`rows`), 0,18 (bản 4), 0,34 (bản 8); còn lại là VietOCR đọc, khoảng 0,03 giây mỗi ô, nên `rows` (460 ô/trang) ước khoảng 13–14 giây/trang.
- Bản 7, 8: ô cao hơn 110 px không còn nghĩa là nhiều dòng (lượt 2 cắt theo L to, một dòng chữ to cũng cao hơn 110 px). Bản 8: 1028 ô cao có sẵn ở bản 4, 4501 ô cao mới; 86% ô cao mới VietOCR đọc ra ≤ 3 kí tự (hình, khung, con dấu, nền gỗ).
- Xem tận mắt 20 trang (bản 4 / bản 8): ô rác của lượt 2 vẫn như bản 7 (hình, khung, con dấu, nền gỗ: `TXB2LU260559` thêm 193 ô, `TXB2LU260365(1)` 108 ô). Đọc thêm được "Tốt nghiệp theo quyết định số: 1527/QĐ-ĐHVL-ĐT, ngày 12 tháng 9 năm 2024" (`TXB2LU260389`); TOEIC: "SCORE CERTIFICATE" đọc ra "SCORECERTIFICATED", "OFFICIAL" vẫn bị chặt; dải chấm đọc ra câu lặp "cho thu nhông…".

**3i. Bản 9: nhận trang dọc rồi xoay** (27/12/2026, cùng 546 ảnh, `read_cut.py` `VERSION=9`, khóa `cut_turn`): **chọn dùng bản 9; số tăng rõ nhưng một phần do cách chọn; trang dọc xoay đúng, trang lộn ngược chưa bắt được hết**.

| | `rows` | bản 4 | bản 8 | bản 9 | bản 9 so `rows`: tốt hơn / kém hơn / ngang | bản 9 so bản 8 |
|---|---|---|---|---|---|---|
| Độ tự tin | 76,4 | 77,2 | 76,5 | **80,6** | 126 / 88 / 332 | 76 / 27 / 443 |
| Từ đúng cấu tạo | 87,9 | 88,3 | 88,5 | **91,3** | 163 / 68 / 315 | 74 / 51 / 421 |
| Độ phủ chữ | 91,0 | 89,5 | 90,5 | **95,0** | 147 / 42 / 357 | 88 / 0 / 458 |
| Perplexity (trung vị) | 70,3 | 64,8 | 65,3 | **63,8** | 283 / 108 / 155 | 73 / 91 / 382 |
| Số ô / số hàng mỗi trang | 313 / 65 | 286 / 60 | 293 / 63 | 239 / 58 | | |

- Thời gian 14,6 giây mỗi trang (bản 8: 12,1): thêm lượt đọc lại các ô lật.
- 43 trang nhận là dọc. 12.818 ô lật 180° (bản lật tự tin cao hơn bản đầu), chỉ 2.577 ô lật đạt ≥ 0,5; còn lại là ô rác ("1", "L", "I"…) mà bản lật nhỉnh hơn một chút.
- **Số đo lệch lên**: lấy bản tự tin cao hơn trong hai lần đọc thì độ tự tin luôn tăng, kể cả ô rác; độ phủ chữ cũng tăng vì nhiều từ vượt mức 30 của app. Phần tăng thật nằm ở trang dọc và trang lộn ngược.
- Xem tận mắt 20 trang (seed 20) + 4 trang dọc + 1 trang lộn ngược:
  - Trang dọc xoay đúng, đọc ra cả dòng: `CQB2LU260556` (xoay trái sai chiều, chữ lộn ngược, lật 180° đọc ra "Thực tập tốt nghiệp", "Trung bình HK5: 7.00"…).
  - `CQB2LU260557_ccgdqp` (chứng chỉ quốc phòng nằm dọc) xoay đúng, nhưng nền đá quanh tờ sinh rất nhiều ô rác.
  - **Trang lộn ngược chưa bắt được hết**: `VLB2LU260131` lật đúng 145 ô, nhưng 106 ô chữ lộn ngược VietOCR vẫn đọc tự tin ≥ 0,5 (vd "uẹs Suộp 199 Suonn Iul" 0,59, mã môn "E07607" 0,79), nên không được lật. Ngưỡng 0,5 không đủ để biết chữ lộn ngược.
  - Trang ngang thường: lật chủ yếu ô rác; TOEIC: dải chấm đọc ra "0".

## Tệp

| Tệp | Việc |
|---|---|
| `clean_pages.mts` | làm sạch ảnh cả trang bằng đúng mã của app, xuất kèm mặt nạ vùng chữ, đường kẻ; `RESIZE=0`: không đổi cỡ ảnh |
| `split_rows.py` | tách hàng: dò nét chữ trên ảnh, gom thành hàng, cụm chữ |
| `split_mask.py` | tách hàng bằng mặt nạ (thay `split_rows.py`) |
| `read_frames.py` | cắt khung, tách hàng, VietOCR đọc, ghép lại (so máy đọc) |
| `score.py` | chấm khung tên môn và ô điểm theo đáp án |
| `read_pages.py` | gửi cả trang cho `ai-vietocr`, mỗi trang hai lần (`split=rows`, `split=mask`) (so cách tách) |
| `measure_pages.mts` | ba số đo của app cho chữ VietOCR đọc; tham số thứ tư: chỉ đo các cách đó trên thư mục ảnh sạch khác, gộp vào tệp số đo đã có |
| `split_cut.py` | tách hàng kiểu cắt (mục Tách hàng kiểu cắt) |
| `read_cut.py` | tách kiểu cắt rồi VietOCR đọc, chạy trong container tạm dựng từ image `ai-vietocr:cpu`; ghi thêm khóa `cut_sparse` (bản 4, mặc định; `cut_turn` (`VERSION=9`, bản 8 + nhận trang dọc rồi xoay), `cut_local_x` (`VERSION=8`, chỉ cắt dọc theo L mảnh), `cut_local` (`VERSION=7`, cỡ chữ theo mảnh, vết quá to cắt riêng), `cut_split` (`VERSION=6`, ô nhiều dòng của bản 4 tách lại bằng `split_rows`), `cut_native` (`VERSION=5`, bản 4 trên ảnh không đổi cỡ), `cut_loop` (`VERSION=3`), `cut_ink` (`VERSION=2`) hoặc `cut` (`VERSION=1`) vào kết quả của `read_pages.py` |
| `perplexity.py` | gửi chữ đọc được cho `ai-perplexity` (Qwen3-0.6B-Base), lấy perplexity mỗi trang |
| `summarize.py` | gộp ba số đo, perplexity của các cách tách (`rows`, `mask`, `cut`, `cut_ink`, `cut_loop`, `cut_sparse`, `cut_native`, `cut_split`, `cut_local`) |

## Chạy lại: so máy đọc (1)

1. Ảnh bảng điểm và tệp khung có thông tin sinh viên, **không đưa lên git**: ảnh ở [`../samples/vb2-2026-batch1-transcripts/`](../samples/vb2-2026-batch1-transcripts/), ảnh sạch và kết quả chạy để ở `out/` (cả hai đã gitignore).
2. Làm sạch ảnh: chép `clean_pages.mts` và ảnh vào container `ulaw-cong-xu-li-don-dev-api`, chạy như ghi đầu tệp, chép ảnh sạch ra rồi xóa ảnh trong container.
3. Dựng máy đọc trong container Python riêng (không cài vào máy, vào app):

   ```bash
   docker run -it --rm -v "<thư mục ảnh>:/anh" -v "<repo>/experiments/vietocr:/w" -w /w python:3.11-slim bash
   pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
   pip install vietocr==0.3.13
   # gói opencv có giao diện thiếu thư viện hệ thống, thay bằng bản headless
   pip uninstall -y opencv-python opencv-python-headless && pip install opencv-python-headless
   ```

4. Viết `frames.json` (dạng ghi ở đầu `read_frames.py`, `score.py`), rồi:

   ```bash
   python read_frames.py /anh/frames.json /anh/sach /anh/ket-qua.json
   python score.py /anh/frames.json /anh/ket-qua.json
   ```

Mỗi tiến trình tốn khoảng 900 MB RAM: chạy song song thì đừng quá 4 tiến trình trên 4 GB.

## Chạy lại: so cách tách hàng (2)

Cần: ai-service bật `ai-vietocr` (cổng 8101), `ai-perplexity` (cổng 8102); container `ulaw-cong-xu-li-don-dev-api`. Ảnh sạch, kết quả để ở `out/` (gitignore).

1. Làm sạch ảnh, xuất mặt nạ: chép `clean_pages.mts` và ảnh vào container api dev, chạy, chép `out/clean/` (`sach/`, `letters/`, `grid/`) ra rồi xóa trong container.
2. Đọc chữ, chấm perplexity: script Python chạy trong container tạm (không cài vào máy), gọi dịch vụ qua `localhost`:

   ```bash
   docker run --rm --memory=3g --network host -v "$PWD:/w" -w /w python:3.11-slim sh -c \
     "pip install -q requests numpy pillow && python read_pages.py out/clean out/read.json [số trang] && python perplexity.py out/read.json out/perplexity.json"
   ```

   `read_pages.py` gửi 4 trang cùng lúc (đổi bằng biến `PAGES_AT_ONCE`, vd `-e PAGES_AT_ONCE=30`); lớp RAM của dịch vụ tự cho chờ nếu thiếu RAM. Ghi kết quả mỗi 20 trang, chạy lại thì đọc tiếp trang chưa có. Thời gian là `seconds` dịch vụ trả (tách + đọc, khi đang chạy 4 trang cùng lúc): chỉ để so hai cách với nhau, không phải thời gian một nhân CPU.
   Cách cắt (dịch vụ chưa có, chạy VietOCR trong container tạm từ image của dịch vụ; sau `read_pages.py`, trước `perplexity.py`; `perplexity.py` giữ số đã có, chỉ tính phần thiếu):

   ```bash
   docker run --rm --memory=6g -e PROCESSES=6 -v "$PWD:/w" -v "<ai-service>/model-weights/vietocr:/models" -w /w \
     ai-vietocr:cpu python read_cut.py out/clean out/read.json
   ```

3. Ba số đo của app: chép `measure_pages.mts`, `out/read.json`, `out/clean/sach/` vào container api dev, chạy, chép `out/measured.json` ra.
4. Gộp: `python summarize.py out/read.json out/measured.json out/perplexity.json` (cùng container tạm ở bước 2).
