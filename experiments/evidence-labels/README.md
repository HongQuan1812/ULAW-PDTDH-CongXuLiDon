# Nhãn trên minh chứng

## Làm gì

Thử luật ở `.claude/plan.md`, mục "Nhãn trên minh chứng": mỗi box chữ trên giấy là một giá trị, tự tìm nhãn của nó chỉ từ tờ giấy.

1. `pages.sh` (`pages.mts`): làm sạch ảnh, grid mask bản 9, tách box, đọc chữ cả trang bằng code app và dịch vụ `ai-vietocr` đang chạy.
2. `label.sh`: `labels.ts` phân vùng bảng, tìm header, gắn nhãn (khoảng 0,1 giây mỗi trang); `view.py` vẽ hình để xem.

Thêm so với luật đã bàn, vì thấy cần khi chạy ảnh thật:

- **Leo từng ô một** lên header thay vì dóng một mạch: trang cong, chụp xéo thì dóng một mạch trôi sang cột bên (mã môn nhận nhãn `STT`).
- Header lấy thêm một tầng chỉ khi **phần lớn** bề ngang ở đáy header là ô gộp: một ô như vậy thường là sót một vạch dọc.
- Hai tên cột nằm chung một ô header do sót vạch: lấy chữ nằm ngay trên cột mình.
- Ô nằm dưới nhiều cột, cột không rõ bề ngang: báo không chắc.

## So sánh gì

30 ảnh bốc ngẫu nhiên (seed 20261228) trong 546 ảnh bảng điểm và 12 ảnh mẫu (bằng, chứng chỉ, bảng điểm). Chấm bằng mắt trên hình vẽ, theo cột tên môn và cột điểm; chưa có đáp án từng ô. Ba luật thêm ở trên được chỉnh khi xem chính các ảnh này, nên số có phần lạc quan.

## Kết quả

30 ảnh ngẫu nhiên: 6 trang không có bảng, máy không nhận nhầm trang nào. 24 trang có bảng:

| | Trang | |
|---|---|---|
| Đúng cột tên môn và cột điểm | 15 | kể cả header 2 tầng, song ngữ, bảng chia hai nửa |
| Đúng một phần | 4 | nửa phải bảng không có header riêng (1) · mép trang cong (2) · sót vạch header (1) |
| Hỏng | 5 | ảnh chụp ngược (2) · header mất đường kẻ (2) · bảng kẻ nét đứt (1) |

12 ảnh mẫu: 7 trang có bảng thì đúng 3, một phần 2, hỏng 2.

- **Ngoài bảng**: bằng, chứng chỉ, phần đầu bảng điểm ra nhãn đúng gần hết (`Họ và tên`, `Ngày sinh`, `Xếp loại tốt nghiệp`…), chưa đếm từng box.
- **Bảng chia theo học kỳ**: mỗi học kỳ một bảng rời, chỉ bảng đầu có header, các bảng sau lấy hàng 1 làm nhãn, đúng luật đã chốt (nhãn không trùng tên nào nên coi như không có nhãn). Gặp ở 2 ảnh mẫu; cùng loại với nửa phải không có header ở trên.
- **Ảnh chụp ngược** (2 trang) không phải lỗi tìm nhãn: thử nghiệm đưa ảnh thô vào, trong app ảnh được xoay trước khi đọc. Không tính 2 trang này thì 22 trang: đúng 15, một phần 4, hỏng 3.
- **Hỏng thì thường ra nhãn vô nghĩa** (`Nói 2`, `7.8`) hoặc không chắc, không trùng tên cột nào. Có một trang nguy hiểm hơn: bảng xếp loại nằm dính dưới bảng điểm nên nhận nhầm nhãn `TÊN MÔN HỌC`, `MSMH`.
- Nền gỗ, vải quanh tờ giấy sinh nhiều box rác, không ảnh hưởng nhãn trong giấy.

## Chạy lại

Chép ảnh vào `out/in/`, rồi `sh pages.sh`, `sh label.sh` (Git Bash; container dev api và `ai-vietocr` đang bật). Đọc chữ lâu nhất, khoảng 20 giây mỗi trang; lần đầu 5 trang lỗi `fetch failed`, chạy lại là đọc nốt. Xem `out/view/`, `out/summary.txt`.
