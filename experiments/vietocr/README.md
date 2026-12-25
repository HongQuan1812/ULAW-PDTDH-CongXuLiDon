# Bản thử VietOCR

Code thử đọc chữ trong khung trích bằng VietOCR, **chưa nối vào app**. Kết quả: [docs/ocr-experiments.md](../../docs/ocr-experiments.md), mục "VietOCR thay Tesseract".

| Tệp | Việc |
|---|---|
| `clean_pages.mts` | làm sạch ảnh cả trang bằng đúng mã của app |
| `split_rows.py` | tách hàng: chia khung thành từng dòng, từng cụm chữ |
| `read_frames.py` | cắt khung, tách hàng, VietOCR đọc, ghép lại |
| `score.py` | chấm khung tên môn và ô điểm |

## Chạy lại

1. Ảnh bảng điểm và tệp khung có thông tin sinh viên, **không đưa lên git**. Tự chép ảnh vào thư mục ngoài repo.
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
