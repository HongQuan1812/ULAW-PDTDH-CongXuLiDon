# Thực nghiệm đọc chữ trong ảnh (OCR)

Kết quả các lần so bộ xử lí ảnh (`api/src/ocr/clean/clean-page.ts`). Chỉ ghi số tổng hợp; ảnh thật, script đo và kết quả từng ảnh không lưu (ảnh có thông tin sinh viên).

Ba số đo, ngưỡng đạt lúc thực nghiệm (app nay dùng 60 / 65 / 65 cộng các mục đo cách chụp: `api/src/ocr/quality/page-verdict.ts`):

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

---

## 25/12/2026 · Xóa đường kẻ: cách của app / lọc cạnh / không xóa, và xếp lại chữ

Kế hoạch, cách chấm: [ocr-experiment-plan.md](ocr-experiment-plan.md).

**Bộ ảnh**: 50 ảnh rút ngẫu nhiên từ bộ 546 ảnh VB2 2026 Đợt 1 (42 có bảng kẻ, 8 không bảng). 12 ảnh mẫu báo riêng, vì bộ lọc cạnh đã được chỉnh trên các ảnh đó.

**Sáu pipeline**: chỉ khác bước xóa đường kẻ, các bước khác như app; mỗi ảnh đọc một lần (psm 1), lọc kí tự rác rồi mới chấm.

| Bước xóa đường kẻ | Giữ thứ tự Tesseract | Xếp lại theo vị trí |
|---|---|---|
| Cách app đang dùng | 1 | 4 |
| Lọc cạnh | 2 | 5 |
| Không xóa | 3 | 6 |

**Ba số đo** (độ tự tin / từ đúng cấu tạo / độ phủ chữ, trung bình; xếp lại chữ không đổi các số này):

| | App (1, 4) | Lọc cạnh (2, 5) | Không xóa (3, 6) |
|---|---|---|---|
| 50 ảnh VB2 | 74,7 / 86,5 / 76,0 | **78,8 / 88,1 / 81,5** | 71,3 / 84,6 / 63,5 |
| Kí tự rác đã lọc | 20,9% | **10,1%** | 16,6% |
| **Đạt** | 22 (44%) | **31 (62%)** | 8 (16%) |
| 42 ảnh có bảng: đạt | 17 | **27** | 4 |
| 8 ảnh không bảng: đạt | **5** | 4 | 4 |
| 7 ảnh mẫu có bảng: đạt | 3 | **6** | 2 |
| 5 ảnh mẫu không bảng: đạt | **3** | 2 | 2 |

Từng ảnh VB2, app so với lọc cạnh: chỉ lọc cạnh đạt 13 · chỉ app đạt 4.

Số ảnh đạt phụ thuộc cách đo độ phủ chữ: mỗi cách xóa kẻ để lại vết mực khác nhau nên mẫu số khác nhau. Đo cả hai trên cùng một ảnh chuẩn: ảnh của app thì 22 và 24, ảnh của lọc cạnh thì 26 và 31. Lọc cạnh vẫn hơn, nhưng khoảng cách nhỏ lại còn 2–5 ảnh.

**Độ có nghĩa** (%, trung bình; trong ngoặc: số dòng đúng cả tên lẫn điểm):

| | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| 10 ảnh VB2 | 47,0 (13,8) | 54,3 (20,4) | 40,6 (13,5) | 51,4 (22,8) | **63,8 (40,8)** | 40,8 (13,8) |
| 7 ảnh mẫu có bảng | 58,6 (33,6) | 57,1 (30,4) | 46,7 (17,9) | 60,1 (36,3) | **65,4 (47,0)** | 46,7 (17,9) |

Cách chấm: Claude đọc ảnh, chép đáp án các dòng đọc rõ (không phải mọi dòng trên ảnh), rồi máy so theo thang 1 / 0,5 / 0. Đúng tên = giống từ 80% sau khi bỏ dấu; đúng điểm = có đúng số trong 9 từ tiếp theo cùng dòng.

**Kết luận**

