# Hướng dẫn gán đáp án: box + giá trị + nhãn của từng box chữ

Mỗi ảnh ra một tệp `out/<tên ảnh>.json`: **mọi chữ in trên giấy** đều nằm trong một box, box nào cũng có giá trị và nhãn. Đáp án theo **tờ giấy**, không theo pipeline: bản nháp chỉ để đỡ công vẽ box, sai thì sửa.

Thư mục làm việc: `/home/hongquan/WorkingSpace/Projects/ULAW-PDTDH/CongXuLiDon/experiments/ground-truth`. Ảnh gốc: `../samples/vb2-2026-batch1-transcripts/<ảnh>`. Bản nháp: `out/draft/<ảnh>.json`.

## Box

- **Toạ độ**: `[x0, y0, x1, y1]`, pixel trên **ảnh gốc** (đã xoay theo EXIF, chưa xoay theo chiều đọc). Trang chụp ngang vẫn ghi toạ độ ảnh gốc; `boxes.py look --xoay` chỉ xoay hình để đọc, lưới vẫn ghi toạ độ ảnh gốc.
- **Ôm sát chữ**, lề vài pixel; lệch không quá khoảng nửa chiều cao chữ.
- **Một box là một giá trị**:

| Trên giấy | Box |
|---|---|
| Chữ của một ô trong bảng | một box, kể cả ô nhiều dòng (tên môn xuống dòng: một box ôm cả các dòng) |
| `Họ và tên: Nguyễn Văn A` (nhãn và giá trị **liền nhau**, cách bình thường như giữa hai chữ) | **một box** ôm cả dòng |
| `Ngày sinh:` ⎵⎵⎵⎵ `01/01/2000` (có `:` nhưng **cách xa**, khoảng trắng sau `:` rộng hơn khoảng 2 ký tự; từ 2 ký tự trở xuống thì một box) | **hai box**: `Ngày sinh:` là `#nhan`, `01/01/2000` có nhãn `Ngày sinh` |
| `Họ tên` │ `Nguyễn Văn A` (không có `:`, hai cụm chữ tách nhau) | **hai box** |
| Một ô header, kể cả nhiều dòng (`Thang` / `10`) | một box |
| Câu, đoạn chú thích nhiều dòng | một box mỗi dòng |

## Giá trị

Chép **đúng từng chữ như in**: giữ dấu, hoa thường, dấu câu, viết tắt, lỗi chính tả của giấy (`Hoá` giữ `Hoá`). Ô nhiều dòng nối bằng một dấu cách. Box có `:` nối nhãn với giá trị: `gia_tri` là phần sau dấu `:` đầu tiên (`Nguyễn Văn A`). Chỉ số trên `⁽¹⁾` ghi `(1)`.

## Nhãn

Box có **nhãn in trên giấy** thì dùng nhãn giấy, chép y như in, dạng list:

| Box | Nhãn |
|---|---|
| Trong bảng, dưới header | tên cột, **đủ các tầng từ trên xuống**: `["Điểm", "Thang 10"]`. Bỏ tầng là tên cả bảng (trùm hết các cột) |
| `Họ và tên: Nguyễn Văn A` | `["Họ và tên"]` (bỏ `:` và khoảng trắng trước nó: `Điểm I :` → `Điểm I`; bỏ `- ` gạch đầu dòng ở đầu) |
| Giá trị ngoài bảng có nhãn ở box bên trái hoặc ngay trên (`Họ tên` │ `Nguyễn Văn A`; `Listening` trên `6.5`) | `["Họ tên"]`, `["Listening"]` |
| Hàng tổng, hàng gộp (`Tổng cộng: 18`, `TBC: 2.75`) | `["Tổng cộng"]`, `["TBC"]`, không thêm tên cột |

Box **không có nhãn giấy** thì chọn đúng một nhãn đặc biệt:

| Nhãn | Gắn cho | Ví dụ |
|---|---|---|
| `["#header"]` | chữ của header bảng, mọi tầng | `HỌC PHẦN`, `Điểm`, `Thang 10` |
| `["#nhan"]` | chữ chỉ là nhãn của box khác, trừ header bảng (ngoài bảng, hoặc ô nhãn của hàng tổng trong bảng) | `Họ tên` trong `Họ tên` │ `Nguyễn Văn A`; `Ngày sinh:` cách xa giá trị; ô `Tổng cộng:` trong bảng, số tổng ở ô khác |
| `["#tieu-de"]` | tiêu đề: tên giấy, tên trường / cơ quan, quốc hiệu, tiêu ngữ, tên mục, hàng gộp chia bảng | `BẢNG ĐIỂM`, `BẰNG CỬ NHÂN`, `KẾT QUẢ HỌC TẬP`, `Năm thứ 3 - Năm học 2020-2021` |
| `["#khac"]` | chữ còn lại không là giá trị của nhãn nào | tên, chức vụ người ký in sẵn, dòng địa danh ngày tháng, `Trang 1/2`, câu chú thích không có `:`, câu kết thúc bằng `:` |

`[]` chỉ dùng cho **giá trị thật mà giấy không in nhãn**: bảng không có header (trang sau, học kỳ sau).

**Không có box**: ghim bấm, lỗ đục, chữ ký tay, chữ trong con dấu, hình mờ, chữ trong logo, chữ hằn từ mặt sau, chữ viết tay ngoài ô, giao diện điện thoại, mép tờ giấy khác lọt vào ảnh, nền ngoài tờ giấy.

## Trường hợp hay gặp

**Dấu `:`**

