# Đọc chữ bằng VietOCR

Code thử, **chưa nối vào app**.

## Làm gì

Thử VietOCR thay Tesseract đọc chữ trong bảng điểm. VietOCR chỉ đọc mỗi lần một dòng, nên phải **tách hàng** trước (chia ảnh thành hàng, hàng thành cụm chữ) rồi mới đọc.

## So sánh gì

1. **Máy đọc** (25/12/2026): Tesseract (app đang dùng) / VietOCR bản nhanh `vgg_seq2seq` / bản nặng `vgg_transformer`, trên cùng ảnh sạch, 17 bảng điểm có đáp án (266 khung tên môn, 106 ô điểm, 87 khung cả dòng, 77 khung bốn dòng). Thêm: có cần tiền xử lí ảnh không.
2. **Cách tách hàng** (27/12/2026): `split_rows` (dò lại nét chữ trên ảnh) / `split_mask` (dùng mặt nạ vùng chữ, đường kẻ của bộ lọc cạnh), trên cả 546 ảnh [VB2 2026 Đợt 1](../samples/vb2-2026-batch1-transcripts/), không có đáp án nên chấm bằng ba số đo của app, perplexity (chữ có giống tiếng Việt thật không), thời gian. Đọc chữ và chấm perplexity **qua dịch vụ** `ai-vietocr` (CPU), `ai-perplexity` (GPU) của ai-service, đúng lớp RAM: script ở đây không tự nạp model.
3. **Tách hàng kiểu cắt**: cách thứ ba, cắt ngang / dọc thay vì gom (mục [Tách hàng kiểu cắt](#tách-hàng-kiểu-cắt)), so với `split_rows`, `split_mask` như mục 2.

## Tên gọi

| Tên | Là gì | Có ở bước nào |
|---|---|---|
| **Vết chữ** | các điểm ảnh vụn mà bước xóa kẻ coi là nét chữ, để không xóa nhầm (`findLetterZones` của app; tệp `letters/` của `clean_pages.mts`) | xóa kẻ (app, giữ nguyên) |
| **Mặt nạ kẻ** | đường kẻ bảng đã xóa (tệp `grid/`) | xóa kẻ (app, giữ nguyên) |
| **Mặt nạ chữ** | các **hình chữ nhật** che lên vùng chữ, mỗi hình là một ô đưa VietOCR đọc | tách hàng |

Lúc xóa kẻ **chưa có mặt nạ chữ**. Vết chữ không phải mặt nạ chữ: chỉ là thông tin để biết chỗ nào có chữ.

## Tách hàng kiểu cắt

Thay đổi chỉ ở bước tách hàng; bước xóa kẻ của app giữ nguyên (đang tốt). Cỡ chữ lấy cố định **32 px** (app đã đổi cỡ ảnh cho chữ về cỡ này), không đo lại.

```
Vào: vết chữ, mặt nạ kẻ

1. Lọc vết: giữ vết đủ lớn (khung bao cao hoặc rộng ≥ 11 px, 0,35 cỡ chữ),
   hoặc vết nhỏ nằm gần vết lớn: khe ngang < 32 px VÀ khe dọc < 32 px giữa hai khung bao
   (dấu, dấu chấm); bỏ phần còn lại (vết bẩn, hạt nhiễu)
2. Vùng ban đầu: đường kẻ chia trang thành các vùng hình chữ nhật (ô bảng, phần ngoài bảng)
3. Cắt ngang: trong mỗi vùng, dòng điểm ảnh không có vết là khe → cắt ở các khe → các hàng;
   dải mỏng hơn 16 px (thường là dấu) nhập vào hàng có khe nhỏ hơn, hai khe bằng nhau thì nhập hàng dưới
4. Cắt dọc: trong mỗi hàng, khe trống rộng ≥ 51 px (1,6 cỡ chữ) → cắt → các ô
5. Thu mỗi ô về sát các vết bên trong, chừa viền cho dấu → mỗi ô là một hình chữ nhật của mặt nạ chữ
```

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

## Tệp

| Tệp | Việc |
|---|---|
| `clean_pages.mts` | làm sạch ảnh cả trang bằng đúng mã của app, xuất kèm mặt nạ vùng chữ, đường kẻ |
| `split_rows.py` | tách hàng: dò nét chữ trên ảnh, gom thành hàng, cụm chữ |
| `split_mask.py` | tách hàng bằng mặt nạ (thay `split_rows.py`) |
| `read_frames.py` | cắt khung, tách hàng, VietOCR đọc, ghép lại (so máy đọc) |
| `score.py` | chấm khung tên môn và ô điểm theo đáp án |
| `read_pages.py` | gửi cả trang cho `ai-vietocr`, mỗi trang hai lần (`split=rows`, `split=mask`) (so cách tách) |
| `measure_pages.mts` | ba số đo của app cho chữ VietOCR đọc |
| `split_cut.py` | tách hàng kiểu cắt (mục Tách hàng kiểu cắt) |
| `read_cut.py` | tách kiểu cắt rồi VietOCR đọc, chạy trong container tạm dựng từ image `ai-vietocr:cpu`; ghi thêm khóa `cut` vào kết quả của `read_pages.py` |
| `perplexity.py` | gửi chữ đọc được cho `ai-perplexity` (Qwen3-0.6B-Base), lấy perplexity mỗi trang |
| `summarize.py` | gộp ba số đo, perplexity của ba cách tách (`rows`, `mask`, `cut`) |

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