- **Đường kẻ có làm Tesseract đọc kém đi**: không xóa thì chỉ 4/42 ảnh có bảng đạt, xóa bằng cách của app được 17, bằng lọc cạnh được 27.
- **Lọc cạnh hơn cách của app trên ảnh có bảng**: độ tự tin cao hơn 5 điểm, rác còn dưới một nửa (22,6% → 9,3%).
- **Ảnh không bảng**: lọc cạnh kém hơn chút ở cả hai bộ, mỗi bộ ít hơn 1 ảnh đạt; số ảnh quá ít để kết luận.
- **Xếp lại chữ chỉ có ích nhiều khi đã xóa sạch kẻ**: số dòng đúng cả tên lẫn điểm tăng gấp đôi ở lọc cạnh (20,4% → 40,8%), tăng ít hơn ở cách của app, gần như không đổi khi không xóa kẻ.
- **Pipeline 5 tốt nhất nhưng vẫn chưa tin được điểm số**: trên 10 ảnh VB2, khoảng 59% số dòng vẫn thiếu hoặc sai điểm. Hai lỗi chính: Tesseract bỏ sót ô chỉ có số, và rớt dấu chấm (8.4 thành 84).
- **Lọc cạnh còn quá chậm và tốn RAM** ở bản thử (Python): trung bình khoảng 10 giây mỗi ảnh, lâu nhất 36 giây khi chạy nhiều ảnh song song; 8 ảnh cùng lúc vượt 5 GB RAM. Phải viết lại gọn hơn mới đưa vào app được.
- Một ảnh mẫu chụp ngang bị đọc ngược đầu sau khi lọc cạnh (Tesseract đoán sai hướng), chữ ra vô nghĩa.

**Giới hạn**: độ có nghĩa chỉ đo 10 ảnh VB2; chưa chạy cả luồng đọc lại của app nên số đạt ở đây không so thẳng với các lần trước. Script chấm được sửa một lần sau khi xem kết quả đầu, vì bắt đúng cả số tín chỉ, gắt hơn kế hoạch; thứ hạng pipeline 5 đứng đầu không đổi.

## 25/12/2026 · Lọc cạnh viết lại bằng TypeScript

Mã ở `api/src/ocr/erase-rules/`, chạy ở luồng riêng, chưa nối vào app. So với bản Python trên cùng 62 ảnh (50 ảnh văn bằng 2, 12 ảnh mẫu), cùng cách khử nhiễu, đọc, lọc rác:

| | Python | TypeScript |
|---|---|---|
| Điểm ảnh bị sửa trùng nhau | | 99,1–100% mỗi ảnh; ảnh Python để nguyên thì cũng để nguyên |
| Tự tin / từ có nghĩa / độ phủ (50 ảnh) | 78,8 / 88,1 / 81,5 | 78,8 / 88,1 / 81,5 |
| Số ảnh đạt (50 ảnh) | 31 | 31, đúng các ảnh đó |
| Số ảnh đạt (12 ảnh mẫu) | 8 | 8, đúng các ảnh đó |
| Thời gian mỗi ảnh | khoảng 10 giây, lâu nhất 36 | khoảng 4 giây, lâu nhất 5,7 |

RAM thêm lúc chạy: khoảng 470–570 MB một ảnh 12 MP, 940 MB khi hai ảnh cùng lúc; xong thì luồng tắt. Luồng chính của máy chủ không bị đứng (chậm nhất 2 ms).

## 25/12/2026 · Đọc chữ trong khung từ ảnh sạch, đo lại cả app

**Khung**: dựng từ đáp án 17 bảng điểm (10 văn bằng 2, 7 ảnh mẫu), giả khung người nộp kéo quanh tên môn, ô điểm, cả dòng. Vị trí khung suy từ chữ máy đọc cả trang, nên môn nào máy không thấy tên thì không có trong bộ thử. Tỉ lệ khung đọc đúng hoàn toàn (tên môn: bỏ dấu, hoa thường như khi so đoạn trích):

