# Thực nghiệm

Mỗi thực nghiệm một thư mục, README ghi: làm gì, so sánh gì, kết quả. Mẫu thử ở `samples/`, kết quả chạy ở `<thực nghiệm>/out/`: **không lên git** (thông tin sinh viên), chỉ README lên git.

Các thực nghiệm làm thẳng trên app (pipeline, OSD, xoá đường kẻ…) ghi ở [docs/ocr-experiments.md](../docs/ocr-experiments.md).

| Thực nghiệm | So sánh | Kết quả |
|---|---|---|
| [vietocr](vietocr/) | VietOCR / Tesseract đọc chữ trong khung; ba cách tách hàng (dò nét chữ / mặt nạ / cắt ngang dọc) | VietOCR hơn hẳn Tesseract ở mọi loại khung; tách hàng trên 546 ảnh: `split_rows` vẫn tốt nhất; mặt nạ cắt vụn; cắt ngang dọc gọn nhưng dòng sát nhau dính thành một ô |

| Bộ mẫu | Có gì |
|---|---|
| [samples/vb2-2026-batch1-transcripts](samples/vb2-2026-batch1-transcripts/) | 546 ảnh bảng điểm VB2 2026 Đợt 1 |
