# Xuất đơn ra PDF

## Làm gì

Xuất đơn ra PDF thay cho Word: cán bộ vẫn soạn mẫu `.docx`, máy chủ điền dữ liệu như hiện nay rồi đổi sang PDF bằng LibreOffice. Thử trên 32 mẫu đơn có sẵn (`shared/src/seed/export-templates/`), dữ liệu bịa của seed.

Mỗi mẫu hai bản: `ngan` (câu trả lời mẫu) và `dai` (đoạn văn 8 dòng, bảng 30 dòng), tổng 64 tệp.

| Tệp | Là gì |
|---|---|
| [Dockerfile](Dockerfile) | image tạm: image dev của api + LibreOffice Writer + font |
| [fill.mts](fill.mts) | điền mẫu bằng code thật của app |
| [run.sh](run.sh) | điền rồi đổi sang PDF, ghi số trang |
| [look.sh](look.sh), [sheet.mts](sheet.mts) | ghép trang thành tấm lớn để xem bằng mắt |

## So sánh gì

Ba font thay Times New Roman trên máy chủ, so với Times New Roman thật (lấy từ Windows, chỉ để so trên máy này, không đóng vào image).

Chưa so với Word thật vì máy thử không có Word; chỉ biết LibreOffice dàn trang giống nhau giữa hai font.

## Kết quả (02/01/2027)

**Dùng LibreOffice + `fonts-liberation2`.** 64 / 64 tệp đổi được.

| Font | Chữ tiếng Việt | So với Times New Roman thật |
|---|---|---|
| `fonts-liberation` 1.07 | thiếu chữ có dấu (`ộ`, `ử`, `ề`), mượn DejaVu Serif nên chữ lẫn to nhỏ | 1 tệp dư một trang |
| **`fonts-liberation2` 2.1.5** | đủ | 64 / 64 cùng số trang, 62 / 64 xuống dòng y hệt, `padbp` khác 3 dòng |
| `fonts-croscore` (Tinos) | đủ, nhưng thử lúc còn bản 1.07 nên bị lẫn hai font | không đo |

- Thời gian: khoảng 0,9 giây một lá. RAM cao nhất khoảng 210 MB, xong là trả lại.
- Image api (dev) từ 636 MB lên 1,1 GB; phần phải tải từ 171 MB lên 303 MB.
- Cần thêm `fonts-dejavu-core` cho ô vuông `☐`.

Xem bằng mắt 32 bản ngắn và một phần bản dài: bảng, ô gộp, khung dán ảnh, ô vuông, gạch chân đều đúng chỗ. Chỗ chưa đẹp nằm ở mẫu Word, không phải do đổi PDF (đã sửa trong 14 mẫu có bảng lúc đưa vào app: nới cột, không cắt đôi dòng, trang sau lặp lại tên cột):

- Cột STT ở nhiều mẫu quá hẹp: từ dòng 10 số bị tách thành hai dòng (`1` / `0.`).
- `clt`: cột ca thi, ngày thi quá hẹp, `7h30` và `12/11/2026` bị tách.
- Bảng dài qua trang: một dòng bị cắt đôi ở cuối trang, trang sau không lặp lại tên cột.

## Chạy lại

```bash
docker build -t cxld-lo-test - < Dockerfile
sh run.sh && sh look.sh pdf                                          # out/pdf, out/sheets-pdf
FONTS=<thư mục có times*.ttf> sh run.sh && sh look.sh pdf-real       # bản so sánh
```