| Khung | Số khung | Cách cũ: cắt ảnh gốc rồi xử lí | Mới: cắt từ ảnh sạch, lọc rác |
|---|---|---|---|
| Tên môn | 266 | 56,0% | 77,1% |
| Ô điểm | 106 | 30,2% | 75,5% |
| Cả dòng (tên, số tín chỉ, điểm) | 87 | 46,0% | 63,2% |
| Bốn dòng, tính từng dòng | 77 khung | 23,4% | 50,0% |

- Đổi lại cỡ chữ theo từng khung hầu như không hơn (chênh dưới 3 điểm, lúc hơn lúc kém) mà chậm hơn: không làm.
- Xếp lại chữ theo vị trí: Tesseract thường đã đọc đúng hàng, nên chênh rất ít (cả dòng 63,2% → 62,1%, bốn dòng 50,0% → 50,3%; thử thêm 62 khung kéo lệch trên một ảnh, thứ tự đổi ở 7 khung). Vẫn đưa vào app theo yêu cầu, để khung nhiều dòng luôn theo hàng.
- Lọc rác giữ nguyên âm đứng một mình (ý, y, ở) và chữ hoa đứng một mình.

**Đo chất lượng cả trang bằng luồng thật của app** (đọc tối đa ba lần), số ảnh đạt:

| | Cũ | Mới |
|---|---|---|
| 50 ảnh văn bằng 2 | 29 | 41, không ảnh nào từ đạt thành không đạt |
| 12 ảnh mẫu | 8 | 8 (thêm 2, mất 2 ảnh) |

## 25/12/2026 · Đọc chữ trong khung: VietOCR thay Tesseract, có và không tiền xử lí

**Bộ khung**: như lần đo trên (17 bảng điểm: 266 khung tên môn, 106 ô điểm, 87 khung cả dòng, 77 khung bốn dòng). Khung vẫn dựng theo chữ Tesseract tìm thấy.

**VietOCR** 0.3.13, trọng số có sẵn, chạy CPU: bản nhanh `vgg_seq2seq`, bản nặng `vgg_transformer`. VietOCR chỉ đọc được mỗi lần một dòng, nên khung nhiều dòng, nhiều cột phải **tách hàng** trước: tìm các nét chữ, gom thành hàng, cắt mỗi cụm chữ thành một ảnh, đọc từng ảnh rồi ghép lại. Khung chỉ có một cụm chữ thì đưa nguyên khung.

### Hai pipeline so với nhau

Phần làm sạch ảnh giống hệt nhau, từ lúc đọc chữ trở đi thì khác, không chỉ là đổi máy đọc:

| Bước | Tesseract (app đang dùng) | VietOCR (bản thử) |
|---|---|---|
| 1. Làm sạch cả trang | xoay theo hướng chụp · xám · đổi cỡ chữ về 32 px · làm sáng nền · xóa kẻ bằng lọc cạnh · khử nhiễu | như bên |
| 2. Cắt khung từ ảnh sạch | có, thêm viền trắng | có, không thêm viền |
| 3. **Tách hàng, tách cụm chữ** | không có bước riêng: Tesseract tự tìm dòng | **bước mới**, chạy trước khi đọc |
| 4. Đọc chữ | cả khung một lần (psm 6) | từng cụm chữ một |
| 5. Lọc kí tự rác | có | không |
| 6. Xếp chữ theo hàng | xếp lại sau khi đọc, theo vị trí từng từ | không cần: ghép theo hàng đã tách ở bước 3 |
| 7. Không ra chữ nào | đọc lại từ ảnh chưa làm sáng nền | không đọc lại |

### Kết quả trên cùng ảnh sạch

Tỉ lệ khung đọc đúng hoàn toàn (%); bốn dòng tính từng dòng:

