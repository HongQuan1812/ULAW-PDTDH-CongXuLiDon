# Kế hoạch

Các giai đoạn, việc đã xong (✓) đã bỏ khỏi đây; chi tiết xem git log và code.

## Đoạn trích minh chứng (đã làm đủ 10 bước, nhánh `doan-trich-minh-chung`)

Thay cho cách cũ "AI đọc hết ảnh rồi ép về bảng" (nhánh `doc-chu-trong-anh`: giấy tờ không có cấu trúc, tách trường chỉ đúng 43%).
Cách mới: người soạn loại đơn nói trước **cần xác minh thông tin nào**; người nộp tự chỉ chỗ thông tin đó trên tệp (đoạn trích, như QLCV); máy đọc lại đúng chỗ đó để so.

```
Soạn loại đơn                       Nộp đơn
Câu Tải tệp                         Chọn ảnh / PDF ─▶ đo chất lượng (đủ ngưỡng mới nhận)
  Thông tin cần xác minh:             ─▶ mỗi thông tin kéo một khung trên tệp
   • Họ tên     (Chữ)                 ─▶ máy đọc chữ trong khung (bản 1), người nộp sửa nếu cần (bản 2)
   • Số CCCD    (Số)                  ─▶ đủ mọi thông tin mới gửi được
   • Ngày sinh  (Ngày)              Xử lí đơn: thấy khung trên tệp, hai bản chữ, nhãn Khớp / Lệch
```

### Luật

- **Thông tin cần xác minh** (key) thuộc câu Tải tệp: tên + **kiểu** Chữ / Số / Ngày. Câu có key vẫn nhận mọi đuôi người soạn chọn. Trích được trên **ảnh (JPG, PNG), PDF, Word .docx**; Word .doc cũ (trình xem không mở được) tải lên được, không trích được.
- **Câu không có key thì như cũ** (như `main`): không đo chất lượng, không trích, tải tệp tự do.
- **Mỗi key đúng một đoạn trích**, ở tệp nào của câu đó cũng được. Thiếu key thì không gửi được đơn.
- **Đo chất lượng** lúc chọn tệp (chỉ câu có key), phải đạt cả ba: độ tự tin ≥ **75**, từ đúng cấu tạo ≥ **80**, độ phủ chữ ≥ **80** (hạ từ 80 / 85 / 85). Không đạt thì không nhận, yêu cầu tải lại.
  - Ảnh: bộ xử lí ảnh 7 bước, dùng chung cho đo chất lượng và đọc khung: xoay theo hướng chụp · xám · đo cỡ chữ · đổi cỡ ảnh cho chữ về cỡ chuẩn · làm sáng nền · xóa đường kẻ (≥ 3 lần cỡ chữ) · khử nhiễu (median, Gaussian). Bỏ phóng to ×2, ×3, bỏ đoán hướng trang (OSD); đọc lại kiểu rời rạc, rồi ảnh chưa làm sáng nền. Bỏ phần tách trường dữ liệu (`paper-data.ts`) và khối chữ đọc được dưới ô tệp.
  - PDF: máy chủ **phân loại từng trang** (poppler `pdftotext`): trang có lớp chữ là **trang chữ**, đạt sẵn; trang không có chữ là **trang scan**, đổi thành ảnh (`pdftoppm`) rồi đo như ảnh. Trang scan nào không đạt thì không nhận, báo số trang.
- **Cách trích theo chỗ có chữ hay không** (không theo đuôi tệp):

  | Tệp / trang | Cách trích | Đoạn trích lưu | Chữ máy (bản 1) |
  |---|---|---|---|
  | PDF trang chữ, Word .docx | **Bôi đen chữ** | trang (Word: 1), đoạn chữ, lần xuất hiện thứ mấy | chính đoạn bôi đen; máy chủ kiểm đoạn đó có thật ở trang đó (PDF: `pdftotext`) / trong tệp (Word: đọc chữ của .docx), không có thì để trống |
  | Ảnh, PDF trang scan | **Kéo khung** | trang (ảnh: 1), khung `[x, y, rộng, cao]` theo %, góc xoay | ảnh sạch → các ô trong khung → VietOCR (mục Đưa VietOCR vào app) |

- **Phóng to, thu nhỏ** (nút − 100% + của trình xem): khung và chỗ tô chữ nằm trong lớp đang phóng, to nhỏ đúng chỗ theo.
- **Chữ người nộp** (bản 2): điền sẵn bằng bản 1, sửa được.
- **Máy chủ đọc lại bản 1 lúc gửi / sửa đơn**, không tin chữ máy đọc trình duyệt gửi lên: khung đọc từ ảnh sạch do chính máy chủ tạo (hết hạn thì tạo lại từ bản gốc), bôi đen kiểm trong bản gốc.
- **So khớp** (`shared`, theo kiểu key), chuẩn hoá cả hai bản rồi so bằng nhau:
  - Chữ: bỏ dấu (cả `đ` → `d`), chữ thường, bỏ kí tự không phải chữ / số, gộp khoảng trắng, bỏ khoảng trắng hai đầu.
  - Số: chỉ giữ chữ số; bản máy đọc đổi chữ hay nhầm trước (O, o → 0; I, l, | → 1).
  - Ngày: đọc ngày / tháng / năm với mọi dấu ngăn (`/ - .` khoảng trắng, "ngày … tháng … năm …"), so theo `YYYY-MM-DD`; không đọc được ngày thì so như Số.
  - Kết quả: **Khớp** · **Lệch** · **Không đọc được** (máy không đọc ra chữ nào).
