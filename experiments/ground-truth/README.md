# Đáp án (ground truth) cho bảng điểm

Mỗi ảnh một tệp đáp án: mọi chữ in trên giấy nằm trong một box, box nào cũng có giá trị và nhãn. Dùng để chấm pipeline đọc bảng điểm.

## Làm gì

1. Lấy box của pipeline làm bản nháp (`boxes.py draft`).
2. Agent soát từng box theo [guide.md](guide.md): giữ, sửa, bỏ, thêm; chép giá trị, gắn nhãn như trên giấy.
3. Chạy `boxes.py check`, rồi vẽ đáp án lên ảnh gốc (`boxes.py look --nhan`) xem lại bằng mắt.

| Tệp | Là gì |
|---|---|
| [guide.md](guide.md) | luật vẽ box, chép giá trị, gắn nhãn, định dạng tệp ra |
| [boxes.py](boxes.py) | `draft` làm bản nháp · `look` vẽ box lên ảnh · `check` kiểm tệp đáp án |
| `out/` | đáp án `<ảnh>.json`, bản nháp `draft/`; **không lên git** (thông tin sinh viên) |

## So sánh gì

Chưa so: đang làm đáp án. Ảnh ở [samples/vb2-2026-batch1-transcripts](../samples/vb2-2026-batch1-transcripts/).

## Kết quả

Tới 02/01/2027: xong 476 / 546 ảnh, tạm dừng. Trong 70 ảnh còn lại (`out/todo.txt`) có 5 ảnh giống hệt ảnh khác, chỉ cần chép nhãn sang.

Soát lại bằng mắt 5 ảnh (agent bị ngắt trước khi báo xong): 3 ảnh đúng sẵn, 2 ảnh phải sửa 5 box hụt đầu hoặc đuôi chữ và 1 chữ thiếu dấu. `check` không bắt được box hụt chữ: nó chỉ kiểm id, nhãn và box có nằm trong ảnh không, nên vẫn phải xem bằng mắt.
