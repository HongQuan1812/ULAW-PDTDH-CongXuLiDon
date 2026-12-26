# Đọc chữ bằng VietOCR

Code thử, **chưa nối vào app**.

## Làm gì

Thử VietOCR thay Tesseract đọc chữ trong bảng điểm. VietOCR chỉ đọc mỗi lần một dòng, nên phải **tách hàng** trước (chia ảnh thành hàng, hàng thành cụm chữ) rồi mới đọc.

## So sánh gì

1. **Máy đọc** (25/12/2026): Tesseract (app đang dùng) / VietOCR bản nhanh `vgg_seq2seq` / bản nặng `vgg_transformer`, trên cùng ảnh sạch, 17 bảng điểm có đáp án (266 khung tên môn, 106 ô điểm, 87 khung cả dòng, 77 khung bốn dòng). Thêm: có cần tiền xử lí ảnh không.
2. **Cách tách hàng** (đang làm): `split_rows` (dò lại nét chữ trên ảnh) / `split_mask` (dùng mặt nạ vùng chữ, đường kẻ của bộ lọc cạnh), trên cả 546 ảnh [VB2 2026 Đợt 1](../samples/vb2-2026-batch1-transcripts/), không có đáp án nên chấm bằng ba số đo của app, perplexity (chữ có giống tiếng Việt thật không), thời gian.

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

**2. Cách tách hàng**: chưa có. Sẽ chạy qua dịch vụ `ai-vietocr` (và `ai-perplexity`) của ai-service.

## Tệp

| Tệp | Việc |
|---|---|
| `clean_pages.mts` | làm sạch ảnh cả trang bằng đúng mã của app, xuất kèm mặt nạ vùng chữ, đường kẻ |
| `split_rows.py` | tách hàng: dò nét chữ trên ảnh, gom thành hàng, cụm chữ |
| `split_mask.py` | tách hàng bằng mặt nạ (thay `split_rows.py`) |
| `read_frames.py` | cắt khung, tách hàng, VietOCR đọc, ghép lại (so máy đọc) |
| `score.py` | chấm khung tên môn và ô điểm theo đáp án |
| `read_pages.py` | đọc cả trang với hai cách tách hàng (so cách tách) |
| `measure_pages.mts` | ba số đo của app cho chữ VietOCR đọc |
| `perplexity.py` | perplexity của chữ đọc được (Qwen3-0.6B-Base) |
| `summarize.py` | gộp ba số đo, perplexity, thời gian của hai cách tách |

## Chạy lại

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