- **Lệch chỉ gắn cờ** cho người xử lí đơn, không chặn gửi.
- Ảnh hiện cho người nộp, người xử lí là **ảnh gốc** (xoay được như trình xem hiện có); khung lưu theo ảnh gốc, máy chủ xoay vùng cắt theo hướng người nộp đã xoay rồi mới đọc. Ảnh sạch chỉ giữ tạm (mục Luồng tệp), không lưu theo đơn.

### Luồng tệp (máy chủ: bước 7, giao diện: bước 8)

Áp dụng cho **mọi tệp đi kèm form**: ảnh, PDF, Word của đơn (nộp, sửa đơn, câu có key hay không), mẫu Word / Excel ở trình soạn loại đơn. Một cơ chế tải tệp chung, không có luồng riêng cho ảnh.

```
Chọn tệp      ─▶ bản gốc lên vùng tạm ─▶ (câu có key) xử lí, đo; không đạt: xóa, báo tải lại
Kéo khung     ─▶ gửi mã tệp + vị trí khung ─▶ cắt từ ảnh sạch, đọc chữ
Nộp / Lưu     ─▶ chờ 10 giây, không gửi lại tệp (tệp chưa tải xong thì đợi)
  Hoàn tác    ─▶ giữ nguyên tệp tạm, ảnh sạch, đoạn trích
  hết 10 giây ─▶ lưu đơn: bản gốc chuyển sang vùng thật, xóa ảnh sạch
```

| Khi nào | Bản gốc ở vùng tạm | Ảnh sạch |
|---|---|---|
| Hoàn tác | giữ | giữ |
| Lưu xong | chuyển sang vùng thật | xóa |
| Không đạt chất lượng | xóa | xóa |
| Gỡ tệp; sửa đơn: Bỏ thay đổi, rời trang | xóa | xóa |
| 10 phút không dùng tới | xóa | xóa |

- **Vẫn chưa lưu gì** khi mới chọn tệp: vùng tạm không phải là đã lưu, chỉ Nộp / Lưu mới lưu.
- **Ảnh sạch luôn đi theo bản gốc**, chỉ có ở câu có key: ảnh → một ảnh sạch; PDF trang scan → mỗi trang một ảnh sạch; PDF trang chữ, Word → không có (trích bằng bôi đen). Xử lí một lần, không xử lí lại mỗi khung.
- **Hạn 10 phút** (thay cho 1 giờ), máy chủ tính từ lần cuối có yêu cầu dùng tới tệp (tải lên, kéo khung, nộp); máy chủ không biết người nộp còn đang soạn hay không. Bộ dọn chạy mỗi phút (thay cho 10 phút).
- **Tệp hết hạn mà form còn mở**: lần dùng kế tiếp máy chủ báo hết hạn, trình duyệt tự gửi lại bản gốc nó đang giữ rồi làm tiếp, người nộp không phải chọn lại. Tải lại trang, đóng tab thì mất phần đang soạn, như hiện nay.
- **Sửa đơn đã nộp**: bản gốc đã ở vùng thật; kéo lại khung thì máy chủ tạo ảnh sạch từ bản gốc đó một lần, lưu xong hoặc hết 10 phút thì xóa ảnh sạch, không động tới bản gốc.
- **Quyền**: chỉ người tải dùng được mã tệp tạm; tệp của đơn thì phải sửa được đơn đó.

### Xử lí ảnh, đọc chữ

Theo pipeline 5 của thực nghiệm (`docs/ocr-experiment-plan.md`, kết quả ở `docs/ocr-experiments.md`):

- **Lọc cạnh** thay bước xóa đường kẻ (≥ 3 lần cỡ chữ) của bộ xử lí ảnh; các bước khác giữ nguyên.
- **Lọc kí tự rác** sau khi Tesseract đọc, trước khi đo và trước khi trả chữ.
- **Xếp lại chữ** trong khung theo vị trí từ: cùng hàng thì trái sang phải (Tesseract thường đọc đúng hàng sẵn; bước này giữ chắc cho khung nhiều dòng, kéo lệch).
- Đã biết còn yếu: điểm số hay sót hoặc sai (`8.4` → `84`); ảnh không có bảng đạt ít hơn một ảnh so với cách cũ. Trên khung: ô điểm đúng 75,5% (cách cũ 30,2%).
- Ảnh sạch giữ ở `UPLOAD_DIR/clean-pages/<tên tệp gốc>/<trang>.png`, giờ sửa của thư mục là lần dùng cuối; xóa tệp gốc thì mất theo, bản sao lưu bỏ qua. Kéo khung trên ảnh đã đo: khoảng 0,25 giây (trước bước 7: 4,5 giây); hết hạn, sửa đơn thì lần đầu khoảng 4 giây.