| Trên giấy | Cách ghi |
|---|---|
| Hàng gộp chia bảng dạng `Học kỳ: HK01` | theo luật dấu `:`, nhãn `["Học kỳ"]` |
| Chân trang `SĐT: …`, `Email: …`, `Website: …` | theo luật dấu `:`, nhãn `["SĐT"]`…; dòng địa chỉ không có `:` gắn `#khac` |
| Tên mục kết thúc bằng `:` (`b. Thông tin về …:`) | `#tieu-de` |
| Tên mục có `:`, ngay sau nó cùng dòng có giá trị (`3.1. Hình thức đào tạo:   Chính quy`) | nó là nhãn: `#nhan` |
| Nhãn in sẵn, giá trị để trống (`Ngày nhập học:`) | `#nhan` |

**Chép giá trị**

- Chữ in sai chính tả chép đúng như in; không chuẩn hoá cho giống hàng khác (in `3,0` thì ghi `3,0`).
- Một từ bị ngắt dọc thành nhiều dòng thì nối liền: header `S/T/T` → `STT`, `ĐV/HT` → `ĐVHT`.
- Dòng in liền nối bằng ` - ` (chân trang `Tên SV - MSSV - Lớp`) là một box.
- Giá trị dài xuống dòng (ngoài bảng): dòng thứ hai gắn nhãn của dòng đầu.

**Chọn nhãn, chọn chữ**

- Ô tên nhóm môn (`KIẾN THỨC GIÁO DỤC ĐẠI CƯƠNG …`) gắn `#tieu-de`, kể cả khi nằm trong cột riêng không header; không để `[]`.
- Chức danh, tên người ký đóng mực đỏ (không phải con dấu tròn) vẫn giữ, gắn `#khac`.
- Trang bên kia của cùng cuốn sổ, cùng văn bản lọt vào ảnh: chữ đọc được vẫn gán như thường, chữ bị mép ảnh cắt mất phần lớn thì bỏ. Chỉ bỏ hẳn khi đó là tờ giấy khác không liên quan.

## Tệp ra

```json
{
  "file": "BDIEM_CQB2LU260529.jpg",
  "size": [1748, 2560],
  "xoay": 0,
  "loai": "bang-diem",
  "ghi_chu": "",
  "o": [
    {"id": 3,    "box": [579, 101, 1292, 191], "gia_tri": "BẢNG ĐIỂM", "nhan": ["#tieu-de"], "nguon": "giu"},
    {"id": 7,    "box": [225, 437, 939, 514],  "gia_tri": "Nguyễn Văn A", "nhan": ["Họ và tên"], "nguon": "sua"},
    {"id": 1001, "box": [160, 590, 200, 620],  "gia_tri": "32", "nhan": ["TT"], "nguon": "them", "chac": false}
  ],
  "bo": [
    {"id": 69, "ly_do": "rác trong hình mờ"},
    {"id": 8,  "ly_do": "gộp vào id 7"}
  ]
}
```

- `size`, `file`: chép từ bản nháp. `xoay`: độ cần xoay theo chiều kim đồng hồ để đọc đúng chiều (0 / 90 / 180 / 270). `loai`: `bang-diem` hoặc `khac`.
- `nguon`: `giu` (box nháp đúng, giữ nguyên toạ độ) · `sua` (box nháp, sửa toạ độ; gộp nhiều box nháp thì giữ id một box, các box kia vào `bo`) · `them` (box mới, pipeline sót; id từ 1001).
- `bo`: mọi box nháp không giữ, kèm lí do ngắn. **Mọi id nháp phải nằm đúng một lần ở `o` hoặc `bo`.**
- Box nháp trùng hẳn box khác: vào `bo`, lí do `trùng id N`.
- Tách một box nháp thành nhiều: giữ id cho phần đầu (`sua`), phần còn lại là box mới (`them`).
- `chac: false`: chữ hoặc box không chắc. Ký tự không đọc nổi thay bằng `?`.
- Thứ tự `o`: thứ tự đọc, trên xuống, trái sang phải, theo từng dòng (hai cột thông tin cạnh nhau: hết dòng mới xuống); header bảng theo tầng trên rồi tầng dưới; trong bảng hết hàng này mới sang hàng kia.
- `ghi_chu`: điều đáng nói về trang (cong, mờ, cắt mất một phần, pipeline sót nhiều...).

## Cách làm

Ảnh vẽ để trong thư mục tạm riêng của mình, không để trong dự án.

1. Xem cả ảnh có box nháp: `uv run -q --with pillow python boxes.py look <ảnh gốc> out/draft/<ảnh>.json <ra.png> --xoay <độ> --luoi 200`.
2. Đi **từng vùng** (bảng: dải khoảng 8–12 hàng, chồng nhau 1 hàng; header phóng riêng): `boxes.py look <ảnh gốc> out/draft/<ảnh>.json <ra.png> x0 y0 x1 y1 --xoay <độ> --luoi 50`. Trong mỗi vùng:
   - từng box nháp: đúng một giá trị, ôm sát chữ → `giu`; lệch, dính hai ô, hụt chữ → `sua` theo lưới; rác, không có chữ → `bo`;
   - từng chữ trên giấy chưa có box → `them`, đọc toạ độ trên lưới;
   - đọc giá trị trên giấy (không đoán từ box), gắn nhãn.
3. Ghi `out/<ảnh>.json` bằng Write (UTF-8, tiếng Việt có dấu). Chạy `uv run -q --with pillow python boxes.py check out/<ảnh>.json out/draft/<ảnh>.json`, sửa tới khi ra `OK`.
4. Soát lại bằng chính đáp án: `boxes.py look <ảnh gốc> out/<ảnh>.json <ra.png> x0 y0 x1 y1 --xoay <độ> --nhan` từng vùng: không chữ nào thiếu box, box không lệch, nhãn đúng cột (nhất là các cột điểm sát nhau, header nhiều tầng), số hàng mỗi bảng đủ.
