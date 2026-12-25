# Thực nghiệm đọc chữ trong ảnh (OCR)

Kết quả các lần so bộ xử lí ảnh (`api/src/ocr/prepare-image.ts`). Chỉ ghi số tổng hợp; ảnh thật, script đo và kết quả từng ảnh không lưu (ảnh có thông tin sinh viên).

Ba số đo, ngưỡng đạt (`ocrIssue` trong `shared/src/api-contract/ocr.ts`):

| Số đo | Ý nghĩa | Ngưỡng |
|---|---|---|
| Độ tự tin | độ tự tin trung bình Tesseract báo | ≥ 75 |
| Từ đúng cấu tạo | phần từ là âm tiết tiếng Việt hoặc trông như từ tiếng Anh | ≥ 80 |
| Độ phủ chữ | phần nét chữ trên ảnh đã đọc ra | ≥ 80 |

**Đạt** = qua cả ba ngưỡng (cổng nhận ảnh). **Lần đầu** = chỉ lần đọc đầu tiên, không phụ thuộc ngưỡng. **Sau cả luồng** = chạy đúng luồng thật: chưa đạt thì đọc lại, lấy lần đầu tiên đạt, không lần nào đạt thì lấy lần đầu.

---

## 24/12/2026 · Pipeline cũ / mới / mới + histogram

**Bộ ảnh**: 546 ảnh bảng điểm sinh viên nộp (VB2 2026 Đợt 1): 448 jpg, 87 jpeg, 11 png. Ảnh chụp điện thoại và scan, nhiều ảnh nghiêng, tối, bóng đổ, chụp trên bàn.

**Ba bản so**, cùng hàm chấm `measurePage`, cùng ngưỡng 75 / 80 / 80:

| Bản | Bộ xử lí ảnh | Thứ tự đọc |
|---|---|---|
| Cũ (commit `621b726`) | xoay EXIF · xám · OSD (trên ảnh phóng ×2) · làm sáng nền (nhòe 40, nền về 235) · xóa đường kẻ ≥ max(60 px, cạnh dài / 25) · Gaussian 0,7 | psm 1 → phóng ×2 psm 12 → phóng ×3 psm 12 → ảnh xám thô psm 1 (tối đa 4 lần) |
| Mới (commit `beea183`) | xoay EXIF · xám · đo cỡ chữ · đổi cỡ cho chữ ≈ 32 px · OSD · làm sáng nền · xóa đường kẻ ≥ 96 px · median 3 + Gaussian 0,7 | psm 1 → psm 12 cùng ảnh → ảnh chưa làm sáng nền psm 1 (tối đa 3 lần) |
| Mới + histogram | như Mới, chỉ thay bước làm sáng nền bằng cân bằng histogram toàn ảnh (bước đo cỡ chữ giữ nguyên) | như Mới |

**Kết quả** (độ tự tin / từ đúng cấu tạo / độ phủ chữ, trung bình 546 ảnh):

| | Cũ | Mới | Mới + histogram |
|---|---|---|---|
| Lần đầu | 71,4 / 83,5 / 74,8 | 72,9 / 84,1 / 78,7 | 42,0 / 61,9 / 25,1 |
| Đạt ngay lần đầu | 192 (35%) | 230 (42%) | 8 (1%) |
| Sau cả luồng | 73,0 / 84,4 / 76,5 | **74,5 / 84,7 / 80,6** | 43,0 / 62,5 / 26,2 |
| **Đạt sau cả luồng** | 257 (47%) | **357 (65%)** | 27 (5%) |
| Thời gian mỗi ảnh (trung bình · trung vị) | 5,1 s · 4,5 s | 8,0 s · 6,9 s | 11,6 s |
| Số lần đọc trung bình | 1,82 | 1,93 | 2,96 |

Histogram: 38 ảnh Tesseract đọc quá 30 giây bị dừng (ở cổng là lỗi 503), tính là không đạt; số trung bình tính trên 508 ảnh còn lại.

**Lí do không đạt** (sau cả luồng):