| Khung | Tesseract (app) | VietOCR bản nhanh | VietOCR bản nặng |
|---|---|---|---|
| Tên môn, bỏ dấu (như khi so đoạn trích) | 77,1 | **93,2** | 92,9 |
| Tên môn, đúng cả dấu (bỏ qua hoa thường, dấu câu, khoảng trắng) | 65,8 | 82,0 | **84,6** |
| Tên môn, tính từng chữ cái có dấu | 92,8 | 96,4 | 96,6 |
| Ô điểm | 75,5 | **100** | 99,1 |
| Cả dòng (tên, số tín chỉ, điểm) | 62,1 | **95,4** | 94,3 |
| Bốn dòng | 50,3 | 91,9 | 91,9 |

Bản nhanh, một nhân CPU: khung một dòng khoảng 0,05–0,2 giây, khung bốn dòng khoảng 1 giây; bản nặng chậm gấp 2–3 lần. RAM bản nhanh khoảng 900 MB.

### Có cần tiền xử lí không (bản nhanh)

| Ảnh đưa cho VietOCR đọc | Ảnh dùng để tách hàng | Tên môn, bỏ dấu | Tên môn, đúng cả dấu | Ô điểm | Cả dòng | Bốn dòng |
|---|---|---|---|---|---|---|
| Ảnh gốc | không tách | 93,6 | 84,2 | 100 | | |
| Đổi cỡ, làm sáng nền, còn kẻ | không tách | 96,6 | 85,3 | 100 | | |
| Ảnh sạch | không tách | 96,6 | 83,1 | 100 | | |
| Ảnh gốc | ảnh gốc | 86,1 | 78,6 | 100 | 66,7 | 57,5 |
| Ảnh gốc | ảnh sạch | 90,6 | 82,3 | 100 | 94,3 | 89,3 |
| Ảnh sạch | ảnh sạch | 93,2 | 82,0 | 100 | 95,4 | 91,9 |

### Kết luận

- **Pipeline VietOCR hơn hẳn pipeline Tesseract** trên cùng ảnh sạch, ở mọi loại khung. Khung nhiều dòng, nhiều cột là điểm của cả tách hàng lẫn VietOCR, không riêng máy đọc.
- **Bản thân VietOCR gần như không cần tiền xử lí**: đọc thẳng ảnh gốc chỉ kém 0–3 điểm.
- **Bước tách hàng thì cần ảnh sạch**: tách trên ảnh gốc, khung bốn dòng còn 57,5%.
- Chưa đạt 90%: tên môn đúng cả dấu. Lỗi thường gặp là sai một dấu, nhiều ở ảnh mờ.

**Giới hạn**: bước tách hàng được chỉnh ngay trên bộ khung này và chỉnh theo ảnh sạch, nên các số có tách hàng có thể đẹp hơn thực tế, và số tách trên ảnh gốc có thể thấp hơn mức làm được nếu có cách tách khác. Chưa đo trên bảng điểm mới. Chưa đưa vào app.

## 27/12/2026 · Tách hàng: dò nét chữ / mặt nạ, trên 546 ảnh

So `split_rows` với tách theo mặt nạ + đường kẻ trên 546 bảng điểm VB2 2026 Đợt 1, qua dịch vụ `ai-vietocr`, `ai-perplexity`. Chưa kết luận: ba số đo của app nghiêng về `split_rows`, perplexity nghiêng về mặt nạ. Số, cách chạy: [experiments/vietocr/README.md](../experiments/vietocr/README.md), mục Kết quả 2.

Cùng ngày, cách thứ ba **cắt ngang / dọc** theo khe trống (cỡ chữ cố định 32 px): chưa hơn `split_rows` (độ tự tin 72,4 / 76,4; từ đúng 87,7 / 87,9; độ phủ 68,3 / 91,0). Lỗi chính: hai dòng không có dòng điểm ảnh trống ở giữa (ảnh nghiêng, dấu chạm nhau, nền quanh tờ giấy đầy vết) thành một ô nhiều dòng (7,2% ô), VietOCR đọc kém. README thực nghiệm, mục Kết quả 3.