### Các bước

Mỗi bước xong thì báo cậu xem, cậu cho phép mới commit, rồi mới làm bước sau.

| # | Bước | Gồm | |
|---|---|---|---|
| 1 | Luật dùng chung | `shared`: câu Tải tệp thêm `checks` (key, kiểu) · `FileRef` thêm `cites` (key, trang, khung, xoay, chữ máy đọc, chữ người nộp) · so khớp theo kiểu (`business-rules/forms--cite-match.ts`) · kiểm đủ key lúc gửi · hợp đồng OCR: ngưỡng 75 / 80 / 80, bỏ tách trường, thêm đọc vùng khung, đo PDF · test | ✓ |
| 2 | Máy chủ | bỏ `paper-data.ts` · đo PDF theo trang (phân loại chữ / scan) · `POST /ocr/region` đọc chữ trong khung (ảnh, trang scan) · gửi / sửa đơn: lấy lại bản 1 từ tệp thật (khung: OCR; bôi đen: kiểm đoạn chữ có trong trang PDF / tệp Word) · `api/Dockerfile` thêm `poppler-utils` · bộ xử lí ảnh 7 bước · test | ✓ |
| 3 | Trình soạn loại đơn | câu Tải tệp: khối **Thông tin cần xác minh** (thêm, sửa tên, chọn kiểu, xoá, đổi thứ tự) | ✓ |
| 4 | Nộp đơn, sửa đơn | ô tệp: đo ảnh và PDF lúc chọn (câu có key) · trình xem tệp: chế độ trích (ảnh, trang scan: kéo khung; trang chữ PDF, Word: bôi đen; chọn key, chữ máy điền sẵn, sửa; to nhỏ theo nút − 100% +) · danh sách key dưới ô tệp (✔ đã trích / ✗ chưa trích, bấm mở đúng chỗ) · thiếu key thì báo lỗi lúc gửi · 390 / 360 / desktop | ✓ chưa duyệt |
| 5 | Lọc cạnh | viết lại bản thử Python bằng TypeScript, chạy ở luồng riêng để không làm đứng máy chủ, **chưa nối vào app** · so với bản Python trên 62 ảnh đã thử (3 số đo, số ảnh đạt), đo thời gian, RAM · báo số rồi mới làm tiếp | ✓ |
| 6 | Đọc khung | lọc kí tự rác, xếp lại chữ, cắt khung từ ảnh sạch · so với cách đọc khung hiện tại trên ảnh có sẵn; kém hơn thì báo trước, không tự đổi hướng · nối bước 5, 6 vào bộ xử lí ảnh · test | ✓ |
| 7 | Vùng tạm ở máy chủ | hạn 10 phút tính từ lần dùng cuối, dọn mỗi phút · ảnh sạch đi theo bản gốc (kể cả khi xóa tài khoản) · đo chất lượng, đọc khung theo mã tệp thay vì gửi tệp · lưu đơn đọc từ ảnh sạch rồi xóa · sửa đơn: tạo ảnh sạch từ tệp của đơn · hợp đồng API ở `shared` · test · giao diện mới đổi chỗ gọi hai API này (gửi mã tệp, hết hạn thì tự gửi lại) | ✓ |
| 8 | Tải tệp ở giao diện | tải lên ngay lúc chọn (nộp, sửa đơn, mẫu ở trình soạn) · Hoàn tác không xóa tệp tạm · hết hạn thì tự gửi lại · gỡ tệp lúc đang tải thì hủy · test, thử trên app thật: ảnh, PDF chữ, PDF scan, Word · 390 / 360 / desktop | ✓ |
| 9 | Xem, xử lí đơn | dưới ô tệp: mỗi key một dòng gồm chữ người nộp, chữ máy đọc, nhãn Khớp / Lệch / Không đọc được · trình xem tô khung trên tệp · 390 / 360 / desktop | ✓ |
| 10 | Tài liệu | `docs/business-rules.md`: mục Đoạn trích minh chứng (thay mục đọc chữ trong ảnh), mục Gửi tệp và Tệp đính kèm (chọn tệp là lên vùng tạm, Hoàn tác giữ tệp, hạn 10 phút) · `plan.md` | ✓ |

### Việc tiếp theo: VietOCR đọc chữ trong khung (chưa đưa vào app)

Tesseract đọc khung sai nhiều (tên môn đúng 77%, ô điểm 75%); mốc cần đạt là **90%**. Thử VietOCR trên cùng ảnh sạch thì tên môn 93%, ô điểm 100%, cả dòng 95%, bốn dòng 92% (`docs/ocr-experiments.md`). Code thử, cách chạy lại: `experiments/vietocr/`.

