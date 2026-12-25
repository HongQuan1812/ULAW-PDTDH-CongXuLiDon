# Kế hoạch thực nghiệm OCR: xóa đường kẻ và xếp lại chữ

Trạng thái: **đã chạy 25/12/2026**, kết quả ở [ocr-experiments.md](ocr-experiments.md). Đây là kế hoạch thực nghiệm, không đổi code app.

## Câu hỏi

1. **Cách xóa đường kẻ nào giúp Tesseract đọc tốt nhất**, và đường kẻ có thật sự làm Tesseract đọc kém đi không?
2. **Xếp lại chữ theo vị trí** có giúp chữ về đúng hàng hơn không?

## Sáu pipeline

| Bước xóa đường kẻ | Giữ thứ tự Tesseract | Xếp lại theo vị trí |
|---|---|---|
| Cách app đang dùng: tẩy vệt mực thẳng dài từ 96 px | **1** | **4** |
| Lọc cạnh: dò kẻ bằng tích chập, bỏ qua vùng chữ | **2** | **5** |
| Không xóa | **3** | **6** |

Mọi bước khác giống hệt nhau:

```
Ảnh gốc
  → xoay theo hướng chụp → xám → đo cỡ chữ → đổi cỡ cho chữ về 32 px
  → làm sáng nền
  → XÓA ĐƯỜNG KẺ          ← chỉ khác ở đây (1 / 2 / 3)
  → khử nhiễu
  → Tesseract (tiếng Việt)
  → lọc kí tự rác
  → XẾP LẠI CHỮ           ← chỉ 4, 5, 6
  → chấm điểm
```

- Không phóng ảnh thêm ngoài bước đổi cỡ của app. Lọc cạnh chạy trên ảnh đã đổi cỡ và làm sáng nền.
- 4, 5, 6 dùng lại đúng chữ của 1, 2, 3, không đọc lại ảnh.
- **Lọc kí tự rác**: bỏ dấu câu, kí hiệu ở hai đầu từ (giữ dấu tiếng Việt); bỏ từ không có chữ, số nào; bỏ chữ cái đứng lẻ, trừ điểm chữ A B C D F.
- **Xếp lại chữ**: dùng khung từng từ Tesseract trả về, gom các từ ngang nhau thành một hàng (có tính độ nghiêng của ảnh), trong hàng xếp từ trái sang phải.

## Cách đọc

Mỗi ảnh đọc **một lần** (psm 1, lần đọc đầu tiên của app), để ba cách xóa kẻ được đọc cùng một kiểu. Không chạy các lần đọc lại của app: lần cuối đọc ảnh chưa xóa kẻ, tính vào thì không còn so được cách xóa kẻ.

## Chấm điểm

| Cách chấm | Đo gì | So được |
|---|---|---|
| Độ tự tin ≥ 75 | Tesseract chắc tới đâu | 1 · 2 · 3 |
| Từ đúng cấu tạo ≥ 80 | từ có giống từ thật không | 1 · 2 · 3 |
| Độ phủ chữ ≥ 80 | có bỏ sót chữ không | 1 · 2 · 3 |
| Tỉ lệ rác đã lọc | bao nhiêu phần từ đọc ra là rác | 1 · 2 · 3 |
| **Độ có nghĩa** (Claude đọc và chấm) | phần trăm số dòng đọc hiểu được | cả 6 |

- Ba số đo của app tính **sau khi lọc rác**. Ba số này không xét thứ tự chữ, nên 1 và 4, 2 và 5, 3 và 6 luôn ra số bằng nhau.
- Tỉ lệ rác phải ghi kèm, vì lọc xong thì ba số đo không còn thấy rác.

**Độ có nghĩa**, chấm từng dòng, đối chiếu với ảnh gốc:

| Điểm dòng | Khi nào |
|---|---|
| 1 | hiểu đúng ý, chỉ sai vài dấu; dòng trong bảng thì tên môn và điểm phải cùng dòng và đúng |
| 0,5 | hiểu được nhưng thiếu hoặc sai một phần (đúng tên môn, sai hoặc lạc mất điểm) |
| 0 | vô nghĩa |

Độ có nghĩa = tổng điểm / số dòng **trên ảnh gốc**, nên dòng bị bỏ sót tính 0. Lúc chấm giấu tên pipeline và xáo thứ tự để không thiên vị.

## Bộ ảnh

| Bộ | Số ảnh | Dùng để |
|---|---|---|
| Rút ngẫu nhiên từ "Ảnh bảng điểm VB2 2026 Đợt 1" trên Google Drive (546 ảnh) | **50** | 3 số đo, tỉ lệ rác; 10 ảnh trong đó chấm độ có nghĩa |
| Ảnh mẫu | 12 (7 có bảng, 5 không bảng) | như trên, chấm độ có nghĩa 7 ảnh có bảng |

- Bộ lọc cạnh đã được chỉnh trên ảnh mẫu, nên **kết luận dựa vào 50 ảnh VB2**; ảnh mẫu chỉ để tham khảo, báo riêng. Không chỉnh thêm bộ lọc sau khi bắt đầu chạy.
- 10 ảnh chấm độ có nghĩa rút ngẫu nhiên trước khi chạy, không chọn theo kết quả.
- 50 ảnh chỉ thấy được khác biệt lớn; hai cách hơn nhau vài ảnh thì coi như ngang nhau.
- Ảnh có thông tin sinh viên: chỉ để ở thư mục tạm, không đưa vào repo. File kết quả chỉ ghi số tổng hợp.

## So sánh để kết luận

| So | Trả lời |
|---|---|
| 1 với 2 | lọc cạnh có hơn cách app đang dùng không |
| 3 với 1 và 2 | đường kẻ có làm Tesseract đọc kém đi không, xóa có lợi không |
| 1–4, 2–5, 3–6 | xếp lại chữ có giúp đúng hàng không |

Ngoài số trung bình, ghi thêm **bao nhiêu ảnh tốt lên, bao nhiêu ảnh kém đi**, tách ảnh có bảng và không bảng, và thời gian xử lí mỗi ảnh.

## Các bước

| # | Bước | |
|---|---|---|
| 1 | Lấy 50 ảnh VB2 về thư mục tạm | ✓ |
| 2 | Duyệt kế hoạch này | ✓ |
| 3 | Dựng 3 cách xóa kẻ ở thư mục tạm; kiểm cách 1 ra ảnh giống hệt app | ✓ |
| 4 | Chạy thử 12 ảnh mẫu, xem ảnh sau xóa kẻ có đúng không | ✓ |
| 5 | Chạy 50 ảnh VB2 | ✓ |
| 6 | Lọc rác, xếp lại chữ, chấm độ có nghĩa | ✓ |
| 7 | Ghi kết quả vào `ocr-experiments.md` ✓ · dọn thư mục tạm | |