Bản 2 lấy vết mực trên ảnh sạch (như `split_rows`) thay vết chữ: từ đúng 88,9 (hơn `split_rows` 87,9), độ tự tin 73,9, độ phủ 79,2 (vẫn kém 91,0); ô nhiều dòng còn 4%, do vùng ngoài bảng rộng cả trang, vết mực ở mép ảnh lấp khe giữa hai dòng. Mục Kết quả 3b.

Bản 3 cắt lặp (mỗi mảnh cắt ra lại thu về khung vết mực của nó và cắt tiếp đến khi hết khe): độ tự tin 75,2, từ đúng 88,5, độ phủ 85,1 (`split_rows`: 76,4 / 87,9 / 91,0); ô nhiều dòng còn 2,4%. Mục Kết quả 3c.

Bản 4 lọc vết bằng `find_letters` / `is_letter` của `split_rows` (cỡ chữ đo trên từng ảnh) và hết khe trống thì cắt ngang ở chỗ mực thưa: độ tự tin 77,2, từ đúng 88,3, độ phủ 89,5, perplexity 64,8 (`split_rows`: 76,4 / 87,9 / 91,0 / 70,3); ô nhiều dòng 0,7%. Lần đầu hơn `split_rows` ở độ tự tin, perplexity; độ phủ còn kém 1,5. Mục Kết quả 3d.

Bản 5 bỏ bước đổi cỡ ảnh cho chữ về 32 px, cắt như bản 4: kém bản 4 ở mọi số đo (độ tự tin 74,8, từ đúng 87,1, độ phủ 87,1, perplexity 70,0; ô nhiều dòng 1,3%). Ảnh nhỏ thì chữ nhỏ, mất chữ; tiêu đề chữ to bị bỏ. Giữ đổi cỡ. Mục Kết quả 3e.

Bản 6 lấy bản 4, ô cao hơn 110 px tách lại bằng `split_rows`: độ phủ 91,1 (bằng `split_rows`), độ tự tin 76,8 (bản 4: 77,2), perplexity 68,3, ô nhiều dòng 0,19%. Đoạn văn tách được từng dòng, nhưng ô to trên nền sần thành hàng trăm ô rác. Mục Kết quả 3f.

Bản 7 đo cỡ chữ trong từng mảnh để đặt ngưỡng cắt, vết quá to (> 2,2 L) cắt thêm một lượt riêng theo L to: độ tự tin 76,7, từ đúng 88,4, độ phủ 90,6, perplexity 65,9. Bản 8 như bản 7 nhưng chỉ khe dọc theo L mảnh (1,8 L): độ tự tin 76,5, từ đúng 88,5, độ phủ 90,5, perplexity 65,3, ít ô hơn bản 7. Vài dòng chữ to đọc được ("SCORE CERTIFICATE", "Tốt nghiệp theo quyết định số…"), nhưng lượt 2 thêm ô rác ở hình, khung, con dấu, nền gỗ (86% ô cao mới đọc ra ≤ 3 kí tự), nên vẫn kém bản 4. Mục Kết quả 3g, 3h.

Bản 9 (chọn dùng) lấy bản 8, thêm bước nhận trang dọc rồi xoay trái 90°; ô tự tin dưới 0,5 lật 180° đọc lại, giữ bản tự tin cao hơn: độ tự tin 80,6, từ đúng 91,3, độ phủ 95,0, perplexity 63,8. Trang chụp dọc, trang lộn ngược đọc ra đúng chữ; số đo có phần lệch lên vì chọn bản cao hơn trong hai lần đọc (cả ô rác cũng nhích lên). Trang lộn ngược còn sót: VietOCR đọc chữ lộn ngược vẫn tự tin ≥ 0,5. Mục Kết quả 3i.

## 28/12/2026 · Ngưỡng nhận tệp theo VietOCR, cách tính độ tự tin mới

Chốt ngưỡng 79 / 80 / 85 cho VietOCR (nhận 417 / 546 ảnh). Độ tự tin chỉ tính tới dấu hết chữ: 81,0 / 91,5 / 95,2 (đang chạy: 80,6 / 91,3 / 95,1), nhận 420 ảnh. README thực nghiệm, mục Kết quả 3j.