```
Bây giờ:  ảnh sạch → cắt khung → Tesseract đọc cả khung → lọc kí tự rác → xếp lại chữ theo hàng
Đề xuất:  ảnh sạch → cắt khung → tách hàng, cụm chữ → VietOCR đọc từng cụm → ghép theo hàng
```

- Giữ tiền xử lí: VietOCR đọc ảnh gốc vẫn tốt, nhưng tách hàng cần ảnh sạch.
- Tesseract vẫn đo chất lượng ảnh lúc tải lên (ba số đo, ngưỡng dựa vào nó).
- Dùng bản nhanh `vgg_seq2seq`. Cần thêm một container Python: khoảng 900 MB RAM, 1 GB ổ đĩa.

| # | Bước | Gồm | |
|---|---|---|---|
| 0 | Tách hàng kiểu cắt | so `split_rows` / `split_mask` trên 546 ảnh: chưa kết luận, `split_mask` cắt vụn khi vết chữ đứt nét, perplexity bị chữ rác lừa (`experiments/vietocr/README.md`, Kết quả 2) · cách thứ ba: **cắt ngang / dọc** theo khe trống, đường kẻ là ranh giới vùng, cỡ chữ cố định 32 px; bước xóa kẻ của app giữ nguyên; mặt nạ chữ (hình chữ nhật) tính ở bước tách hàng (README, mục Tách hàng kiểu cắt) · viết trong thực nghiệm, chạy 546 ảnh so với hai cách cũ · tốt hơn thì mới đưa vào `ai-vietocr` · **kết quả** (Kết quả 3): gọn hơn `split_mask` nhưng độ phủ 68 (rows 91), vì dòng sát nhau không có khe thì dính thành ô nhiều dòng (7,2% ô); bản 2 (vết mực của `find_letters` thay vết chữ, Kết quả 3b): từ đúng 88,9 (rows 87,9), độ phủ 79 (rows 91), ô nhiều dòng còn 4%: vùng ngoài bảng rộng cả trang, vết mực ở mép lấp khe giữa hai dòng · bản 3 (cắt lặp từng mảnh đến khi hết khe, Kết quả 3c): độ tự tin 75,2 (rows 76,4), từ đúng 88,5 (87,9), độ phủ 85,1 (91,0), ô nhiều dòng 2,4%; xem tận mắt 20 trang: khung to khi không có khe (dòng nghiêng, chạm nhau, dấu đè chữ kí) và mất chữ giữa từ (cỡ chữ cố định 32 lọc nhầm chữ thường dính nhau) · **bản 4**: lọc vết bằng `find_letters` của `split_rows` (đo cỡ chữ từng ảnh), cắt ngang ở chỗ mực thưa khi hết khe trống (README, mục Bản 4); **kết quả** (Kết quả 3d): độ tự tin 77,2 (rows 76,4), từ đúng 88,3 (87,9), độ phủ 89,5 (91,0), perplexity 64,8 (70,3), ô nhiều dòng 0,7%; xem tận mắt: hết khung to ở đoạn văn, dấu, chữ kí; còn ô rác ở nền sần ngoài tờ giấy, tiêu đề chữ to bị chặt từng chữ cái · **bản 5**: bỏ đổi cỡ ảnh, cắt như bản 4 (Kết quả 3e): kém bản 4 ở mọi số đo (độ tự tin 74,8, độ phủ 87,1, ô nhiều dòng 1,3%), giữ đổi cỡ · **bản 6**: bản 4, ô cao hơn 110 px tách lại bằng `split_rows` (Kết quả 3f): độ phủ 91,1 (bằng rows), độ tự tin 76,8 (bản 4: 77,2), ô nhiều dòng 0,19%; đoạn văn tách từng dòng, nhưng ô to ở nền sần thành hàng trăm ô rác · **bản 7**: ngưỡng cắt theo cỡ chữ đo trong mảnh, vết quá to (> 2,2 L) cắt thêm một lượt riêng (Kết quả 3g): độ tự tin 76,7, perplexity 65,9, ô nhiều dòng 3,4%; lượt 2 thêm ô rác ở hình, khung, con dấu, nền sần; vài dòng chữ to đọc được · **bản 8**: như bản 7, chỉ khe dọc theo L mảnh, ngưỡng 1,8 L (Kết quả 3h): độ tự tin 76,5, từ đúng 88,5, độ phủ 90,5, perplexity 65,3, ít ô hơn bản 7; ô rác của lượt 2 vẫn còn (86% ô cao mới đọc ra ≤ 3 kí tự) · **bản 9**: bản 8, bước A nhận trang dọc (xoay trái hơn gốc ≥ 0,05 phần ô chứa ≥ 3 vết) thì xoay trái 90°; bước B ô tự tin < 0,5 lật 180° đọc lại, giữ bản tự tin cao hơn (Kết quả 3i): độ tự tin 80,6, từ đúng 91,3, độ phủ 95,0, perplexity 63,8, nhưng số lệch lên vì chọn bản cao hơn; trang dọc xoay đúng; trang lộn ngược VietOCR vẫn đọc tự tin ≥ 0,5 nên sót | chọn bản 9 |
| 1 | Đo lại trên ảnh mới | khoảng 10 bảng điểm chưa dùng lần nào, vì tách hàng đã chỉnh trên bộ cũ; dưới 90% thì báo trước | bỏ qua, cậu cho đưa vào app luôn |
| 2 | Đưa vào app | mục **Đưa VietOCR vào app** bên dưới | xong, chờ cậu xem |

