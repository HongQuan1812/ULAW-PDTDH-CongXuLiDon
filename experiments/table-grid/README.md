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
| [page.mts](page.mts) | mở ảnh như app, dùng chung |

## So sánh gì

- Kẻ rớt ở bước nào, trên 11 ảnh hỏng.
- Bốn cách đo cỡ chữ, trên 177 ảnh có đáp án. Mốc là chiều cao khung chữ app đã tách (chỉ gần đúng, không phải đo tay).
- Mask trước và sau khi đổi cách đo cỡ chữ, xem bằng mắt.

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

### Giới hạn

- Các mức 70%, 0,4 và 2 chọn trên chính 177 ảnh này, chưa thử trên phần còn lại của 546 ảnh.
- Chưa chấm nhãn với mask mới, mới xem bằng mắt.
- App còn đo cỡ chữ một lần nữa lúc phóng, thu ảnh; lần đó cũng bị kẻ đứt lừa nhưng chưa thử sửa, vì đổi cỡ ảnh thì phải đọc OCR lại.

### Tiếp theo

1. Bước 5: ba lượt không lệch nhịp.
2. Bước 5: kẻ đứt nhịp đều thì tính là đạt. Bước 2: thêm kẻ đứt nét thưa.
3. Bước 4: không gộp hai kẻ chạy song song sát nhau.
4. Bước 5: bảng chỉ có kẻ ngang.
5. Chấm lại cách đo cỡ chữ.

## Chạy lại

Cần container dev api đã tạo (đang tắt cũng được) và image `ai-vietocr:cpu`; không cần dịch vụ OCR đang bật.

```sh
export IMAGES=D:/... LABELS=D:/... PAGES=D:/... MASKS=D:/...   # bỏ trống thì lấy ở chỗ ghi trong run.sh
sh run.sh letters.mts && sh run.sh letter_size.py              # khoảng 40 giây
sh run.sh masks.mts && sh run.sh compare.py                    # khoảng 1 phút
ONLY="260168(3),260669" sh run.sh trace.mts && sh run.sh trace_view.py
```
