# Đường kẻ bảng (grid mask)

## Làm gì

Tìm vì sao grid mask của app (bản 9) sót đường kẻ có thật trên giấy, và thử cách sửa. Mask sót kẻ thì không tìm ra bảng, cột, header, nên nhãn minh chứng sai.

Không tự nối, tự vẽ thêm kẻ: chỉ nhận ra kẻ có thật. Code app chưa đổi gì.

Các bước tạo mask (`api/src/ocr/clean/erase-table-lines/`): 1 tách mực, đo cỡ chữ · 2 tìm vệt thẳng · 3 tìm vùng chữ · 4 ghép vệt thành thanh · 5 chọn đoạn là cạnh ô · 6 vẽ mask.

| Tệp | Là gì |
|---|---|
| [run.sh](run.sh) | chạy một tệp trong container, không gọi OCR |
| [trace.mts](trace.mts), [trace_view.py](trace_view.py) | xem kẻ rớt ở bước nào |
| [letters.mts](letters.mts), [letter_size.py](letter_size.py) | so các cách đo cỡ chữ |
| [masks.mts](masks.mts), [compare.py](compare.py) | tạo mask với cỡ chữ mới, ghép ảnh gốc, mask trước, mask sau |
| [draft/](draft/) | bản nháp cách tìm kẻ mới (mục 4): các tệp thay cho tệp cùng tên của app khi chạy với `DRAFT=1`; `letter-size.txt` là tệp mới |
| [grid.mts](grid.mts), [score.py](score.py) | tạo mask app và mask bản nháp, chấm theo nhãn |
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
| 1 | Đo cỡ chữ cách mới (mục 2), cả lúc phóng ảnh lẫn lúc tìm kẻ. Lúc phóng ảnh chỉ xét cụm mực dưới 1/15 bề cao, nếu không khung bảng bị tưởng là chữ (từng làm 59 ảnh mất sạch bảng) |
| 2, 3 | Vùng chữ chỉ trừ vệt dài; vệt ngắn chưa chắc là kẻ nên không trừ |
| 4 | Đo, kiểm, nối rồi đo lại. Chỉ nối hai đoạn nối đuôi, thẳng hàng, giống nhau, hở không quá 1,5 chữ, chỗ hở không đè chữ |
| 5 | Làm lại, xem dưới |

**Bước 5:**

1. Bỏ nét chữ (kẻ ngắn nằm quá nửa trên chữ) và gạch chân.
2. Chọn kẻ của bảng. Kẻ ngang dài đạt một trong bốn: thẳng hai đầu với ít nhất 2 kẻ ngang khác; cùng một kẻ ngang khác bị ít nhất 3 kẻ dọc cắt qua; chạm ít nhất 2 kẻ dọc của bảng; cách đều các kẻ sát nó. Kẻ dọc dài phải chạm ít nhất 2 kẻ ngang của bảng. Kẻ ngắn phải chạm kẻ của bảng ở cả hai đầu. Chạm: cách không quá 1/4 chữ.
3. Bỏ kẻ dọc lạc loài: chỉ dài một hàng trong bảng nhiều hàng, không có kẻ dọc nào cùng hàng hay cùng cột.
4. Gọt cho vuông: phần từ chỗ cắt đầu tới chỗ cắt cuối là chắc chắn; phần thò ra chỉ giữ khi các kẻ cùng nhóm cũng thò như vậy, hoặc kẻ chạy tới mép ảnh.
5. Kẻ chạm nét chữ: xét từng khúc, từ chỗ cắt này tới chỗ cắt kế. Chỗ hở trên khúc không có mực kẻ thì xóa cả khúc, có thì giữ cả khúc.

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

**Kết luận: tìm kẻ tốt hơn app, nhưng chưa đủ để đưa vào app.** Chưa thử đọc OCR với ảnh, mask mới nên chưa biết điểm đọc ra có đúng hơn không. Bản nháp làm 26 ảnh đổi cỡ, nên phải đọc lại các ảnh đó.

### Giới hạn

- Các mức 70%, 0,4 và 2 chọn trên chính 177 ảnh này, chưa thử trên phần còn lại của 546 ảnh.
- Mục 3 mới xem bằng mắt, chưa chấm. Mục 4 chấm chỗ ngăn giữa các ô, chưa chấm nhãn minh chứng.
- Các luật và mức ở mục 4 cũng chỉnh trên chính 177 ảnh này.

### Tiếp theo

1. Đọc OCR bằng bản nháp, so với app: đọc đúng hơn thì mới đưa vào app.
2. Tìm cột bằng cách chữ thẳng hàng, cho bảng không có kẻ.

## Chạy lại

Cần container dev api đã tạo (đang tắt cũng được) và image `ai-vietocr:cpu`; không cần dịch vụ OCR đang bật.

```sh
export IMAGES=D:/... LABELS=D:/... PAGES=D:/... MASKS=D:/...   # bỏ trống thì lấy ở chỗ ghi trong run.sh
sh run.sh letters.mts && sh run.sh letter_size.py              # khoảng 40 giây
sh run.sh masks.mts && sh run.sh compare.py                    # khoảng 1 phút
ONLY="260168(3),260669" sh run.sh trace.mts && sh run.sh trace_view.py

DRAFT=1 OUT=D:/.../out/grid sh run.sh grid.mts                 # app và bản nháp, khoảng 4 phút; WAYS=draft: chỉ bản nháp, khoảng 3 phút
python score.py "$LABELS" D:/.../out/grid                      # khoảng 10 giây
docker run --rm -v D:/.../out/grid:/d -v D:/.../table-grid:/c:ro --entrypoint python ai-vietocr:cpu /c/segments.py /d over xoa   # view.py gọi giống vậy
```