#### Đưa VietOCR vào app

```
Tải lên:   làm sạch (như cũ, giữ thêm mặt nạ letters, grid) ─▶ ai-vietocr tách ô cả trang (bản 9)
           ─▶ lưu ảnh sạch + mặt nạ kẻ + danh sách ô (<trang>.grid.png, <trang>.cells.json, cạnh <trang>.png)
Kéo khung: lấy các ô theo luật bên dưới ─▶ ai-vietocr đọc đúng các ô đó ─▶ ghép theo hàng, trái sang phải
```

- **Lấy ô theo khung**: dọc: ô nằm trong khung từ nửa chiều cao trở lên thì lấy, ít hơn thì bỏ · ngang: ô lòi ra ngoài khung thì cắt bớt phần lòi ra. Trang dọc (bản 9 đã xoay) thì xét theo hướng chữ.
- **Ghép chữ**: mỗi hàng một dòng, các ô trong hàng cách nhau bằng ` ___ `.
- **ai-service** (repo riêng), dịch vụ `ai-vietocr`: thêm cách tách `cut` (bản 9, chép từ `experiments/vietocr/split_cut.py`) · `POST /v1/split`: ảnh sạch + letters + grid → các ô (toạ độ trang gốc) và trang có xoay không · `POST /v1/read`: ảnh + các ô (+ trang xoay) → chữ từng ô; ô tự tin < 0,5 lật 180° đọc lại, giữ bản tự tin cao hơn.
- **api**: địa chỉ `ai-vietocr` ở biến môi trường `VIETOCR_URL`; bỏ trống, dịch vụ không chạy hoặc lỗi thì kéo khung báo 503 (lúc gửi đơn: Không đọc được), không đọc bằng Tesseract · danh sách ô đi theo ảnh sạch (cùng hạn 10 phút, cùng lúc xóa); mất thì tách lại.
- Tesseract vẫn đo chất lượng lúc tải lên (ba số đo, ngưỡng giữ nguyên).
- Máy chủ psc05 cần chạy thêm `ai-vietocr` (khoảng 900 MB RAM); chưa có thì kéo khung không đọc được chữ.

## Giai đoạn 3: Container hóa, triển khai (đang làm)

Ứng dụng đã đủ chức năng, kể cả `student-directory` bản thật (đọc database trường).

Cả dev lẫn bản thật đều chạy bằng container. Mỗi môi trường một tệp compose, một tệp biến môi trường, `up` là chạy, không sửa tay giá trị.

| | Dev | Bản thật |
|---|---|---|
| Compose | `docker-compose.dev.yml`: postgres + api (`pnpm dev`) + web (Vite) | `docker-compose.prod.yml`: postgres + api (bản build) + nginx (web đã build) |
| Biến môi trường | `.env.dev` (chép từ `.env.dev.example`) | `.env.prod` (chép từ `.env.prod.example`) |
| Lên git | chỉ `.env.dev.example`; `.env.dev` mỗi máy tự tạo | chỉ `.env.prod.example`; `.env.prod` tạo tay trên máy chủ |
| Bật / restart container | `migrate deploy` → seed dữ liệu mẫu (**xóa sạch**, về trạng thái gốc) → `pnpm dev` | `migrate deploy` → `seed:production` (Admin đầu tiên + cấu hình email, **chỉ thêm khi chưa có**, không xóa gì) → chạy backend |
| Sửa code | backend, web tự chạy lại bên trong container, không seed lại | build lại image rồi `up -d` |

Mô hình chạy trên máy chủ: chỉ `nginx` mở cổng ra ngoài.

```
Trình duyệt ──HTTPS──▶ nginx (80/443) ──/api──▶ api (NestJS, 3000) ──▶ postgres (5432)
                         └─ / : file web đã build (dist/)               └─ volume giữ dữ liệu
```

Bước 0 đến 6 tự làm được ngay, thử trên máy mình, không cần chờ ai. Bước 7 chờ thông tin từ bên ngoài, đến lúc có thì chỉ việc đưa lên.
Bước 6 (CI/CD) thử trọn vẹn trên máy cá nhân trước. Khi lên máy chủ trường chỉ đổi nơi chạy runner và `.env.prod`, quy trình giữ nguyên.

