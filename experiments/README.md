# Thực nghiệm

Mỗi thực nghiệm một thư mục, README ghi: làm gì, so sánh gì, kết quả. Mẫu thử ở `samples/`, kết quả chạy ở `<thực nghiệm>/out/`: **không lên git** (thông tin sinh viên), chỉ README lên git.

Các thực nghiệm làm thẳng trên app (pipeline, OSD, xoá đường kẻ…) ghi ở [docs/ocr-experiments.md](../docs/ocr-experiments.md).

| Thực nghiệm | So sánh | Kết quả |
|---|---|---|
| [vietocr](vietocr/) | VietOCR / Tesseract đọc chữ trong khung; ba cách tách hàng (dò nét chữ / mặt nạ / cắt ngang dọc) | VietOCR hơn hẳn Tesseract ở mọi loại khung; tách hàng trên 546 ảnh: mặt nạ cắt vụn; cắt ngang dọc bản 4 (lọc vết theo cỡ chữ đo được, cắt cả chỗ mực thưa) hơn `split_rows` ở độ tự tin, perplexity, độ phủ kém 1,5; bỏ đổi cỡ ảnh (bản 5) kém bản 4 ở mọi số đo; bản 6 (ô nhiều dòng tách lại bằng `split_rows`) độ phủ bằng `split_rows` nhưng thêm ô rác ở nền sần; bản 7, 8 (ngưỡng cắt theo cỡ chữ của mảnh, vết quá to cắt riêng) đọc thêm vài dòng chữ to nhưng thêm ô rác ở hình, khung, con dấu, vẫn kém bản 4; **bản 9 (chọn dùng)**: bản 8 + nhận trang dọc rồi xoay, ô yếu lật 180° đọc lại, trang dọc / lộn ngược đọc ra đúng chữ (độ tự tin 80,6, có phần lệch lên vì chọn bản cao hơn); ngưỡng nhận tệp theo VietOCR: 79 / 80 / 85; cách tính độ tự tin chỉ tới dấu hết chữ: ba số đo tăng nhẹ, nhận thêm 3 ảnh |
| [evidence-labels](evidence-labels/) | Tự tìm nhãn cho từng box chữ từ grid mask và vị trí chữ (trong bảng dóng lên header, ngoài bảng xét trái và trên) | 22 trang có bảng, ảnh đúng chiều: đúng 15, một phần 4, hỏng 3 (mất đường kẻ header, kẻ nét đứt); ngoài bảng ra tốt. Đo thử cả luồng trên 30 ảnh lạ (Kết quả 8): gõ đúng ra Khớp 54%, Lệch oan 7,5%; gõ sai ra Khớp nhầm 3 / 410 |
| [ground-truth](ground-truth/) | Làm đáp án (box, giá trị, nhãn của mọi chữ trên giấy) để chấm pipeline | Tạm dừng: 476 / 546 ảnh (02/01/2027) |
| [photo-quality](photo-quality/) | Chấm pipeline trên 177 ảnh có đáp án; lọc ảnh lúc tải lên bằng ba số OCR hay thêm các mục đo cách chụp (nghiêng, chữ nhỏ, nét, sáng tối…) | Pipeline đúng cả khung, chữ, nhãn 65,9%, yếu nhất là nhãn; lọc bằng OCR 60 / 65 / 65 + nghiêng + chữ nhỏ: loại oan 2 ảnh thay vì 20, lọt 27 thay vì 19. Mới nhất, 465 ảnh: **bản 12 alpha + tìm header theo bố cục + nối bảng**, đúng cả khung, chữ, nhãn 67,4 lên **72,3** (mục 9). Chưa đưa vào app |
| [table-grid](table-grid/) | Vì sao grid mask sót kẻ, rớt ở bước nào; bốn cách đo cỡ chữ; bản nháp cách tìm kẻ mới | Chọn bản nháp (bản 10): lưới tốt hơn app ở 30 / 170 ảnh, kém hơn ở 6; đọc chữ giữ nguyên, đúng cả nhãn 65,9 lên 67,5. Mới nhất: **bản 12 alpha** (bản 12, đổi cách xoay trang ngược đầu), đã vào app. Đếm cả kẻ ngắn để cứu bảng 1 tới 2 hàng: lưới tốt hơn nhưng nhãn không hơn, chưa dùng |
| [pdf-text](pdf-text/) | PDF có sẵn lớp chữ: lấy chữ có sẵn thay VietOCR; ba cách dựng ô; phân loại trang chữ / scan | Chọn ghép ô từ vị trí chữ và tìm kẻ theo mép màu: bảng đủ vạch cột đúng 100% trên bộ mẫu tự tạo để riêng, khoảng 1 giây một trang; bảng không vạch cột, header hai tầng còn yếu. Chưa có bảng điểm PDF thật. Đã vào app |
| [form-pdf](form-pdf/) | Xuất đơn ra PDF: điền mẫu Word rồi đổi bằng LibreOffice; ba font thay Times New Roman | Dùng LibreOffice + `fonts-liberation2`: 32 mẫu đều đổi được, dàn trang như Times New Roman thật, 0,9 giây một lá. Đã vào app |

| Bộ mẫu | Có gì |
|---|---|
| [samples/vb2-2026-batch1-transcripts](samples/vb2-2026-batch1-transcripts/) | 546 ảnh bảng điểm VB2 2026 Đợt 1 |
