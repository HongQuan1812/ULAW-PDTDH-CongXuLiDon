# Cách làm việc với người dùng

Rút ra từ những lần người dùng nhắc. Áp dụng cho mọi phiên, mọi máy.

## Trả lời

- **Luôn trả lời tiếng Việt có dấu**, kể cả ngay sau khi tóm tắt (compact) hội thoại. Từng có lần trả lời tiếng Anh sau compact, người dùng rất bực.
- **Ngắn gọn, khẳng định.** Câu hỏi đơn giản thì vài câu, không bảng dài, không kể mọi trường hợp. Nói thẳng kết quả, không rào đón; muốn chắc thì tự chạy thử trước rồi mới nói.
- **Mỗi ý một mục riêng.** Đang nói việc A thì không chen việc B (làm ngoài lề) vào giữa; phần ngoài lề để mục riêng. Từng chen "thêm PageHead dùng chung" vào câu về nút Tóm tắt, người dùng tưởng PageHead thuộc khung Tóm tắt.
- **Hỏi không phải bảo sửa.** Người dùng hỏi thì kiểm tra rồi trả lời, muốn sửa thì đề xuất và chờ đồng ý. Không bao giờ tự sửa chỗ ngoài việc đang làm (từng tự sửa giao diện 4 trang khác khi chỉ được hỏi).

## Quyết định

- **Việc đã đồng ý thì tự quyết chi tiết**, nói ngắn đã chọn gì, không hỏi lại. Chỉ hỏi khi đổi phạm vi, khó đảo ngược, hoặc là nghiệp vụ phải hỏi người khác.
- **Không tự commit, merge, push** khi chưa được cho phép rõ ràng. Đồng ý làm việc không có nghĩa là đồng ý commit. Sửa xong, chạy test thì để nguyên thay đổi, báo kết quả. Cũng **không nhắc, không đề xuất push / merge / tạo Pull Request** ở cuối báo cáo; người dùng tự bảo khi cần.
- **Làm đúng mô tả, không bày cơ chế.** Sửa bố cục thì làm thẳng theo lời người dùng, không tự thêm cơ chế phức tạp (vd hệ số co giãn, đo chiều cao bằng JS); chưa rõ thì hỏi.

## Code

- **Cùng một pattern, không ngoại lệ.** Người dùng chỉ ra lỗi ở một chỗ thì coi là ví dụ: tìm mọi chỗ cùng loại trong app, sửa hết trong cùng lần, báo lại danh sách. Đổi quy tắc thì sửa mọi dữ liệu, mẫu, test theo quy tắc mới, không thêm ngoại lệ giữ cái cũ.
- **Không lặp code.** Phải sửa nhiều chỗ cùng kiểu là dấu hiệu code lặp: gom thành hàm / component dùng chung rồi mọi chỗ gọi nó. Mỗi tệp một module, một chức năng. Áp dụng cả cho artifact.
- **Bảng: một lõi chức năng, dáng theo trang.** Mọi bảng dùng lõi ở `web/src/components/table`: khung cuộn ngang `tableScroll` (hẹp thì cuộn, không ẩn cột, không ghi tắt tên cột), cột đầu đứng yên `stickyFirst`, ô số `numeric` (canh trái như chữ; cột số hẹp vừa chữ nên vẫn đứng bên phải bảng), hàng tổng `totalRow`, dòng bấm được `rowLinkProps` (bấm hoặc Enter) + `goCell`. Trang chỉ thêm dáng (màu, cỡ chữ, khoảng cách) cho hợp trang. Thiếu chức năng thì thêm vào lõi, không viết riêng trong trang. Từng có 3 bảng tự viết lại khung cuộn, dòng bấm, hàng tổng; một bảng ẩn cột trên điện thoại, một bảng ghi tắt tên cột, một bảng làm trang tràn ngang vì thiếu đúng chỗ lõi đã sửa.

## Giao diện