| # | Bước | Nhánh | Gồm | |
|---|---|---|---|---|
| 0 | Đóng gói | `trien-khai-dong-goi` | `api/Dockerfile` · build web thành `dist/` (đặt `VITE_USE_MOCK_BACKEND=false`, bỏ trống `VITE_APP_ENV` rồi mới build) · `nginx.conf` (`/api/` → `proxy_pass http://api:3000`, `/` → `dist/` với `try_files ... /index.html`, header `X-Forwarded-Proto`) · `docker-compose.prod.yml` (3 service, `restart: unless-stopped`, volume cho Postgres và `UPLOAD_DIR`, mount chứng chỉ) | ✓ |
| 1 | Tách biến môi trường dev / bản thật | `trien-khai-container` | `.env.dev.example`, `.env.prod.example` thay cho ba tệp mẫu hiện có (`.env.example` gốc, `api/.env.example`, `web/.env.example`): mỗi môi trường **một tệp** gồm biến Postgres, backend, giao diện; compose chia biến cho từng container · `.gitignore` bỏ qua `.env.dev`, `.env.prod`, giữ hai tệp mẫu · `.env.prod.example` ghi sẵn giá trị bản thật: `APP_ENV=` trống, `ENABLE_DEMO_APIS=false`, `WEB_BASE_URL_PRODUCTION`, `SMTP_*`, `GOOGLE_*`, email Admin đầu tiên, mật khẩu Postgres đặt mới · `VITE_*` của bản thật vẫn cố định trong `web/Dockerfile` (không bao giờ bật MSW ở bản thật) · app vẫn chỉ cấu hình bằng biến môi trường, container chỉ ghi sẵn giá trị: không có container vẫn chạy được (`loadApiEnvFile` đọc `.env.dev` ở thư mục gốc thay cho `api/.env`; biến compose truyền vào thì ưu tiên hơn, kiểm lại cách `process.loadEnvFile` xử lí biến đã có) · muốn thử API thật khi dev (vd đăng nhập Google) thì sửa `.env.dev` rồi `up -d api`, không cần bản prod · sửa README, `.claude/CLAUDE.md` (mục Hạ tầng) theo cách mới | ✓ |
| 2 | Container hóa dev | `trien-khai-container` | `docker-compose.dev.yml` (đã đổi tên từ `docker-compose.yml`): postgres (mở cổng 5432 để xem bằng công cụ DB) · api: target `dev` của `api/Dockerfile`, gắn mã nguồn vào container, lệnh khởi động `migrate deploy` → `prisma db seed` → `pnpm dev` (seed chỉ chạy lúc bật / restart container, sửa code thì `pnpm dev` tự chạy lại, không seed) · web: target `dev` của `web/Dockerfile`, Vite `https://localhost:5173`, `API_PROXY_TARGET=http://api:3000` · `node_modules` của container để trong volume riêng, không lẫn với máy · test chạy trong container (`docker compose -f docker-compose.dev.yml exec api pnpm test`) hoặc trên máy như cũ · trên máy vẫn `pnpm install` để VS Code gợi ý code, báo lỗi kiểu · chạy web một mình với API giả (MSW) vẫn làm được (`VITE_USE_MOCK_BACKEND=true` trong `.env.dev`) | ✓ |
| 3 | Cấu hình bản thật | `trien-khai-container` | `docker-compose.prod.yml` đọc `.env.prod` · lệnh khởi động api: `migrate deploy` → `seed:production` → `node dist/main.mjs`, mỗi lần bật / restart (đã có: `api/prisma/seed-production.ts` tạo Admin + cấu hình email, không xóa gì, chạy lại an toàn) · user dự án không có quyền `CREATEDB` ở bản thật (đã có: `APP_DB_CREATEDB: 'false'`; dev vẫn có vì `prisma migrate dev` cần tạo shadow database) · mật khẩu Postgres, SMTP, Google đặt mới, không dùng lại mật khẩu dev · email Admin đầu tiên lấy từ `FIRST_ADMIN_EMAIL` | ✓ |
| 4 | Chạy thử bản thật trên máy mình | `trien-khai-container` | `docker compose -f docker-compose.prod.yml up -d` với `localhost` và chứng chỉ tự kí · đăng nhập Google bằng Admin đầu tiên · nộp đơn, tải tệp, xử lí đơn, xuất Word, gửi thư · F5 ở trang con (vd `/forms/123`) không bị 404 · restart container: dữ liệu và tệp tải lên vẫn còn · đã thử: đăng nhập Google, lấy được thông tin sinh viên từ database trường, F5 trang con, http → https, restart giữ dữ liệu; nộp / xử lí / xuất Word / gửi thư đã thử ở bản dev (cùng code) | ✓ |
| 5 | Sao lưu | `trien-khai-sao-luu` | trang Sao lưu cho Admin: nơi lưu, sao lưu ngay, lịch định kì, lịch sử (mục **Sao lưu** bên dưới) · xem log đã có (`pnpm prod:logs`), `migrate deploy` đã tự chạy lúc bật container (bước 3) · khôi phục: tự chạy lệnh (`pg_restore`, giải nén `uploads/`), không làm trên giao diện | ✓ |
| 6 | CI/CD | `trien-khai-ci-cd` | GitHub Actions, chạy khi merge vào `main`: ① **CI**: chạy `pnpm --filter shared test`, `api test`, `web test` trên máy sạch (api cần Postgres tạm làm service container, chạy luôn migration); bỏ E2E Playwright cho nhẹ · đỏ thì dừng, không deploy ② **Build**: dựng image `api` và `nginx + web` rồi đẩy lên registry (GHCR); `VITE_USE_MOCK_BACKEND=false` và `VITE_APP_ENV=` đã đặt sẵn trong `web/Dockerfile`, CI không cần `.env.dev` ③ **Deploy**: máy đích kéo image mới → sao lưu Postgres → `migrate deploy` → `up -d` · thử deploy lên **máy cá nhân** bằng **self-hosted runner** (GitHub không tự với tới máy nằm sau mạng nhà / LAN) · secret để trong GitHub Secrets hoặc `.env` trên máy đích · tuỳ chọn: bấm Approve tay (GitHub Environments) trước khi deploy · đã viết: `.github/workflows/deploy.yml` (PR chỉ kiểm thử; push `main` thì kiểm thử → build đẩy GHCR tag theo commit → tự deploy lên `dev-machine` (máy cá nhân); Run workflow chọn `dev-machine` / `prod-machine` (máy chủ trường) thì deploy image đã build của commit mới nhất; mỗi máy một runner gắn nhãn và một Environment cùng tên), `docker/deploy.sh` (sao lưu bằng chức năng Sao lưu của cổng: lệnh `backup-before-update` trong container api đang chạy, vào mọi nơi lưu kiểu thư mục máy chủ, lịch sử ghi "Trước cập nhật" → `pull` → `up -d --no-build --wait`), compose dùng `API_IMAGE` / `WEB_IMAGE` có sẵn, README mục CI/CD · đã cài runner dev-machine-2 (nhãn `dev-machine,dev-machine-2`, chạy dạng dịch vụ) · đã cài runner `prod-machine` trên máy chủ `psc05` (mục **Máy chủ psc05** bên dưới), Run workflow chọn `prod-machine` deploy thành công 03/12/2026 · `DEPLOY_DIR` chỉ cần `.env.prod` và chứng chỉ: `docker/postgres/init` lấy từ mã nguồn runner tải về (`SOURCE_DIR` trong `deploy.sh`) · còn: máy trên trường (mục **Việc còn lại: máy trên trường** bên dưới) | |
| 7 | Lên máy chủ thật | (không có nhánh) | **đang chạy thử** trên máy chủ `psc05` ở `https://congpdtdh.medomedone.com` qua Cloudflare Tunnel (mục **Máy chủ psc05** bên dưới) · **chờ bên ngoài**: máy chủ Linux có Docker ✓ · domain / subdomain (vd `donthi.hcmulaw.edu.vn`) · chứng chỉ HTTPS thật · mở cổng 80/443 · thêm redirect `https://<domain>/api/auth/google/callback` vào OAuth client Google của trường (đã có) · máy chủ tới được database trường (192.168.3.25:1433) · xác nhận tên miền email thật để điền `SCHOOL_EMAIL_DOMAINS` · khi đủ thì: tạo `.env.prod` thật, mount chứng chỉ, `up -d`, đăng nhập Google bằng email trường, chạy lại các luồng chính | |

