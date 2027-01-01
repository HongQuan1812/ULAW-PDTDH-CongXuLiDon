# PDF chữ

## Làm gì

Trang PDF có sẵn lớp chữ thì lấy chữ đó, không đọc bằng VietOCR, rồi dùng chung phần tìm bảng, header, nhãn, nối trang của app.

1. Phân loại từng trang: scan hay chữ.
2. Từ vị trí các từ (`pdftotext -bbox`) và đường kẻ, dựng ra các ô như trang scan.

Mẫu đều tự tạo (HTML đổi sang PDF bằng Chrome), đáp án biết trước, tên và điểm bịa. **Chưa có PDF bảng điểm thật.** Bốn PDF văn bản thật chỉ dùng để thử phân loại và chạy không lỗi.

| Tệp | Là gì |
|---|---|
| [samples.py](samples.py) | 20 trang mẫu chính, 2 tệp font cũ, 2 tệp scan giấu lớp chữ |
| [random_samples.py](random_samples.py) | bảng kiểu ngẫu nhiên, để chấm |
| [words.ts](words.ts) | lấy từ, biết hướng chữ, ghép từ thành ô |
| [edges.ts](edges.ts) | tìm đường kẻ trên trang không nhiễu, chia cột cho header tô nền |
| [read.mts](read.mts) | đọc theo từng cách rồi chấm |
| [classify.mts](classify.mts) | số đo để phân loại trang |
| [table.py](table.py), [summary.py](summary.py) | in điểm |
| [run.sh](run.sh) | chạy trong container riêng, dùng code thật của app |

## So sánh gì

| Cách | Ô lấy từ | Chữ | Đường kẻ |
|---|---|---|---|
| `ocr` | tách ảnh, như scan | VietOCR | bộ của ảnh chụp |
| `cut` | tách ảnh, như scan | lớp chữ | bộ của ảnh chụp |
| `words` | vị trí các từ | lớp chữ | bộ của ảnh chụp |
| **`edges`** | vị trí các từ | lớp chữ | hai màu giáp nhau thành đường thẳng dài (`edges.ts`) |

Một ô đúng khi chữ giống nguyên đáp án (chữ xuống dòng thì ghép lại) và đủ tên cột.

## Kết quả (02/01/2027)

### 1. Mẫu chính, 20 tệp, 3.555 ô

Bộ này dùng để sửa thuật toán nên điểm lạc quan.

| | Đúng chữ | Đúng cả nhãn | Một trang |
|---|---|---|---|
| `ocr` | 97,9 | 85,9 | khoảng 11 giây |
| `words` | 100 | 92,5 | khoảng 4 giây |
| **`edges`** | 100 | **100** | khoảng 1 giây |

- `cut` chạy trên 17 tệp đầu: chữ đúng, nhưng vết tách ảnh cắt rời dấu gạch trong `Mác - Lênin`, và chậm hơn `words`. Bỏ.
- `ocr`, `words` mất nhãn ở header nền đậm: bộ tìm kẻ của ảnh chụp mất mép trên của khối tô màu. Trang scan có header như vậy cũng bị.

### 2. Bảng ngẫu nhiên, `edges`

Bộ 1 (40 tệp) đã dùng để tìm ra một lỗi nên chỉ để tham khảo. Bộ 2 (60 tệp) tạo sau khi sửa xong, không sửa gì thêm.

| Bộ 2 | Tệp | Ô | Đúng cả nhãn |
|---|---|---|---|
| Đủ vạch cột | 25 | 2.557 | **100** |
| Không vạch cột, header một tầng | 19 | 2.186 | 89,0 |
| Không vạch cột, header hai tầng | 10 | 1.648 | 17,1 |
| Kẻ nét đứt, một tầng | 3 | 337 | 76,3 |
| Kẻ nét đứt, hai tầng | 3 | 560 | 22,9 |

- Ô sai đều là thiếu nhãn hoặc thiếu một phần tên cột; **không ô nào mang nhãn của cột khác**.
- Bảng không vạch cột đi qua `find-text-tables.ts` của app, nên trang scan cùng kiểu cũng yếu như vậy.

### 3. Phân loại trang

| Số đo | Trang chữ | Trang phải về scan |
|---|---|---|
| Phần trang bị ảnh phủ | cao nhất 0,40 (trang có hình minh hoạ) | 0,83 (scan chừa lề), 1,00 |
| Phần từ đúng cấu tạo (`isRealWord`) | thấp nhất 0,85 (văn bản nhiều tiếng Anh) | 0,29 (TCVN3), 0,42 (VNI) |

Đề xuất: ảnh phủ từ **0,6** hoặc từ đúng dưới **0,65** (bằng ngưỡng của ảnh chụp) thì coi là scan. Cả 123 trang xếp đúng. Mỗi trang khoảng 10 ms. Phía scan mới có 4 trang, đều tự tạo.

Chưa bắt được: lớp chữ sai mà trông vẫn hợp lệ, trên trang không có ảnh phủ.

### 4. Đưa vào app (02/01/2027)

Code ở `api/src/ocr/pdf/`. Chạy lại bằng code app: 95 trang có kết quả `edges` để so thì chữ, nhãn giống hết; 4 trang scan và font cũ về đúng scan. Khoảng 0,8 giây một trang.

Sửa thêm so với thực nghiệm: cỡ trang `pdftotext` ghi ra chưa tính cờ xoay của trang, nên đổi vị trí từ sang px theo độ phân giải, không theo cỡ trang; lấy theo phần trang người xem thấy (`-cropbox`).

## Chạy lại

```sh
python3 samples.py && python3 random_samples.py random2 99 60
MODE=edges sh run.sh read.mts > out/edges.log; python3 table.py edges
DATA=out/random2 MODE=edges sh run.sh read.mts > out/random2-edges.log; python3 summary.py random2
JOBS=1 sh run.sh classify.mts
MODE=ocr JOBS=2 sh run.sh read.mts   # gọi ai-vietocr
```