| | Cũ | Mới | Mới + histogram |
|---|---|---|---|
| Chữ nát, không chắc (độ tự tin < 75 hoặc từ đúng cấu tạo < 80) | 213 | 155 | 431 |
| Bỏ sót chữ (độ phủ < 80) | 73 | 30 | 29 |
| Không có chữ | 3 | 4 | 21 |
| Đọc quá lâu | 0 | 0 | 38 |

**Từng ảnh, Cũ so với Mới**: cả hai đạt 238 · chỉ Mới đạt 119 · chỉ Cũ đạt 19 · cả hai trượt 170.

**Kết luận**

- Mới đạt nhiều hơn Cũ 100 ảnh (47% → 65%). Tăng nhiều nhất ở độ phủ chữ: bỏ sót chữ giảm từ 73 còn 30 ảnh.
- Mới chậm hơn khoảng 2–3 giây mỗi ảnh (chưa đo nguyên nhân; có thể do ảnh chữ nhỏ được phóng to cho chữ về 32 px nên Tesseract đọc lâu hơn).
- Cân bằng histogram toàn ảnh thay cho làm sáng nền thì hỏng hẳn (5% đạt): nền giấy, bóng đổ bị kéo giãn cùng chữ, thành vết mực rác; Tesseract đọc ra chữ rác hoặc chạy quá giờ.
- Còn 35% ảnh trượt với bản Mới, phần lớn vì chữ nát, không chắc (155 ảnh).

Cách chạy (để chạy lại khi cần): build target `dev` của `api/Dockerfile` (có Tesseract), chép code cũ bằng `git show 621b726:api/src/ocr/prepare-image.ts`, viết script tạm trong `api/` gọi bộ xử lí ảnh + `measurePage` + `ocrIssue`, gắn thư mục ảnh vào container chỉ đọc; 8 ảnh song song (thời gian chỉ để so giữa các bản, máy chủ chạy 2 ảnh song song).

---

## 25/12/2026 · Pipeline mới: có OSD / bỏ OSD

**Bộ ảnh**: như lần 24/12/2026 (546 ảnh).

**Hai bản so**, cùng thứ tự đọc của bản Mới (psm 1 → psm 12 → ảnh chưa làm sáng nền psm 1), cùng ngưỡng 75 / 80 / 80:

| Bản | Bộ xử lí ảnh |
|---|---|
| Có OSD (bản Mới, commit `beea183`; số lấy từ lần 24/12/2026) | 8 bước: xoay EXIF · xám · đo cỡ chữ · đổi cỡ · **OSD đoán hướng, xoay** · làm sáng nền · xóa đường kẻ · khử nhiễu |
| Bỏ OSD | như trên, bỏ bước 5 (OSD); ảnh chụp ngang / ngược đọc nguyên hướng |

**Kết quả** (độ tự tin / từ đúng cấu tạo / độ phủ chữ, trung bình 546 ảnh):

| | Có OSD | Bỏ OSD |
|---|---|---|
| Lần đầu | 72,9 / 84,1 / 78,7 | 73,2 / 84,6 / 78,9 |
| Đạt ngay lần đầu | 230 (42%) | 228 (42%) |
| Sau cả luồng | 74,5 / 84,7 / 80,6 | 75,0 / 85,4 / 80,8 |
| **Đạt sau cả luồng** | **357 (65,4%)** | **353 (64,7%)** |
| Thời gian mỗi ảnh (trung bình) | 8,0 s | 6,6 s |

**Kết luận**

- Bỏ OSD nhanh hơn khoảng 1,4 giây mỗi ảnh (17%), đạt ít hơn 4 ảnh.
- Điểm trung bình gần như bằng nhau, bỏ OSD nhỉnh hơn chút (có thể OSD thỉnh thoảng đoán sai, xoay hỏng ảnh vốn đã đứng).
- 4 ảnh hụt có lẽ là ảnh chụp ngang / ngược chỉ OSD xoay lại được; chưa kiểm từng ảnh (lần 24/12/2026 không lưu kết quả từng ảnh).
- Đã chọn bỏ OSD (25/12/2026): bộ xử lí ảnh còn 7 bước.

Cách chạy: như lần 24/12/2026, script tạm gọi `normalizeImage` → `prepareImage` (bỏ `turnUpright` của `ocr.service`) rồi đọc theo thứ tự trên; 8 ảnh song song.