### Máy chủ psc05

Máy chủ trường `192.168.67.18` (tên `psc05`): Ubuntu 24.04, 8 nhân, RAM 15 GB, ổ `/` 48 GB. Tài khoản đăng nhập `administrator` (có `sudo`); thông tin ở tệp `Linux-Server-Info.txt` trên Drive. Tới được database trường (192.168.3.25:1433) và Internet. Tường lửa `ufw` đang tắt.

- **Docker**: cài từ repo chính thức của Docker (Engine + Compose), tự bật khi khởi động máy.
- **Tài khoản `deploy`**: chỉ để chạy Docker và deploy, thuộc nhóm `docker`, không có `sudo`. Dùng chung cho các app sau này trên máy này (mỗi app một thư mục, một tệp compose, một runner).
- **Runner**: `/home/deploy/actions-runner`, tên `psc05`, nhãn `prod-machine`, chạy dạng dịch vụ systemd bằng `deploy`; `.env` của runner: `DEPLOY_DIR=/home/deploy/cong-xu-li-don`.
- **`DEPLOY_DIR`** `/home/deploy/cong-xu-li-don`: `.env.prod` (chép từ bản thử trên máy mình, mật khẩu Postgres đặt mới; chỉ `deploy` đọc được) · `docker/nginx/certs` chứng chỉ tự kí (chỉ để nginx chạy được; người dùng thấy chứng chỉ của Cloudflare).
- **Cloudflare Tunnel** (từ 18/12/2026, thay quick tunnel): địa chỉ cố định `https://congpdtdh.medomedone.com` (`medomedone.com` là domain riêng của cậu, mua ở Cloudflare). Tunnel tên `Cong PDTDH` (id `8e049cf3-75a0-4d65-a2d0-2b26bacdcf16`), **quản lí bằng tệp** (dashboard chỉ xem, không sửa route ở đó). Chỉ `nginx` nhận request, máy chủ không mở cổng ra ngoài.
  - Tệp ở `DEPLOY_DIR/cloudflared/` (chỉ `deploy` đọc được): `config.yml` (route `congpdtdh.medomedone.com` → `https://localhost:443`, `noTLSVerify` vì nginx dùng chứng chỉ tự kí, đoạn này không ra khỏi máy) · `8e049cf3-….json` (credentials của tunnel, bí mật). `cert.pem` đã xóa: chỉ cần khi tạo tunnel bằng lệnh, cần thì `cloudflared tunnel login` lại.
  - Container `cloudflared-cong-pdtdh` (`--network host`, `restart unless-stopped`, gắn thư mục trên vào `/etc/cloudflared`, chạy `tunnel --config /etc/cloudflared/config.yml run`), không nằm trong compose.
  - Sửa route: sửa `config.yml` rồi `docker restart cloudflared-cong-pdtdh`. Thêm subdomain: thêm rule vào `config.yml` và thêm CNAME `<tên> → 8e049cf3-75a0-4d65-a2d0-2b26bacdcf16.cfargotunnel.com` (Proxied) trên dashboard. Xóa tunnel: dashboard → Networking → Tunnels.
  - Đã đặt theo địa chỉ mới: `WEB_BASE_URL_PRODUCTION` trong `.env.prod` (bản trước lưu ở `.env.prod.bak-truoc-doi-domain`) · redirect URI Google (đăng nhập `/api/auth/google/callback`, Google Drive `/api/backups/google-drive/callback`). Quick tunnel `cloudflared-quick` đã xóa.