- **Thẻ ngay hàng thẳng lối.** Thẻ cùng loại xếp cạnh nhau thì tiêu đề thẳng tiêu đề, mô tả thẳng mô tả dù có thẻ xuống dòng: mỗi thẻ `grid-row:span N; grid-template-rows:subgrid` trong lưới cha. Chỉ cho thẻ cao bằng nhau là chưa đủ.
- **Ô khóa thì xám, ô nhập thì trắng.** Giá trị app có sẵn, không sửa được vẫn nằm trong ô như ô nhập nhưng dùng `readOnly` (xám, viền đứt, hình ổ khóa: `global.css`); ô người dùng gõ thì trắng. Không để chữ trơn cạnh ô nhập, không chế kiểu khác. Các dòng cùng loại (vd danh sách key) có cùng các phần: ô tick, ô tên, nhãn.
- **Mỗi kiểu biểu đồ một loại số liệu**, không dùng lại cùng kiểu cho thứ khác (vd app Quản lý công việc: tròn = theo trạng thái, thanh ngang vàng = số việc theo thành viên, thanh chia đoạn = dung lượng nguồn, cột đứng = theo nhóm). Buộc phải trùng thì hỏi trước.
- **Mọi giao diện phải chạy tốt trên điện thoại.** Làm xong một màn hình (trang, khung, hộp thoại, menu) thì tự kiểm ở khổ điện thoại (390px, 360px) và máy tính trước khi báo xong: không tràn ngang, menu / hộp thoại nằm trong màn hình, nút xuống hàng gọn. Kiểm bằng cách mở trang thật và chụp lại (Chrome có sẵn trên máy, điều khiển bằng `playwright-core` cài ở thư mục tạm, không cài vào dự án), xem ảnh rồi mới nói. Từng làm xong menu ⋯ của trình soạn loại đơn mà chưa kiểm điện thoại, người dùng phải hỏi lại.
  **Chỉ kiểm khi giao diện đổi** (bố cục, màn hình, hộp thoại mới hoặc sửa dáng). Sửa chức năng mà giao diện không đổi (thêm API, sửa luật, thêm một nút vào chỗ có sẵn) thì kiểm chức năng chạy đúng một lần là đủ, không chụp từng khổ.
- **Artifact mô phỏng giống app thật**: đọc `tokens.css` và CSS trang gần nhất, dùng đúng màu, font Be Vietnam Pro, bo góc, khoảng cách; không chế giao diện mới.

## Máy

- Người dùng chạy Docker Desktop trên **Windows** (không WSL) để máy khác trong LAN vào được. Build trên Windows mà `apt-get` lỗi "Connection failed" là do mạng chặn header `Cache-Control: max-age=0`: Dockerfile đặt `Acquire::http::Max-Age "86400"` trước `apt-get update`; đừng nghi code.
- Docker trên Windows không báo tệp đổi cho container: sửa code xong thì restart container api / web (restart api là seed lại).

## Riêng Cổng xử lí đơn

- **Khung Thông tin đơn** (chi tiết đơn, nộp đơn mới): thẻ cao theo nội dung; Thông tin chung, Người nộp đơn, Người tiếp nhận, Người xử lí luôn hiện đủ; chỉ Lịch sử cao cố định và cuộn riêng; thẻ dài hơn màn hình thì cuộn trang.
- **Biểu đồ cột Thống kê loại đơn** (câu Số / Ngày, đã code ở `shared/src/business-rules/form-types--answer-stats.ts`). Số: ≤ 10 giá trị khác nhau thì mỗi giá trị một cột; còn lại chia đều tối đa 8 nhóm, độ rộng tròn (1, 2, 5, 10…), mốc đầu là bội của độ rộng. Ngày: < 2 tuần theo ngày · < 2 tháng theo tuần (cột ghi thứ Hai đầu tuần) · < 2 năm theo tháng · ≥ 2 năm theo năm.
- App **Quản lý công việc** là app riêng (repo `Quan-Li-Cong-Viec`): không đặt tệp của nó vào repo này.