- Đã thử 03/12/2026: deploy bằng Run workflow `prod-machine` · migration, `seed:production` · trang chủ, F5 trang con, `/api/health` qua tunnel · container api tới được database trường · đăng nhập Google bằng Admin đầu tiên.
- Đã thử 18/12/2026 qua `congpdtdh.medomedone.com`: trang chủ, `/api/health`, đăng nhập Google.
- Còn lại: xin phép trường trước khi mở cho sinh viên dùng qua Internet · thử nộp, xử lí đơn, xuất Word, gửi thư trên máy chủ.

### Việc còn lại: máy trên trường (dev-machine-1)

Workflow đã đổi (commit `aa00be2`): push vào `main` thì máy dev nào đang bật nhận deploy; `DEPLOY_DIR` lấy từ `.env` trong thư mục runner của từng máy, không còn ở GitHub Environment.

- [ ] `git switch main && git pull`
- [ ] GitHub → Settings → Actions → Runners → runner của máy trường: thêm nhãn `dev-machine-1`, giữ `dev-machine`
- [ ] Tạo tệp `.env` trong thư mục runner (chỗ có `run.sh` / `run.cmd`), một dòng `DEPLOY_DIR=<thư mục repo trên máy trường>`, rồi chạy lại runner
- [ ] Docker tự bật khi mở máy (Docker Desktop → Settings → General → Start Docker Desktop when you sign in)
- [ ] Runner tự bật: Linux / WSL thì `sudo ./svc.sh install && sudo ./svc.sh start`; Windows thì chạy `run.cmd` bằng tài khoản đang mở Docker Desktop (README: không cài thành service)
- [ ] Thử: Actions → CI/CD → Run workflow → chọn `dev-machine-1`

### Lưu ý khi triển khai

- `VITE_*` được nhúng vào `dist/` lúc build. Bản thật đặt cố định trong `web/Dockerfile`; dev lấy từ `.env.dev`.
- `API_PROXY_TARGET` chỉ dùng ở dev (Vite làm proxy). Bản thật thì nginx làm việc này.
- Khi `ENABLE_DEMO_APIS=false`, chỉ còn đăng nhập Google: phải có OAuth client và tên miền email đúng trước khi mở cho người dùng.
- Backend không cần `trust proxy`: cookie `secure` theo `APP_ENV`, không đọc `req.protocol` / `req.ip` (đã kiểm ở bước 0).
- Compose tự dựng `DATABASE_URL` từ biến Postgres trong tệp env (host `postgres`), không ghi chuỗi kết nối hai lần.
- `api` và `postgres` bản thật không mở cổng ra ngoài, nginx gọi backend bằng tên service (`http://api:3000`), không dùng `127.0.0.1`.
- Mật khẩu SMTP, `GOOGLE_CLIENT_SECRET`, mật khẩu Postgres bản thật chỉ nằm trong `.env.prod` trên máy chủ, không commit, không đóng gói vào image.
- Không dùng `down -v` (`pnpm prod:wipe`) trên máy chủ thật: xóa luôn volume, mất dữ liệu và tệp tải lên (dev thì không sao, bật lại là seed lại).
