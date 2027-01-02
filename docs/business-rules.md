# Nghiệp vụ

Mô tả bằng lời các luật của cổng. Danh sách chính xác (quyền, trạng thái, mã, câu thông báo) nằm trong code ở `shared/`;
tệp này nói luật đó để làm gì và trỏ tới chỗ khai báo. Hai bên lệch nhau thì sửa cho khớp, `shared/` là chuẩn.

## Đăng nhập và tài khoản

- **Đăng nhập bằng tài khoản Google của trường.** Chỉ nhận email thuộc `SCHOOL_EMAIL_DOMAINS` (`shared/src/validators/auth.ts`),
  tính cả tên miền con (vd `...@student.hcmulaw.edu.vn`). Máy chủ kiểm tra email (đã được Google xác minh) khi Google chuyển về;
  không gửi tham số `hd` cho Google, nên muốn nhận thêm tên miền (kể cả người ngoài trường) chỉ cần thêm vào `SCHOOL_EMAIL_DOMAINS`.
  Email ngoài danh sách: không tạo tài khoản, không tạo phiên, trang Đăng nhập báo `AUTH_MESSAGES[403]`.
- **Email trường chưa có tài khoản** đăng nhập lần đầu: tự tạo tài khoản vai trò **Người nộp đơn**, họ tên để trống
  (không lấy từ Google), chưa bổ sung thông tin: người dùng tự nhập họ tên ở màn Bổ sung thông tin. Muốn ai là Người xử lí đơn / Admin thì Admin đổi vai trò, hoặc tạo tài khoản trước ở Quản lí tài khoản.
- **Lần đầu đăng nhập:** **Họ và tên**, **ngày sinh** và **số điện thoại** bắt buộc. CCCD không bắt buộc; có nhập thì phải đúng định dạng.
  Bỏ trống thì hiện "—", bổ sung sau bằng nút Sửa thông tin. Sửa thông tin của mình cũng bắt buộc ngày sinh, số điện thoại (cùng PUT /profile/me);
  Admin tạo, sửa tài khoản người khác thì ngày sinh, số điện thoại không bắt buộc (người đó tự điền khi đăng nhập lần đầu).
  Đã vào cổng mà hồ sơ của mình còn thiếu họ tên, ngày sinh hoặc số điện thoại (vd tài khoản có từ trước khi các ô này bắt buộc):
  hộp **Bổ sung thông tin** tự hiện ở mọi trang, không đóng được (chỉ Lưu hoặc Đăng xuất) cho tới khi lưu xong.
- **Kiểm tra thông tin tài khoản** (`shared/src/validators/profile.ts`): họ tên ít nhất 2 chữ; email là email trường, chưa tài khoản nào dùng;
  ngày sinh (nếu có, bắt buộc khi tự điền thông tin của mình) là ngày có thật, từ 01/01/1900, không sau hôm nay;
  CCCD (nếu có) đúng 12 số, bắt đầu bằng 0, không trùng; SĐT (nếu có, bắt buộc khi tự điền thông tin của mình) đúng định dạng.
- **Email không đổi được sau khi tạo**: email là tài khoản Google để đăng nhập.
- **Đơn lưu theo id tài khoản**, không chép tên, email vào đơn. Đổi tên cán bộ thì tên mới hiện ở mọi đơn họ tiếp nhận / xử lí.
- **CCCD là dữ liệu nhạy cảm**: mặc định trả về dạng che; chỉ trả số đầy đủ khi người dùng có quyền và yêu cầu (nút Hiện CCCD).
- **Xóa tài khoản** (chỉ Admin, nút Xóa ở cuối dòng bảng Quản lí tài khoản; không xóa được tài khoản của mình; chờ 10 giây, Hoàn tác được):
  - đơn người đó nộp còn **Đã nộp**, chưa ai tiếp nhận: xóa luôn (kèm tệp); đơn khác của người đó giữ lại;
  - đơn người đó đang xử lí: bỏ người xử lí; **Đang xét** về **Đã nộp** để người khác tiếp nhận, Cần bổ sung / Đã bổ sung giữ trạng thái;
  - tài khoản giữ lại để đơn, lịch sử đơn còn tên: tên thêm " (đã xóa)", không còn trong bảng, không đăng nhập được; email cũ tạo lại được tài khoản mới;
    CCCD, SĐT, ngày sinh, MSSV bị xóa; không gửi thư cho người đã xóa.
- Chưa có khóa tài khoản.

### Thông tin sinh viên

- MSSV, Lớp, Hình thức đào tạo, Ngành, Khóa học hiện tại, Khóa học gốc: lấy từ **database trường** (module `student-directory`), chỉ xem, không sửa trên cổng.
  Khóa gốc khác khóa hiện tại khi sinh viên bảo lưu hoặc học lại khóa sau. Tên và thứ tự các mục: `shared/src/api-contract/profile.ts`.
- Một email có thể gắn với **nhiều MSSV** (vd học văn bằng 2). Có một **MSSV chính**: mặc định MSSV trùng phần trước @ của email, người dùng đổi được.
  Chỉ chính người đó hoặc Admin đổi được.
- **Mỗi MSSV như một hồ sơ riêng**, cộng một **hồ sơ chung** (đơn không kèm MSSV).
  - Người có MSSV chọn hồ sơ chung bằng lựa chọn "Không dùng thông tin sinh viên" đầu danh sách MSSV; người không có MSSV thì chỉ có hồ sơ chung.
  - Trang thông tin cá nhân (Đơn đã nộp, Lịch học) theo hồ sơ đang dùng (nhãn "Đang dùng"). Đơn đã nộp chỉ hiện đơn của hồ sơ đang dùng
    (hồ sơ chung: đơn không kèm MSSV; không có MSSV thì mọi đơn). Hồ sơ chung không có Điểm, Lịch học, Lịch thi.
  - Nộp đơn thì lá đơn ghi MSSV chính lúc nộp (hồ sơ chung hoặc không có MSSV thì trống). Đơn nộp bằng hồ sơ nào giữ hồ sơ đó:
    đổi MSSV chính sau đó không đổi MSSV của đơn cũ, không chọn lại MSSV cho đơn đã nộp.
  - Xuất file điền MSSV ghi trong lá đơn; đơn không kèm MSSV (hoặc MSSV không tìm thấy trong database trường) thì để trống.
  - **Database trường không tới được**: bấm Gửi đơn mở hộp "MSSV của đơn": nhập tay MSSV (đúng 13 chữ số) hoặc chọn Không dùng thông tin sinh viên, rồi mới gửi
    (nộp thay cũng vậy). Máy chủ chỉ nhận MSSV nhập tay khi không đọc được database trường, đọc được thì vẫn ghi MSSV đang dùng.
    Đơn đã nộp hiện mọi đơn như tài khoản không có MSSV.
  - **MSSV sai**: đọc được database trường mà MSSV ghi trong đơn không thuộc người nộp (vd nhập tay sai) thì đơn tính vào hồ sơ chung.
    Chính người nộp mở trang thông tin cá nhân hoặc Đơn đã nộp thì đơn chuyển hẳn về hồ sơ chung (bỏ MSSV), báo lỗi một lần ghi mã các đơn đó,
    tự chuyển sang "Không dùng thông tin sinh viên" rồi chớp thẻ Đơn đã nộp và dòng các đơn đó. Ở trang khác (vd đang làm đơn) không đổi gì;
    người khác (vd Admin) xem thì không chuyển.
- Database trường có MSSV thiếu ngành, khóa hoặc lớp: mục trống ghi "—". Không có MSSV nào (vd cán bộ) thì ẩn cả phần, không báo lỗi.
- Tra theo **email đăng nhập** trong database trường (SQL Server `CoreUis`, chỉ đọc; bảng, cột: `api/src/student-directory/school-database/`), không cắt chuỗi email.
  Database trường ghi gì thì hiện đúng như vậy, không ghép thêm mục khác, không tự điền thay (vd khóa gốc trống thì để trống).
- Database trường không tới được: trang hồ sơ báo "Chưa lấy được thông tin sinh viên từ hệ thống của trường.", các trang khác vẫn dùng được.

### Lịch học

- Sinh viên xem lịch học của mình: mọi học kỳ của **MSSV chính**. Cán bộ, Admin (quyền xem hồ sơ người nộp đơn) xem được lịch học của người khác ở trang hồ sơ người đó, theo MSSV chính của người đó; người nộp đơn không xem được lịch người khác. Mỗi MSSV như một hồ sơ riêng: đổi MSSV chính ở khung Thông tin thì lịch đổi theo MSSV đó.
  Không có MSSV (vd cán bộ) thì không có thẻ, danh sách trống.
- Thẻ "Lịch học" trên trang hồ sơ hiện các buổi học hôm nay (môn, giờ). Trang Lịch học mặc định mở tuần hiện tại; có xem theo tuần, tháng, năm như lịch bên Quản lý công việc.
- Nút Lọc lọc theo Học kỳ, Môn, Lớp, Phòng, Hình thức học, Ngày. Ô tìm và bộ lọc được nhớ khi quay lại trang. Màu gắn với một môn trong một học kỳ: cùng màu ở lịch tuần, tháng, năm và ở Lịch thi (môn chỉ có lịch thi lấy màu kế tiếp); học lại ở học kỳ khác thì có thể màu khác. Các môn cùng học kỳ khác màu nhau (quá 8 môn thì lặp), khác học kỳ thì màu có thể trùng. Lịch tuần, tháng có chú thích màu; lịch năm không có.
- Lấy từ database trường (chỉ đọc; bảng, cột: mục `LICH_HOC` trong `school-database/`). Giờ học theo bậc đào tạo (vd tiết 1 bắt đầu 6h40 hoặc 7h00); thiếu thì lấy giờ tiết chuẩn.
  Buổi nghỉ bị xóa khỏi lịch trường nên không hiện; buổi học bù hiện như buổi thường.
- **Học trực tuyến**: trường không có cột đánh dấu buổi trực tuyến, buổi học trực tuyến được xếp vào một phòng riêng (`PhongTT`; tên phòng ở mục
  `LICH_HOC.PHONG_TRUC_TUYEN` trong `school-database/`). Buổi ở phòng đó ghi "Trực tuyến" thay cho phòng, khối trên lịch có viền đậm
  (như hạn chót bên Quản lý công việc), chú thích dưới lịch có ô "Trực tuyến" khi kì đang xem có buổi trực tuyến.
  Bộ lọc **Hình thức học**: Trực tiếp / Trực tuyến (chưa xếp phòng thì không thuộc loại nào); bộ lọc Phòng chỉ có phòng thật.
- Thẻ và trang Lịch học ghi "Lịch học có thể thay đổi, hãy xem thông báo chính thức của trường" (như Lịch thi, Điểm).
- Database trường không tới được: báo "Chưa lấy được lịch học từ hệ thống của trường.". Demo `dev-student-schedule` sinh lịch giả theo MSSV.

### Lịch thi

- Ai xem được, theo MSSV nào: như Lịch học (MSSV chính; cán bộ, Admin xem của người khác; không có MSSV hoặc hồ sơ chung thì không có thẻ).
- Chỉ lấy ca thi trường đánh dấu **đang dùng** (cột `IsUsed` = 1; trống hoặc 0 thì bỏ). Trường không có cột nào đánh dấu lịch thi đã chính thức,
  nên thẻ và trang ghi "Lịch thi có thể thay đổi, hãy xem thông báo chính thức của trường".
- Thẻ "Lịch thi" trên trang hồ sơ hiện mọi ca thi sắp tới (ngày, giờ, môn, phòng), gần trước; quá khoảng 3 ca thì cuộn trong thẻ.
- Trang Lịch thi là lịch Năm / Tháng / Tuần như Lịch học (dùng chung khung), mở ở tháng có ca thi sắp tới gần nhất;
  ô tìm, nút Lọc theo Học kỳ, Môn, Lớp, Phòng, Ngày thi. Ca chỉ ghi buổi đặt lên lịch: Sáng 07:00–11:30, Chiều 13:00–17:00,
  Cả ngày hoặc không ghi giờ 07:00–17:00; có giờ bắt đầu mà thiếu giờ kết thúc thì dài 2 tiếng. Chữ giờ trên khối vẫn ghi đúng như trường.
- Một ca thi nhiều phòng thì ghi hết các phòng. Trường chỉ ghi buổi (Sáng, Chiều, Cả ngày) thì hiện buổi; không ghi giờ thì "Chưa có giờ"; chưa có phòng thì "Chưa xếp phòng".
- Lấy từ database trường (chỉ đọc; bảng, cột: mục `LICH_THI` trong `school-database/`). Ngày thi = ngày đầu tuần thi cộng thứ.
- Database trường không tới được: báo "Chưa lấy được lịch thi từ hệ thống của trường.". Demo `dev-student-schedule` sinh lịch thi giả từ lịch học giả.

### Điểm

- Ai xem được, theo MSSV nào: như Lịch học (MSSV chính; cán bộ, Admin có quyền xem hồ sơ người nộp đơn xem của người khác; không có MSSV hoặc hồ sơ chung thì không có thẻ).
- Lấy từ database trường (chỉ đọc; bảng, cột: mục `DIEM` trong `school-database/`): điểm từng môn, GPA từng học kỳ, GPA tích lũy.
  **Dùng số trường đã tính**, cổng không tự tính lại GPA hay tín chỉ.
- Một MSSV học nhiều chương trình đào tạo: lấy GPA của chương trình có **nhiều tín chỉ tích lũy nhất**.
- Thẻ "Điểm" nằm trước thẻ Lịch học, hiện GPA tích lũy (chữ lớn), số tín chỉ tích lũy (cùng hàng chữ "GPA tích lũy") và biểu đồ đường GPA từng học kỳ.
- Biểu đồ GPA từng học kỳ: học kỳ cũ bên trái, chỉ các học kỳ trường đã tính GPA (học kỳ đang học chưa có); trục dọc theo khoảng GPA, không từ 0.
  Rê chuột hiện tên học kỳ và GPA. Ở thẻ Điểm trục ngang chỉ ghi học kỳ đầu và cuối; ở trang Điểm ghi dưới từng chấm, thiếu chỗ thì ghi cách đều, luôn có đầu và cuối.
- Nút **Thang 4 / Thang 10** có ở thẻ Điểm và ở cả hai thẻ của trang Điểm, dùng chung một lựa chọn: bấm nút nào cũng đổi cả trang,
  chọn thang nào thì mọi chỗ chỉ hiện điểm thang đó. Lựa chọn giữ khi chuyển trang, tải lại trang thì về Thang 4.
- Trang Điểm có hai thẻ:
  - **Thống kê GPA**: GPA tích lũy, tín chỉ tích lũy, ngày trường cập nhật; bên phải (điện thoại: bên dưới) là biểu đồ GPA từng học kỳ.
  - **Điểm từng học kỳ**: mỗi học kỳ một nhóm đóng / mở, học kỳ mới ở trên; mở trang thì chỉ mở sẵn học kỳ mới nhất đã có điểm.
    Nhóm đang đóng ghi GPA học kỳ ở cuối thanh tiêu đề; mở ra thì là bảng môn (Môn học, Tín chỉ, điểm theo thang đang chọn, Điểm chữ), dòng cuối tô xanh là GPA học kỳ.
- Từng môn: chưa có điểm chữ thì ghi "Chưa có điểm"; môn chỉ chấm Đạt / Không đạt (P, F) ghi "Không tính GPA" và "Đạt" (xanh) hoặc "Không đạt";
  điểm đặc biệt (vd I, R, M) hiện đúng chữ trường ghi; môn không đạt tô đỏ. Học kỳ chưa có GPA ghi "Chưa có GPA".
- Thẻ Điểm (dưới cùng) và thẻ Điểm từng học kỳ (dưới tiêu đề) ghi "Điểm có thể thay đổi, hãy xem thông báo chính thức của trường" (như Lịch học, Lịch thi).
- Database trường không tới được: báo "Chưa lấy được điểm từ hệ thống của trường.". Demo `dev-grades` sinh điểm giả từ lịch học giả.

## Lịch học toàn trường

- Trang `#/lich-hoc-toan-truong`, mục menu ngay sau Thông tin cá nhân, **mọi vai trò** đều xem được. Lịch học mọi lớp học phần của một học kỳ,
  để sinh viên muốn chuyển lớp, chuyển ngành biết có lớp nào, học khi nào. Chỉ có lịch học, không có lịch thi; không hiện sĩ số.
- Lấy từ database trường (chỉ đọc; bảng, cột: mục `LICH_TOAN_TRUONG` trong `school-database/`). Máy chủ giữ kết quả đã đọc
  **10 phút** trong bộ nhớ (`SCHOOL_SCHEDULE_CACHE_MINUTES`) để nhiều người cùng xem không phải đọc lại: trường sửa lịch thì **trễ tối đa 10 phút** mới thấy;
  nút ↻ chỉ tải lại từ máy chủ, không bỏ qua 10 phút này. Restart backend là mất, lần xem đầu sau đó đọc lại.
- **Học kỳ**: chọn trong nút Lọc (điều kiện Học kỳ, có sẵn khi mở bảng Lọc); mỗi lần chỉ xem một học kỳ, có nhiều điều kiện Học kỳ thì lấy điều kiện
  "Học kỳ bằng …" đầu tiên. Không chọn thì là **học kỳ đang học**: học kỳ có nhiều buổi học nhất trong khoảng hôm nay ± 14 ngày (`CURRENT_TERM_WINDOW_DAYS`;
  ngày đầu / cuối học kỳ của trường không dùng được vì có buổi lệch sang năm sau). Tên học kỳ đang xem ở đầu thẻ.
- **Chưa tìm, chưa lọc thì không hiện lớp nào** (cả Danh sách lẫn Lịch), chỉ có câu "Hãy sử dụng ô tìm hoặc bộ lọc để tìm thứ bạn muốn.":
  người xem thường chỉ cần vài môn, không cần cả học kỳ. Chỉ chọn Học kỳ cũng tính là chưa lọc.
- Nút **Danh sách / Lịch** (như Quản lý công việc):
  - **Danh sách**: nhóm theo môn (mã môn, số tín chỉ), đóng / mở; tối đa 3 môn thì mở sẵn hết. Mỗi lớp học phần: mã lớp, giảng viên giảng chính
    (chưa có thì "Chưa phân công giảng viên"), các khung học (thứ, tiết, giờ, phòng hoặc "Trực tuyến", từ ngày – đến ngày, số buổi),
    lớp sinh hoạt được xếp học (trường không xếp thì không có dòng này). Khung học là các buổi cùng lớp, thứ, tiết, giờ, phòng gộp lại.
  - **Lịch**: lịch Tháng / Tuần dùng chung khung với Lịch học (không có lịch Năm vì quá nhiều buổi), mở ra là tháng hiện tại
    (hôm nay ngoài học kỳ thì tháng đầu học kỳ). Buổi học **tải theo tháng**: kì đang xem chạm tháng nào trong học kỳ thì tải tháng đó, tháng đã tải thì dùng lại.
    Vẽ mọi lớp khớp ô tìm, bộ lọc, **không giới hạn số lớp**. Khối ghi môn, giờ, tiết, mã lớp, phòng; mở khối thì thêm giảng viên.
    Màu theo môn, buổi trực tuyến có viền đậm (như Lịch học); không có chú thích màu môn (một ngày tới cả trăm buổi, chú thích quá dài), chú thích chỉ có ô "Trực tuyến". Đổi học kỳ thì lịch về tháng mặc định.
- Ô tìm (môn, lớp, giảng viên, phòng) và nút Lọc: Học kỳ, Môn, Lớp học phần, Giảng viên, Lớp sinh hoạt, Thứ, Phòng, Hình thức học
  (một lớp nhiều giảng viên / lớp sinh hoạt / phòng / thứ thì khớp khi có một giá trị trùng). Ô tìm, bộ lọc nhớ khi đi trang khác rồi quay lại.
- Database trường không tới được: báo "Chưa lấy được lịch học toàn trường từ hệ thống của trường.". Demo `dev-student-schedule` sinh lịch giả (`dev-school-schedule.ts`), có cả buổi trực tuyến.

## Thống kê

- Trang `#/thong-ke`, mục menu ngay sau Lịch học toàn trường; cần quyền `viewStats` (Người quản lí, Admin). Số liệu **theo năm học**, không chọn học kỳ ở tab nào.
  Năm học tính từ 01/8 tới 31/7 năm sau (trường nhập học tháng 8).
- **Đầu trang**: Bậc (danh mục bậc của trường) · Hình thức (danh mục của trường, có "Tất cả hình thức") · Năm học (từ khóa nhập học sớm nhất tới năm học đang học);
  mở trang thì chọn sẵn Đại học, Chính quy, năm học đang học. Bậc, Hình thức của một sinh viên lấy theo khóa của lớp sinh hoạt; mỗi sinh viên thuộc đúng một khóa,
  nên "Tất cả hình thức" là cộng các hình thức. Tab: **Quy mô · Tốt nghiệp · Học tập và đào tạo · Học phí · Đơn từ**.
- Quy mô, Tốt nghiệp, Học tập, Học phí đọc database trường (chỉ đọc, chỉ đếm tổng, không lấy thông tin cá nhân; bảng, cột: mục `THONG_KE` trong `school-database/`).
  Máy chủ đọc một lần cho mọi Bậc, Hình thức rồi giữ **10 phút** (`STATS_CACHE_MINUTES`) như Lịch học toàn trường: trường sửa số thì trễ tối đa 10 phút; nút ↻ không bỏ qua 10 phút này.
  Database trường không tới được: báo "Chưa lấy được số liệu thống kê từ hệ thống của trường.". Demo `dev-stats` sinh số giả.
- **Thẻ chỉ số**: tên · số của năm đang chọn · so với năm trước · cột nhỏ năm đang chọn (bên phải cùng, tô đậm) và tối đa 4 năm liền trước, mỗi cột ghi số trên đầu;
  bấm một cột để đổi năm của cả trang · một dòng cách tính. Năm trước khi trường có số của thẻ thì không có cột; chọn năm đó thì thẻ ghi "Chưa có số liệu".
  - So với năm trước: số đếm, số thập phân, số ngày so theo phần trăm thay đổi; tỉ lệ so theo điểm phần trăm. ▲ tăng, ▼ giảm; **màu theo tốt / xấu** của từng thẻ
    (`better` của thẻ): tốt xanh, xấu đỏ, không tốt không xấu xám.
  - Tăng là tốt: SV nhập học, đang học, có đăng ký học phần, tốt nghiệp. Giảm là tốt: SV thôi học, nghỉ học tạm thời, tỉ lệ SV rớt học phần, SV còn nợ học phí,
    thời gian xử lí trung bình, tỉ lệ đơn trễ hạn, tỉ lệ đơn phải bổ sung. Xám: lớp học phần mở, sĩ số trung bình, tỉ lệ buổi học trực tuyến, tổng số đơn.
- **Vành khuyên**: các phần nhiều nhất mỗi phần một màu (loại đơn 5, còn lại 7), phần còn lại gộp "Khác (n …)" màu xám, bấm để xem danh sách.
  Khối nào cũng có khung; khối rộng nằm chung lưới với thẻ, lấp các ô còn trống. Chỉ tab có một khối duy nhất (Tốt nghiệp) thì không khung.
- **Quy mô** (sáu thẻ, bảng Theo ngành):
  - SV nhập học: SV của khóa nhập học năm này.
  - SV đang học: SV trường ghi trạng thái Còn học trong năm; cao hơn số thật sự đi học vì trường không cập nhật hết (xem thẻ có đăng ký học phần).
  - SV có đăng ký học phần: SV đăng ký ít nhất 1 lớp học phần trong năm.
  - SV thôi học (thôi học, buộc thôi học, chuyển trường) và SV nghỉ học tạm thời: đếm ở năm **lần đầu** có trạng thái đó; năm sau còn nghỉ thì không đếm lại.
    Trạng thái chỉ tin tới năm học (học kỳ trường ghi không đúng).
  - SV tốt nghiệp: SV có **năm tốt nghiệp** là năm này.
  - **Bảng Theo ngành** (dưới sáu thẻ): mỗi ngành một dòng, số của năm đang chọn: Sinh viên có đăng ký học phần (số chính, câu "▲ 6,8% so với năm trước" như thẻ chỉ số: so với số đăng ký của chính ngành đó năm học trước, cùng Bậc, Hình thức; tăng xanh giảm đỏ; năm trước chưa có số thì không có mũi tên)
    · Sinh viên nhập học · Sinh viên tốt nghiệp. Hàng Tổng so tổng năm này với tổng năm trước. Nhiều SV có đăng ký trước; ngành cả ba số đều 0 thì không hiện. Hàng **Tổng** ở cuối (nền xanh như dòng GPA học kỳ ở trang Điểm)
    tính cả ngành không hiện. Khung hẹp (điện thoại) thì cuộn ngang như mọi bảng, cột tên ngành đứng yên.
    Nút **Bảng | Biểu đồ** (như tab Tốt nghiệp, mở ra là Biểu đồ), cả hai trong cùng một khung. Biểu đồ: ba vành khuyên, mỗi vành một cột của bảng (có đăng ký học phần,
    nhập học, tốt nghiệp); 7 ngành nhiều SV có đăng ký nhất có màu riêng, cùng màu ở cả ba vành, còn lại gộp "Khác"; bấm một ngành cũng mở chi tiết ngành.
  - Ngành của SV là ngành trường ghi cho SV, **mỗi SV đúng một ngành**; gom theo **tên ngành** (khóa cũ có nhiều mã ngành trùng tên). Mã ngành không có trong
    danh mục của trường thì vào "Chưa ghi ngành". Trường không lưu song ngành, liên ngành riêng: chương trình liên ngành (vd Quản trị - Luật) là một ngành.
    Chuyên ngành (Dân sự, Hình sự…) chỉ có trong tên chương trình đào tạo nên không thống kê.
  - Bấm một ngành → **chi tiết ngành** (nút "‹ Quay lại tất cả ngành"): sáu thẻ như trên nhưng chỉ đếm SV ngành đó, vẫn theo Bậc, Hình thức, Năm học;
    cột năm bắt đầu từ năm ngành có SV nhập học đầu tiên (ngành mới mở thì ít cột).
- **Năm tốt nghiệp** của một SV, một cách tính duy nhất (`graduationYearSql`), dùng cho thẻ SV tốt nghiệp và tab Tốt nghiệp, tính lại mỗi lần đọc:
  năm học của quyết định công nhận tốt nghiệp (theo ngày kí); không có quyết định thì năm học có trạng thái Tốt nghiệp lần đầu, lùi 1 năm nếu lần đầu ở học kỳ 1
  (trường ghi trạng thái từ học kỳ sau khi tốt nghiệp); không có cả hai thì chưa tốt nghiệp. Có quyết định bổ sung sau thì lần đọc sau lấy theo quyết định.
- **Tốt nghiệp**: Tỉ lệ tốt nghiệp theo năm nhập học, chỉ theo Bậc, Hình thức (ô Năm học ẩn). Nút **Bảng | Biểu đồ**, mở ra là Biểu đồ.
  Mỗi khóa một cột chồng (cao = số SV): tốt nghiệp sau ≤3 · 4 · 5 · 6 · 7+ năm (xanh đậm dần; khóa 2020 tốt nghiệp năm học 2023-2024 là sau 4 năm),
  thôi học (đỏ), chưa xác định (sọc xám); mỗi SV vào đúng một phần. Biểu đồ cuộn ngang, mở ra ở các khóa mới nhất, trục co giãn theo các cột đang thấy;
  rê chuột / chạm một cột thì hiện số từng phần. Bảng: mỗi khóa một dòng, phần trăm từng phần.
- **Học tập và đào tạo**. Chữ dùng: **học phần** là môn (vd Luật Dân sự 1), **lớp học phần** là một lớp mở cho học phần trong một học kỳ.
  - Trang đầu: Lớp học phần mở (lớp có SV của Bậc, Hình thức đang chọn đăng ký) · Sĩ số trung bình mỗi lớp học phần (lượt đăng ký ÷ số lớp)
    · Tỉ lệ buổi học trực tuyến (buổi ở phòng trực tuyến ÷ mọi buổi của các lớp đó) · vành khuyên Lượt đăng ký học phần theo đơn vị phụ trách
    · vành khuyên Lượt rớt học phần theo đơn vị phụ trách (cùng màu đơn vị với vành trên).
  - Đơn vị phụ trách là đơn vị của học phần; học phần trường chưa ghi đơn vị thì vào "Chưa ghi đơn vị phụ trách". Rớt = điểm chữ F; chưa có điểm, điểm đặc biệt không tính.
  - Bấm một đơn vị ở vành khuyên → **chi tiết đơn vị** (nút "‹ Quay lại tất cả đơn vị"): ba thẻ trên của riêng đơn vị · Tỉ lệ sinh viên rớt học phần
    (SV rớt ít nhất 1 học phần của đơn vị ÷ SV có điểm học phần của đơn vị) · vành khuyên Học phần được đăng ký nhiều nhất.
  - Không có cảnh báo học vụ (trường không lưu).
- **Học phí**: một thẻ Sinh viên còn nợ học phí: SV khác nhau còn ít nhất 1 lớp học phần trường ghi "Nợ HP", theo năm học của lớp học phần;
  không tính SV có trạng thái mới nhất là nghỉ học tạm thời hoặc thôi học (trường không xóa dòng nợ của các bạn này). Trường chỉ có số từ học kỳ 2 năm 2023-2024,
  chỉ có tình trạng hiện tại (không có số tiền, không có ngày): năm cũ là nợ còn tới giờ.
- **Đơn từ**: đơn của cổng, **không theo Bậc, Hình thức**; đơn thuộc năm học theo ngày nộp. Tổng số đơn · Thời gian xử lí trung bình (nộp → duyệt / từ chối, ngày làm việc)
  · Tỉ lệ đơn trễ hạn (trên số đơn có hạn xử lí) · Tỉ lệ đơn phải bổ sung · vành khuyên Theo loại đơn · Theo tình trạng hạn (như Quản lí đơn).
  Năm trước khi cổng chạy ghi "Cổng chưa chạy năm này".

## Vai trò và quyền

Bốn vai trò: **Người nộp đơn**, **Người xử lí đơn**, **Người quản lí**, **Admin**. Vai trò nào có quyền gì, thấy trang nào: `ROLES` trong
`shared/src/business-rules/accounts--permissions.ts`; ý nghĩa từng quyền: `PERMISSIONS` trong `shared/src/aux-schema/accounts--roles.ts`.
Giao diện ẩn / hiện nút theo quyền; **máy chủ kiểm tra lại mọi quyền**.

| Chức năng | Quyền | Người nộp đơn | Người xử lí đơn | Người quản lí | Admin |
|---|---|:---:|:---:|:---:|:---:|
| Trang mở ra sau khi đăng nhập | | Thông tin cá nhân | Quản lí đơn | Quản lí đơn | Quản lí đơn |
| Xem, sửa thông tin cá nhân của mình | | ✓ | ✓ | ✓ | ✓ |
| Xem Lịch học toàn trường | | ✓ | ✓ | ✓ | ✓ |
| Xem Thống kê | `viewStats` | ✗ | ✗ | ✓ | ✓ |
| Nộp đơn cho chính mình | `submit` | ✓ | ✓ | ✓ | ✓ |
| Sửa đơn của mình (khi còn sửa được) | `editOwn` | ✓ | ✓ | ✓ | ✓ |
| Xóa đơn của mình (khi chưa được tiếp nhận) | `deleteOwn` | ✓ | ✓ | ✓ | ✓ |
| Xem tất cả đơn (Quản lí đơn, chi tiết đơn người khác) | `viewAll` | ✗ | ✓ | ✓ | ✓ |
| Tiếp nhận đơn | `receive` | ✗ | ✓ | ✓ | ✓ |
| Yêu cầu bổ sung / Duyệt / Từ chối đơn **mình phụ trách** | `decide` | ✗ | ✓ | ✓ | ✓ |
| Yêu cầu bổ sung / Duyệt / Từ chối đơn **người khác phụ trách** | `decideAny` | ✗ | ✗ | ✗ | ✓ |
| Chuyển giao đơn cho người xử lí khác | `transfer` | ✗ | ✓ | ✓ | ✓ |
| Xem, viết ghi chú nội bộ trên đơn; sửa, xóa ghi chú của mình | `internalNotes` | ✗ | ✓ | ✓ | ✓ |
| Xem thông tin người nộp đơn khác | `viewApplicant` | ✗ | ✓ | ✓ | ✓ |
| Sửa thông tin người nộp đơn khác | `editApplicant` | ✗ | ✗ | ✗ | ✓ |
| Nộp đơn thay người nộp đơn khác | `submitForApplicant` | ✗ | ✗ | ✗ | ✓ |
| Sửa nội dung đơn của người khác (khi còn sửa được) | `editAnyForm` | ✗ | ✗ | ✗ | ✓ |
| Xóa đơn đã Duyệt / Từ chối **mình phụ trách** | `deleteForm` | ✗ | ✓ | ✓ | ✓ |
| Xóa đơn **người khác** nộp (khi chưa được tiếp nhận) | `deleteAnyForm` | ✗ | ✗ | ✗ | ✓ |
| Xóa đơn đã Duyệt / Từ chối **người khác phụ trách** | `deleteAnyForm` | ✗ | ✗ | ✗ | ✓ |
| Quản lí tài khoản: tạo, sửa thông tin và vai trò | `manageAccounts` | ✗ | ✗ | ✗ | ✓ |
| Quản lí loại đơn: tạo, sửa, mở / đóng, xóa | `manageFormTypes` | ✗ | ✓ | ✓ | ✓ |
| Cấu hình email | `manageEmail` | ✗ | ✓ | ✓ | ✓ |
| Nguồn dữ liệu: xem tình trạng kết nối database trường (bản thử dev có thêm nút Ngắt kết nối / Kết nối, `dev-school-database-switch`, chỉ trong bộ nhớ, restart backend là nối lại) | `manageDataSources` | ✗ | ✗ | ✗ | ✓ |
| Sao lưu: nơi lưu, sao lưu ngay, lịch định kì, lịch sử, tải bản sao lưu về | `manageBackups` | ✗ | ✗ | ✗ | ✓ |
| Ngày nghỉ: thêm, sửa, xóa ngày nghỉ (lễ, Tết, nghỉ bù) để tính hạn xử lí | `manageHolidays` | ✗ | ✗ | ✗ | ✓ |

Ghi chú:
- Quản lí tài khoản, Giao diện, Cấu hình email, Nguồn dữ liệu, Sao lưu, Ngày nghỉ không có mục riêng trên menu: menu có một mục **Cấu hình** (`#/cau-hinh`), trong đó mỗi trang một thẻ,
  bấm thẻ thì mở trang đó (`#/cau-hinh/tai-khoan`, `#/cau-hinh/giao-dien`, `#/cau-hinh/email`, `#/cau-hinh/nguon-du-lieu`, `#/cau-hinh/sao-luu`, `#/cau-hinh/ngay-nghi`), đầu mỗi trang có nút "‹ Quay lại Cấu hình". Mỗi vai trò chỉ thấy thẻ của trang mình được vào;
  không được vào trang nào thì không có mục Cấu hình.
- **Giao diện** (`#/cau-hinh/giao-dien`): mọi vai trò đều vào được (kể cả Người nộp đơn), không cần quyền. Chọn **Theo máy** (mặc định, đổi theo cài đặt sáng / tối của máy), **Nền sáng** hoặc **Nền tối**.
  Áp dụng ngay, lưu trên trình duyệt đang dùng (`localStorage`), không lưu ở máy chủ: đổi máy / trình duyệt thì chọn lại.
- **Người quản lí** (vd trưởng phòng đào tạo): mọi quyền của Người xử lí đơn, thêm xem Thống kê.
- **Admin không tự đổi được vai trò của chính mình**, để không tự khóa mình khỏi trang Quản lí tài khoản (`canChangeAccountRole`).
- Tài khoản có quyền xử lí đơn tự có trong danh sách **Chuyển giao**. Đổi một cán bộ sang Người nộp đơn thì họ không còn trong danh sách đó,
  nhưng các đơn họ đang phụ trách vẫn giữ nguyên.
- Chuyển giao: ai có quyền `transfer` cũng chuyển giao được mọi đơn, không cần là người phụ trách (`canTransferForm`).
- Hồ sơ của cán bộ (vai trò có quyền `decide`) có mục "Đơn phụ trách": các đơn người đó là người tiếp nhận hoặc người xử lí.

## Vòng đời lá đơn

Trạng thái và tên hiện: `shared/src/aux-schema/forms--statuses.ts`. Trạng thái nào làm được gì: `shared/src/business-rules/forms--statuses.ts`.

```
nop Đã nộp ──Tiếp nhận──▶ xet Đang xét ──▶ duyet Đã duyệt
                              │       └──▶ tc Từ chối
                              └──▶ bs Cần bổ sung ──người nộp sửa, lưu──▶ bsg Đã bổ sung ──Tiếp nhận lại──▶ xet
```

| Việc | Được khi | Luật trong code |
|---|---|---|
| Sửa đơn | `nop`, `bs`, `bsg` | `EDITABLE`, `canEditForm` |
| Tiếp nhận | `nop`, `bsg` | `RECEIVABLE`, `canReceiveForm` |
| Chuyển giao | `xet`, `bs`, `bsg` | `TRANSFERABLE`, `canTransferForm` |
| Yêu cầu bổ sung / Duyệt / Từ chối | `xet` | `DECIDABLE`, `canDecideOn` |
| Người nộp, Admin xóa đơn | `nop` | `UNRECEIVED`, `canDeleteForm` |
| Cán bộ xóa đơn | `duyet`, `tc` | `FINISHED`, `canDeleteForm` |

- Người tiếp nhận trở thành người xử lí của đơn. Chuyển giao đổi người xử lí.
- **Lí do** khi Yêu cầu bổ sung hoặc Từ chối là không bắt buộc. Lí do bị xóa khi đơn được tiếp nhận lại và khi Duyệt.
- **Xóa đơn**: người nộp xóa được đơn của mình, Admin xóa được mọi đơn, khi chưa ai tiếp nhận (`nop`; đơn Đã bổ sung thì không, vì đã qua một lần tiếp nhận). Cán bộ xóa được đơn Đã duyệt / Từ chối, coi như xong. Nút "Xóa đơn" ở đầu trang chi tiết đơn, hoặc icon xóa ở hàng của bảng Đơn đã nộp, Quản lí đơn, Đơn phụ trách. Xóa thì mất luôn tệp (cả trên ổ đĩa), ghi chú nội bộ, lịch sử.
- **Hoàn tác trong 10 giây** (để tránh bấm nhầm, thay cho hộp hỏi lại; giống Quản lí công việc): mọi thao tác đổi dữ liệu không gửi lên máy chủ ngay mà chờ **10 giây**:
  Nộp đơn mới, Lưu thay đổi đơn, Tiếp nhận, Chuyển giao, Yêu cầu bổ sung, Duyệt, Từ chối, Xóa đơn, xóa ghi chú nội bộ, Lưu / xóa phiên bản loại đơn, Xóa loại đơn,
  thêm / sửa / xóa ngày nghỉ, tạo / sửa tài khoản (kể cả sửa thông tin của chính mình), Lưu cấu hình email.
  Trong lúc chờ có thanh "có hiệu lực sau N giây · Hoàn tác" ở góc trái dưới. Bấm Hoàn tác thì không có gì được gửi đi; bấm Ngay và luôn thì làm liền. Nền hộp rút dần theo số giây còn lại.
  Mỗi mục (đơn, loại đơn, ngày nghỉ, tài khoản…) chỉ chờ một thao tác một lúc; bấm thêm thì báo đang chờ. Việc chờ nằm ở trình duyệt (`web/src/lib/undoScheduler.ts`, `features/undo/`),
  máy chủ không đổi; còn việc chờ mà đóng hẳn trang thì trình duyệt hỏi lại. Sang trang khác thì việc vẫn chờ, vẫn gửi.
  Hộp thoại bấm lưu thì đóng ngay; gửi lỗi (vd trùng, mất mạng) thì báo đỏ và hộp hiện lại đúng như lúc bấm, đầu hộp ghi lí do.
  **Lưu ngay, không chờ**: gửi / sửa ghi chú nội bộ (như bình luận), điền thông tin lần đầu, gửi thư thử, trang Sao lưu (như Quản lí công việc).
- **Nháy dòng đơn vừa mở** (giống Quản lí công việc): rời trang chi tiết đơn thì bảng đơn (Quản lí đơn, Đơn đã nộp, Đơn phụ trách, bảng đơn ở trang thông tin một người)
  cuộn tới dòng của đơn vừa mở, dòng đó sáng lên rồi mờ dần trong 1,6 giây, để biết đơn vừa xem nằm ở đâu. Đơn không có ở trang bảng đang hiện thì không nháy.
  Ở trang chi tiết đơn không nháy gì (`web/src/lib/flash.ts`).
- Mọi bước chuyển trạng thái đi qua **một chỗ duy nhất** ở máy chủ (`forms/workflow.service.ts`).
- **Lịch sử đơn**: mỗi lần nộp đơn, sửa đơn, bổ sung đơn (sửa đơn Cần bổ sung), tiếp nhận, yêu cầu bổ sung, duyệt, từ chối, chuyển giao ghi một dòng:
  ai làm, lúc nào, đơn sang trạng thái nào, lí do (yêu cầu bổ sung, từ chối), cán bộ nhận (chuyển giao). Ghi trong cùng transaction với việc đó; việc bị từ chối (403, 409…) không ghi.
  Nộp thay thì người làm là cán bộ bấm nộp. Ai xem được đơn thì xem được lịch sử: mục **Lịch sử** cuối khung "Thông tin đơn" ở trang chi tiết đơn,
  cũ nhất ở trên, chấm màu theo trạng thái sau việc đó (sửa đơn, chuyển giao không đổi trạng thái thì chấm xám).
- **Mã đơn** `<TIỀN TỐ>-<NĂM>-<PHIÊN BẢN>-<STT>`, vd `XMR-2026-001-00001` (`shared/src/business-rules/forms--codes.ts`).
  Số thứ tự tăng theo từng tiền tố và từng năm, đếm tiếp qua các phiên bản. Máy chủ sinh mã trong transaction.
- **Nộp đơn lưu câu trả lời và mọi tệp trong một lần** (tệp đã tải lên chỗ tạm từ lúc chọn, mục Gửi tệp). Máy chủ kiểm tra hết; sai một chỗ thì không lưu gì.
  Đơn lưu kèm **bản chụp cấu trúc loại đơn lúc nộp**, nên sửa loại đơn sau này không làm hỏng đơn cũ.

### Câu thông báo trên trang chi tiết đơn

Giống nhau với mọi người xem. Khai báo ở `STATUS_NOTICE` trong `web/src/pages/form/FormDetailPage.tsx`.
Có lí do của Phòng Đào tạo thì hiện thêm dòng "Phòng Đào tạo: <lí do>".
Cần bổ sung / Đã duyệt / Từ chối thì câu thông báo ghi kèm lúc ra quyết định (`decidedAt`, lưu mỗi lần ra quyết định, kể cả Yêu cầu bổ sung).

### Ghi chú nội bộ

- Cán bộ (quyền `internalNotes`) để lại ghi chú trên một lá đơn, nối thành chuỗi theo thứ tự viết, như bình luận.
  **Người nộp đơn không thấy**, không biết có ghi chú. Khác với lí do Yêu cầu bổ sung / Từ chối (người nộp đơn thấy).
- Mỗi ghi chú có người viết, lúc viết; nội dung là văn bản có định dạng, không được trống.
- **Chỉ người viết sửa, xóa được ghi chú của mình** (`canEditFormNote`), Admin cũng không sửa, xóa ghi chú người khác. Sửa thì hiện "đã sửa".
- Trang chi tiết đơn: nút tròn ở góc phải dưới, có số ghi chú; bấm thì mở khung ghi chú, kéo góc trên bên trái để co giãn.
- Bảng Quản lí đơn và Đơn phụ trách có cột **Ghi chú**: số ghi chú của đơn (`noteCount`), sắp xếp và lọc như cột số (vd "= 0" là đơn chưa có ghi chú, khoảng "từ 1" là đơn đã có). Bấm ô đó thì mở trang chi tiết đơn và mở sẵn khung ghi chú.
- Hợp đồng API: `shared/src/api-contract/form-notes.ts`. Backend: bảng `FormNote` (xóa đơn thì xóa ghi chú theo), module `api/src/form-notes/`.

## Hạn xử lí đơn

Luật tính hạn: `shared/src/business-rules/forms--deadlines.ts` (hàm thuần, backend gọi). Tình trạng hạn tính ở máy chủ mỗi lần trả đơn, từ lịch sử đơn (`FormEvent`), không lưu riêng.

- **Ngày làm việc** = trọn 24 giờ của Thứ Hai đến Thứ Sáu, theo giờ Việt Nam, **trừ ngày nghỉ** do Admin nhập. Không có ngày làm bù: Thứ Bảy, Chủ nhật luôn nghỉ.
- **Hạn** = đồng hồ chạy từ đúng lúc nộp, chỉ chạy trong ngày làm việc, đủ N × 24 giờ là hết hạn (N = thời gian xử lí tối đa trong bản chụp loại đơn lúc nộp).
  Vd nộp 10:00 Thứ Sáu, hạn 3 ngày → 10:00 Thứ Tư tuần sau; nộp 15:00 Thứ Bảy → đồng hồ chạy từ 00:00 Thứ Hai.
- **Tạm dừng khi chờ bổ sung**: đồng hồ dừng từ lúc Yêu cầu bổ sung; sinh viên gửi bổ sung thì chạy tiếp phần còn lại, không tính lại từ đầu, nên hạn lùi ra.
  Đang chờ bổ sung thì chưa có hạn, chỉ ghi còn bao lâu ("Còn 3 ngày, tính tiếp khi bổ sung xong"); tình trạng xếp theo thời gian còn lại lúc dừng.
- **Tình trạng hạn** (`DEADLINE_STATES`), mỗi đơn đúng một: **Còn hạn** · **Sắp tới hạn** (còn 1 ngày làm việc trở xuống) · **Quá hạn** ·
  **Xong đúng hạn** / **Xong trễ hạn** (đã Duyệt / Từ chối, so lúc ra quyết định với hạn) · **Không có hạn** (loại đơn lúc nộp không giới hạn, hoặc đơn nộp trước khi có hạn xử lí).
- **Chỗ hiện**: khung Thông tin đơn ở chi tiết đơn (hạn, còn N ngày / trễ N ngày / tạm dừng chờ bổ sung; sinh viên và cán bộ cùng thấy) ·
  cột **Tình trạng hạn** ở Quản lí đơn và Đơn phụ trách (lọc theo tình trạng; sắp xếp gấp nhất trước: Quá hạn → Sắp tới hạn → Còn hạn → Không có hạn → Xong trễ hạn → Xong đúng hạn) ·
  khung thống kê **Theo tình trạng hạn**.
- **Ngày nghỉ** (trang `#/cau-hinh/ngay-nghi`, quyền `manageHolidays`; hợp đồng `shared/src/api-contract/holidays.ts`, bảng `Holiday`): lịch cả năm, ngày nghỉ tô xanh, Thứ Bảy, Chủ nhật tô xám.
  Bấm một ngày để thêm / sửa, nhấn giữ rồi kéo để chọn nhiều ngày. Mỗi ngày nghỉ là một ngày hoặc một khoảng (tối đa 31 ngày), có tên, không trùng nhau.
  Thêm, sửa ngày nghỉ thì hạn của mọi đơn tính lại theo lịch mới. Seed dev có sẵn ngày nghỉ 2026–2027; bản thật để trống.
- **Thư nhắc hạn** cho cán bộ: mục **Cấu hình email**.

## Loại đơn

- Mỗi **loại đơn** là một form: các **phần**, trong phần là các **câu hỏi**. Loại đơn ban đầu là 32 mẫu đơn Word của Phòng Đào tạo Đại học (`shared/src/seed/school-form-types.ts`), sửa được như mọi loại khác; seed bản thật thêm cả 32 ở dạng Nháp, chừa mã nào thì khai ở `shared/src/seed/production-form-types.ts`.
- **Mã đơn (tiền tố)**: 2–10 chữ in hoa, không trùng; khóa khi phiên bản đầu tiên được mở.
- **Phiên bản** (`shared/src/api-contract/form-types.ts`): mỗi loại đơn có nhiều phiên bản; tên, mô tả, các phần, câu hỏi thuộc từng phiên bản.
  - **Nháp**: sửa được, xóa được. Nhiều nhất một phiên bản Nháp, luôn là phiên bản mới nhất. Người nộp đơn không thấy.
  - **Đang mở**: nhận đơn; nội dung khóa cứng. Mỗi lúc chỉ một phiên bản mở; mở phiên bản khác thì phiên bản đang mở tự chuyển sang Đã đóng.
  - **Đã đóng**: không nhận đơn mới; đơn đã nộp vẫn xử lí bình thường. Phiên bản đã khóa đổi qua lại Đang mở / Đã đóng.
  - **Đưa về Nháp** (`shared/src/business-rules/form-types--revert-draft.ts`): phiên bản Đang mở hoặc Đã đóng về lại Nháp được khi là phiên bản mới nhất và **chưa có đơn nào nộp theo** (máy chủ đếm lại lúc lưu). Về Nháp thì ngừng nhận đơn, nội dung sửa lại được; mã đơn mở khóa lại nếu không còn phiên bản nào từng mở.
  - Muốn sửa nội dung đã khóa (đã có đơn nộp theo) thì tạo phiên bản mới.
  - Bảng **Quản lí loại đơn**: mỗi loại đơn một dòng theo phiên bản đang mở (tên, số phiên bản, trạng thái, lần cập nhật), không có thì theo phiên bản mới nhất; bấm dòng mở đúng phiên bản đó. Các phiên bản khác, kể cả bản Nháp mới hơn, nằm trong nút ›.
    Các biểu đồ **Theo loại đơn** (Quản lí đơn, Quản lí loại đơn, Thống kê) cũng lấy tên theo phiên bản đó (`mainVersionOf`).
- **Tạo bản sao** (menu ⋯ trên đầu trình soạn, loại đơn đã lưu): tạo loại đơn mới dựa trên khung loại đơn cũ. Mở trình soạn loại đơn mới với nội dung phiên bản đang xem (tên thêm "(bản sao)", mô tả, các phần, câu hỏi); mã đơn để trống để nhập mã mới, trạng thái Nháp; bấm Lưu mới tạo.
  Không chép mẫu xuất file, cấu hình thời gian. Đang có loại đơn mới soạn dở (chưa lưu) thì bị thay bằng bản sao, như bấm **+ Tạo loại đơn**.
- **Xóa loại đơn** (menu ⋯ của trình soạn, `canDeleteFormType`): được khi mọi đơn đã nộp theo loại đơn đều Đã duyệt / Từ chối (hoặc chưa có đơn).
  Xóa thì mất luôn mọi phiên bản, mẫu xuất file và mọi đơn của loại đó (kèm tệp). Còn đơn chưa có kết quả thì mục bị khóa, máy chủ trả 409.
  - Đổi trạng thái: mục **Chuyển sang …** trong menu ⋯ ở đầu trình soạn, rồi bấm Lưu. Thẻ Thông tin loại đơn chỉ hiện trạng thái (đủ Nháp / Đang mở / Đã đóng, tô trạng thái đang chọn), không bấm đổi được.
- **Cấu hình thời gian** (ô đồng hồ của nút menu ở góc phải dưới trình soạn, khung **Cấu hình thời gian**; hợp đồng `GET/PUT /form-types/:id/time-settings`, luật ở `shared/src/business-rules/form-types--schedule.ts`):
  thuộc **loại đơn**, áp dụng cho mọi phiên bản; sửa không tạo phiên bản mới, bấm Lưu ở hàng nút cuối như mẫu xuất file.
  - **Thời gian xử lí tối đa** (số ngày làm việc, 1–365, để trống = không giới hạn). Đơn lưu kèm bản chụp lúc nộp, nên sửa chỉ áp dụng cho đơn nộp sau đó, đơn đã nộp giữ hạn cũ (mục **Hạn xử lí đơn**). Seed dev đặt sẵn cho mọi loại đơn; bản thật để trống, Phòng tự đặt.
  - **Thời gian đóng mở**: mỗi loại đơn **một** giờ tự mở và **một** giờ tự đóng (giờ Việt Nam, tới phút), đều không bắt buộc; giờ đóng phải sau giờ mở. Hẹn đợt mới thì sửa giờ cũ; xóa trống là bỏ hẹn.
    Giờ hẹn mới hoặc vừa sửa phải sau thời điểm hiện tại; giờ giữ nguyên thì không xét.
  - **Tự mở** mở phiên bản chọn trong khung (mặc định phiên bản mới nhất, chọn được cả bản Nháp: tới giờ nội dung khóa lại như bấm Đang mở); phiên bản đang mở khác tự đóng. Bản Nháp chưa hợp lệ để mở thì không mở (ghi log).
    **Tự đóng** đóng phiên bản đang mở; đơn đã nộp vẫn xử lí bình thường.
  - Backend tự kiểm **mỗi phút** (`FormTypeScheduleService`); máy chủ tắt qua giờ hẹn thì lần kiểm đầu sau khi bật chạy bù, mở trước đóng sau.
    Chạy xong chỉ **đánh dấu đã chạy** ("✓ đã mở" / "✓ đã đóng"), giờ vẫn hiện trong khung; restart không chạy lại. Sửa sang giờ khác thì bỏ dấu, tới giờ mới lại chạy; đổi phiên bản tự mở, sửa thời gian xử lí không ảnh hưởng dấu.
    Hệ thống đổi trạng thái không ghi vào lần lưu của phiên bản (người lưu gần nhất giữ nguyên).
  - **Bấm tay** mở / đóng ở thẻ Thông tin loại đơn vẫn làm được bất cứ lúc nào, giờ hẹn giữ nguyên; tới giờ hẹn mà trạng thái đã đúng thì không đổi gì (vd đã đóng sớm thì tới giờ đóng không làm gì).
  - Mọi thời điểm trong database lưu theo giờ chuẩn UTC (phiên kết nối đặt múi giờ UTC, `api/src/common/database-adapter.ts`); API và giao diện dùng giờ Việt Nam.
- Mỗi phần có công tắc **Nội dung chính**: chỉ các phần này hiện ở xem nhanh (dòng xổ ra trong các bảng đơn).
- **Các loại câu hỏi** (`shared/src/aux-schema/form-types--question-types.ts`): trả lời ngắn, đoạn văn, số, ngày, chọn một, chọn nhiều,
  danh sách thả xuống, tải tệp (đuôi tệp, dung lượng tối đa, có thể kèm các key phải trích: mục Đoạn trích minh chứng), bảng nhiều dòng (các cột kiểu chữ / số / ngày / chọn, cột số có thể tính tổng, cột ngày xuất file dạng dd/mm/yyyy), khối thông báo.
  Câu trả lời ngắn, đoạn văn, số và cột chữ, cột số của bảng có **chữ gợi ý** (chữ mờ trong ô, vd "VD: 2026 - 2027"): ví dụ để ở đây, không để ở mô tả, nên đơn đã nộp không còn dòng ví dụ thừa.
  Mọi loại câu, trừ tải tệp và khối thông báo, bật được **Cần minh chứng**: mục Đoạn trích minh chứng.
  Câu trả lời lưu theo **id câu hỏi**; kiểm tra câu trả lời ở `shared/src/validators/forms--answers.ts`.
- **Số lượng tối đa của lựa chọn** (`shared/src/business-rules/forms--option-limits.ts`): câu chọn một, chọn nhiều, danh sách thả xuống và cột chọn của bảng
  có ô **Tối đa** cạnh từng lựa chọn (để trống = không giới hạn). Lưu theo chữ của lựa chọn, trong phiên bản loại đơn.
  - Đếm **theo phiên bản**: mỗi phiên bản đếm riêng, phiên bản mới đếm lại từ 0.
  - Đơn chiếm chỗ: mọi đơn của phiên bản đó **trừ đơn Từ chối** (Từ chối thì trả chỗ lại).
  - Câu hỏi: lá đơn chọn lựa chọn đó tính một chỗ. Cột chọn của bảng: **mỗi dòng** chọn giá trị đó tính một chỗ (người soạn tự đặt giới hạn ở cột phù hợp).
  - Cột chọn của bảng **tính số Tối đa theo tổ hợp cột**: không đánh dấu thì tổ hợp chỉ có chính cột đó; đánh dấu thì là cột đó + các cột được đánh dấu (kiểu nào cũng được),
    vd cột Lớp (A, B, C) + cột Loại (C, D, E), Lớp A tối đa 50 thì A–C, A–D, A–E mỗi cặp tối đa 50.
    Giá trị các cột kết hợp so sau khi chuẩn hóa: bỏ khoảng trắng, bỏ dấu, không phân biệt hoa thường (số giữ nguyên).
    Trang nộp đơn khóa theo dòng, cả ở cột có giới hạn lẫn cột kết hợp kiểu Chọn; cột kết hợp gõ tay (chữ, số, ngày) thì máy chủ kiểm tra khi gửi.
    Xóa một cột thì tổ hợp của các cột khác tự bỏ cột đó ra.
  - Trang nộp đơn, sửa đơn: lựa chọn đã đủ hiện mờ, ghi "(đã đủ)", không chọn được (lựa chọn chính lá đơn đang giữ thì vẫn giữ được).
    Máy chủ đếm lại khi nộp / sửa đơn, trong transaction có khóa theo phiên bản: vượt số lượng thì **409** "Câu “…”: lựa chọn “…” đã đủ số lượng tối đa…", không lưu gì; trang nộp đơn tải lại để khóa lựa chọn đó.
- Bảng học phần trong các mẫu đơn là câu hỏi bảng nhiều dòng.
- Nộp đơn: nút **+ Nộp đơn mới** luôn mở hộp chọn loại đơn (kể cả khi chỉ có một loại), liệt kê các loại đang mở.
  Loại đơn có giờ tự đóng chưa chạy thì ghi hạn nhận đơn, vd "Nhận đơn đến 17:00 05/12/2026".
  Quy trình xử lí dùng chung cho mọi loại đơn.
- **Link nộp đơn** (như link Google Form, cách làm như link mời nhóm của app Quản lý công việc): `<trang web>/#/link-nop-don/<mã ngẫu nhiên>`, quản lí ở mục **Link nộp đơn** trong menu ⋯ trên đầu trình soạn loại đơn (loại đơn đã lưu, người có quyền quản lí loại đơn).
  - Mã trong link ngẫu nhiên, không đoán được, không theo mã đơn: đổi mã đơn không ảnh hưởng link.
  - Mỗi loại đơn nhiều nhất một link. Chọn hạn **1 ngày · 7 ngày · 30 ngày · Không hết hạn** (tính từ lúc tạo) rồi bấm **Tạo link**; có link rồi thì **Tạo link mới** (link cũ thôi dùng) hoặc **Tắt link**. Tạo, tắt lưu ngay.
  - Bấm link là mở thẳng trang soạn đơn của loại đơn đó. Chưa đăng nhập thì đăng nhập; lần đầu thì bổ sung thông tin; xong quay lại đúng link.
  - Link hết hạn, bị tắt, hoặc loại đơn đã xóa thì báo "Link nộp đơn đã hết hạn hoặc bị tắt."
  - Trang soạn đơn chỉ mở được qua link này hoặc bấm **Nộp đơn mới** trong app. Link kiểu cũ `<trang web>/#/nop-don/<mã loại đơn>` (dán thẳng vào trình duyệt) thì báo "Link này không còn dùng. Hãy xin link nộp đơn mới, hoặc chọn loại đơn ở trang Thông tin cá nhân."
  - Link chỉ dẫn tới trang soạn đơn: nộp được khi loại đơn có phiên bản Đang mở; đóng phiên bản thì báo "Loại đơn này không có hoặc đã ngừng nhận đơn."

## Lưu tất cả hoặc không lưu gì

Như Quản lí công việc. Nói về **cách người dùng thao tác**: bấm nút lưu **một lần** thì mọi thứ trong form được lưu; còn đang soạn thì **chưa lưu gì cả**.

```
Form nộp đơn
  chọn tệp ở câu Tệp        tệp lên chỗ tạm ngay, chưa phải là đã lưu
  sửa tiếp câu trả lời…     vẫn chưa lưu gì
  [Nộp đơn]                 chờ 10 giây rồi mới lưu: đơn và tệp cùng một lần
  Hoàn tác                  không lưu gì; form giữ nguyên, tệp vẫn ở chỗ tạm để gửi lại
```

- Áp dụng cho mọi thứ **đi kèm một form**: tệp của đơn (nộp, sửa đơn), mẫu Word / Excel ở trình soạn loại đơn. Không được để thứ đi kèm lưu hẳn trước, rồi form chính mới lưu theo sau.
- **Không phải quy định về code**: không bắt buộc một API lưu hết tất cả. Bên trong vẫn gửi từng thứ bằng API riêng của nó (tệp lên chỗ tạm trước, từ lúc chọn; form chính sau cùng, chỉ trỏ tới mã tệp tạm), để mạng yếu thì thử lại được từng phần.
  Tệp tạm chưa gắn vào đâu thì không phải là đã lưu: người dùng bỏ tệp thì máy chủ xóa ngay; bỏ quên thì quá 10 phút không dùng tới tự xóa (mục Gửi tệp).
- **Lỗi lúc gửi** (mất mạng, máy chủ từ chối…), áp dụng **mọi form**: báo lỗi, hộp hiện lại đúng như lúc bấm lưu, đầu hộp ghi lí do (chữ đỏ), kể cả khi đã sang trang khác.
  Thứ nào đã lưu (vd tệp đã tải lên) thì bấm lưu lại không lưu lần nữa, không tạo trùng. Đóng hộp là bỏ.

## Tệp đính kèm

- Tệp lưu ở ổ đĩa máy chủ.
- Xem được tệp: người nộp đơn có tệp đó, hoặc cán bộ có quyền `viewAll`. Không có tệp hoặc không được xem đều trả 404.
- **Người nộp chỉ nộp được ảnh (JPG, PNG) và PDF**, không nộp được Word: chọn tệp Word thì báo cách lưu thành PDF. Loại đơn soạn lúc còn cho chọn Word thì Word coi như PDF (`withoutWord`, `shared/src/validators/files.ts`).
  Đơn cũ đã nộp Word: vẫn xem, tải về được, sửa đơn thì giữ lại được tệp và đoạn trích đã có; muốn trích lại thì phải tải PDF.
- Xem trước: ảnh (JPG, PNG), PDF, Word (.docx), Excel (.xlsx, hiện chữ từng sheet, tối đa 500 dòng × 40 cột); tệp khác (vd .doc, .xls cũ) thì tải về (`shared/src/validators/files.ts`).

### Gửi tệp

Một cách làm cho **mọi tệp đi kèm form**: tệp của đơn (nộp, sửa đơn), mẫu Word / Excel ở trình soạn loại đơn (`shared/src/api-contract/uploads.ts`, `web/src/features/uploads/tempUploads.ts`).

```
Chọn tệp            tải lên chỗ tạm ngay (chỗ phải trích: đo chất lượng, không đạt thì xóa, báo tải lại)
[Nộp đơn] / [Lưu]   chờ 10 giây, không gửi lại tệp
  Hoàn tác          giữ nguyên tệp tạm, đoạn trích; bấm gửi lại thì không phải tải lại
  hết 10 giây       đợi tệp tải xong, gửi nội dung kèm mã tệp tạm; máy chủ gắn tệp tạm vào đơn, không chép tệp
```

- Tải tối đa 2 tệp cùng lúc; dòng tệp ghi Đang chờ / Đang tải lên 45%. Gửi lỗi rồi gửi lại thì tệp đã tải không tải lại.
- **Người dùng bỏ tệp** thì hủy lần tải đang chạy, máy chủ xóa ngay tệp tạm: gỡ tệp (kể cả lúc đang tải, đang kiểm tra chữ), Bỏ thay đổi, rời trang sửa đơn (rời là mất phần đang sửa).
  Đang chờ 10 giây hoặc đang gửi thì chưa xóa, vì lần gửi đó còn dùng tệp.
- **Rời trang nộp đơn mới, rời trình soạn loại đơn** thì giữ tệp tạm, vì nháp còn tệp, quay lại vẫn gửi tiếp được.
- **Hạn 10 phút**: tệp tạm không ai dùng tới thì máy chủ tự xóa (kiểm mỗi phút). Tính theo giờ máy chủ, từ lần dùng gần nhất: tải lên, đo chất lượng, đọc chữ trong khung, gửi form.
  Hết hạn mà form còn mở thì lần dùng kế tiếp trình duyệt tự tải lại tệp nó đang giữ rồi làm tiếp, người dùng không phải chọn lại. Tải lại trang, đóng thẻ thì mất phần đang soạn.
- Tệp tạm chỉ người tải lên dùng được.

## Đoạn trích minh chứng

Người soạn loại đơn chọn câu nào cần minh chứng, cần trích những gì; người nộp chỉ chỗ có thông tin đó trên tệp; máy đọc đúng chỗ đó rồi so.
Mục đích: chỗ Khớp thì cán bộ không phải coi kĩ, nên **không chắc thì không báo Khớp**. Khớp chỉ nói giấy ghi giống đơn, không nói giấy là thật.

### Câu nào cần minh chứng

Mọi loại câu hỏi dùng chung một bộ tùy chọn (`EvidenceSettings`), trừ câu Tải tệp và Khối thông báo:

| Người soạn chọn | Người nộp | Máy |
|---|---|---|
| Không bật | chỉ trả lời | |
| Cần minh chứng, không key | tải tệp ngay dưới câu trả lời | không đo, không so; cán bộ tự xem tệp |
| Cần minh chứng, có key | tải tệp và trích đủ mọi key | đo chất lượng tệp, so khớp |

- **Đã bật Cần minh chứng là bắt buộc nộp**: đã trả lời mà chưa có tệp thì không gửi được đơn. Câu không bắt buộc mà để trống thì không đòi minh chứng.
- Mỗi câu có chỗ tải riêng, nhận nhiều tệp; đuôi tệp, dung lượng tối đa do người soạn đặt.
- **Một tệp dùng được ở nhiều câu** của cùng lá đơn (kể cả câu Tải tệp), tải một lần, máy chủ lưu một tệp:
  - Bấm khung chọn tệp thì hiện hộp **Chọn tệp**: ô **Tệp mới** và các tệp đã tải trong đơn này, chọn được nhiều tệp. Đơn chưa có tệp nào thì mở thẳng hộp chọn tệp của máy. Kéo thả vào khung luôn là tệp mới.
  - Tệp câu này đang dùng, sai đuôi, quá dung lượng, trùng tên với tệp đang dùng thì mờ, ghi lí do. Máy chủ cũng kiểm đuôi, dung lượng theo từng câu.
  - Lấy lại tệp không kèm đoạn trích: câu nào trích cho câu đó, trình xem chỉ hiện tệp và đoạn trích của câu đang mở.
  - Câu phải trích mà tệp chưa đo chất lượng (mới dùng ở câu không key) thì đo trước, không đạt thì không nhận; câu kia vẫn giữ tệp.
  - Gỡ tệp ở câu này thì câu khác vẫn còn. Không câu nào dùng nữa thì tệp mới bị xóa.
- Minh chứng lưu riêng theo id câu hỏi (`Form.evidence`), không nằm trong câu trả lời.

### Key

**Key** là một giá trị phải tìm thấy trên giấy (`shared/src/business-rules/forms--evidence-items.ts`). Mỗi câu một danh sách, người soạn tick key nào thì dùng key đó, cần ít nhất một key:

| Key | So với |
|---|---|
| Câu trả lời (Chọn nhiều: mỗi lựa chọn đã tick; Bảng: từng cột, mỗi dòng một lần) | câu trả lời đã nhập |
| Họ tên, MSSV | hồ sơ của đơn; đơn không có MSSV thì ra Cần xem lại |
| Key tự đặt, vd `Số quyết định` | chữ người nộp nhập lúc trích, máy điền sẵn |

- **Nhãn câu hỏi**: mỗi key một list tên có thể gặp trên giấy, vd `Điểm`, `Điểm thi`. App điền sẵn, người soạn thêm, xóa được.
- **Gợi ý nhãn** (`api/src/label-suggestions/`): con trỏ ở ô nhãn thì hiện các nhãn trong kho, mọi loại câu có key dùng chung một kho. Mỗi nhãn một ô tick, mỗi nhóm có nút **Chọn cả nhóm**, **Bỏ chọn**: tick là thêm vào key, bỏ tick là gỡ ra; app không tự thêm.
  - **Kho nhãn** (bảng `SavedKeyLabels`): lưu loại đơn (cả Nháp) thì nhãn vào kho. Xóa loại đơn, gỡ nhãn khỏi key thì nhãn vẫn được gợi ý; **30 ngày** không loại đơn nào dùng (`LABEL_KEEP_DAYS`, tính từ lúc xóa / gỡ) thì bỏ. Còn ở phiên bản mới nhất của một loại đơn nào đó thì không hết hạn.
  - **Nhãn có sẵn** (`BUILT_IN_LABELS`, `shared/src/business-rules/form-types--built-in-labels.ts`): 42 nhóm, 353 nhãn in trên bảng điểm thật của nhiều trường, gom tay theo nghĩa, không hết hạn. Điểm hệ 10, hệ 4, điểm chữ là ba nhóm riêng. Nhãn nhiều nghĩa (`Xếp loại`, `Kết quả`, `Số`…) không đưa vào. Chỉ tên cột, tên mục, không có dữ liệu sinh viên.
  - Các nhãn của một key là một nhóm cùng nghĩa; hai key chung ít nhất một nhãn (không xét hoa thường, dấu) thì gom làm một nhóm. Chỉ gần giống thì không gom. `#tiêu đề` không tính.
  - Nhóm tính lại từ kho nhãn mỗi lần tìm, không lưu riêng: nhãn nhập nhầm đã gỡ thì hết 30 ngày là nhóm tự đúng lại.
  - Đang gõ: tìm nhãn gần giống chữ đang gõ bằng `pg_trgm`, sai chính tả nhẹ vẫn ra. Chưa gõ: tìm theo các nhãn key đang có. Trúng một nhãn thì đưa ra cả nhóm của nó, nhóm giống nhất trước; đủ 100 nhãn (`LABEL_SUGGESTIONS_MAX`) thì không lấy thêm nhóm. Nhóm key đã có đủ nhãn thì không hiện.
- **Nhãn có sẵn `#tiêu đề`**: chọn khi cần so chính tiêu đề của giấy (vd `Bảng điểm`), vì tiêu đề không có nhãn nào đứng cạnh. Máy tự nhận ô nào là tiêu đề (mục Nhãn minh chứng). Các loại ô khác không cho chọn: tên cột, nhãn thì người soạn gõ thẳng chữ của nó.
- **Gom key**: các key gom chung là một mục trích, một khung phải chứa đủ, vd `Môn học + Điểm`, để không trích tên môn này với điểm môn khác. Key không gom thì mỗi key một mục.
- **Key chính**: khung gom từ hai cột của bảng trở lên thì một cột là key chính, người soạn chọn ngay trong khung (`isMain`, `mainKeyOf`); chưa chọn thì là cột đầu tiên. Loại đơn lưu từ trước cũng theo cột đầu tiên.
- **Số lần trích**: mục có key của câu trả lời thì trích ở mỗi dòng của bảng, mỗi lựa chọn đã tick; mục chỉ có key thêm (Họ tên, MSSV, key tự đặt) thì trích một lần cho cả câu. Mục trích của bảng gọi theo **tên dòng** người soạn đặt, vd "Học phần 1", "Chứng chỉ 2".
- **Câu Tải tệp** dùng chung danh sách key, cách gom, cách so; khác ở chỗ không có key sẵn, chỉ có key tự đặt. Không có key nào thì tải tệp tự do: không đo, không trích.
- **Xóa dòng, bỏ tick lựa chọn** thì mất đoạn trích của nó, các dòng khác giữ nguyên. **Sửa câu trả lời** thì đoạn trích giữ nguyên, chỉ so lại.

### Trích

- **Mỗi mục đúng một đoạn trích**, ở tệp nào của câu đó cũng được. Thiếu đoạn trích, hoặc key tự đặt chưa ghi chữ, thì không gửi được đơn.
- **Cách trích**:

  | Chỗ trích | Cách trích | Chữ máy đọc |
  |---|---|---|
  | PDF, trang chữ | kéo khung | chữ của các ô nằm trong khung, lấy từ chữ có sẵn trong PDF |
  | Ảnh JPG, PNG, PDF trang scan | kéo khung (xoay ảnh cho dễ nhìn nếu chữ nằm ngang, ngược; máy tự nhận chiều) | chữ của các ô nằm trong khung, VietOCR đã đọc sẵn lúc tải lên |

  VietOCR (dịch vụ `ai-vietocr` của ai-service, biến `VIETOCR_URL`) chỉ đọc được từng ô một dòng, nên lúc tải lên máy chủ tách cả trang thành ô chữ (trang chụp dọc, chụp ngược đầu thì tự xoay) rồi đọc hết một lượt, lưu kết quả theo tệp; đọc xong mới trích được. Chưa bật VietOCR hoặc dịch vụ lỗi thì không nhận tệp. Lúc kéo khung chỉ tra kết quả đã lưu: khung phủ hơn nửa ô thì lấy trọn chữ của ô, không thì bỏ. Ô dài hơn khung thì bề ngang tính theo khung: khoanh riêng tên trong `Họ tên: Nguyễn Văn A`, hơn nửa khung nằm trên ô là lấy cả ô. Bề cao luôn tính theo ô. Chữ ghép theo hàng (mỗi hàng một dòng), trái sang phải, các ô trong hàng cách nhau bằng ` ___ ` (vd `Phương pháp nghiên cứu khoa học ___ 2 ___ 8.3 ___ B ___ 3.0`). Dấu này chỉ để nhìn, so khớp xét từng ô.

  Người nộp không cần biết trang PDF là trang chữ hay trang scan, trang nào cũng kéo khung. Máy chủ tự phân loại từng trang (`api/src/ocr/pdf/page-kind.ts`); dính một mục dưới đây là **trang scan**, đổi thành ảnh rồi đọc, đo như ảnh; còn lại là **trang chữ**:
  - ảnh phủ từ 60% trang, dù có lớp chữ (máy scan hay giấu sẵn chữ tự đọc dưới hình);
  - lớp chữ có ít hơn 10 chữ cái, chữ số;
  - lớp chữ lỗi: dưới 65% số từ đúng cấu tạo (font cũ TCVN3, VNI).

  Trang chữ không qua VietOCR: máy ghép các từ có sẵn thành ô, tìm đường kẻ trên hình của trang, rồi gắn nhãn như trang scan. Đơn cũ đã trích PDF, Word bằng cách bôi đen chữ thì đoạn trích đó vẫn xem, gửi lại được (máy chủ kiểm đoạn bôi đen có thật trong tệp).
- **Ô Nhập tay** trong trình xem: key của câu trả lời thì là ô cùng loại với câu đó (ô ngày, ô chọn…), Lưu thì câu trả lời bên ngoài đổi theo; key tự đặt là ô chữ, máy điền sẵn, sửa được; Họ tên, MSSV lấy từ hồ sơ, không sửa. Đã trích rồi thì sửa chữ và Lưu được luôn, không phải trích lại.
- **Nút Sửa** ở danh sách: vẽ lại đoạn trích.
- **Lúc gửi, sửa đơn, máy chủ tự lấy lại chữ máy đọc** từ tệp thật, không tin chữ trình duyệt gửi lên. Sửa đơn mà đoạn trích trên tệp đã lưu không đổi chỗ thì giữ chữ máy cũ. Máy đọc lỗi thì để trống, không chặn gửi đơn.
- **Nút Đoạn trích** ở thanh trên của trình xem ẩn / hiện cả bảng lẫn khung tô trên tệp; đang ẩn thì không trích được, phần đang trích dở vẫn còn khi hiện lại (đóng trình xem thì mất).
  - Đang trích (nộp, sửa đơn): mở tệp là luôn hiện, số trên nút là đã trích / tổng (vd `0/3`).
  - Chỉ xem đơn: theo lựa chọn lần trước trên máy đó (lần đầu: hiện); bấm Xem ở một mục thì luôn hiện. Số trên nút là tổng số mục.

### So khớp

Một luật cho mọi key, mọi loại câu (`shared/src/business-rules/forms--evidence-match.ts`):

| Trong khung | Kết quả |
|---|---|
| Không đọc ra chữ nào | Không đọc được |
| Không thấy nhãn của key, giá trị có ở đâu đó trong khung | Cần xem lại |
| Không thấy cả nhãn lẫn giá trị (khoanh thiếu) | Chưa thấy trong khung |
| Thấy nhãn, giá trị giống | Khớp |
| Thấy nhãn, giá trị khác | Lệch |
| Nhãn chỉ trúng một phần (thừa mảnh), giá trị khác | Cần xem lại |
| Key có nhãn `#tiêu đề`: tiêu đề khác nhưng giá trị có trong khung (`BẢNG ĐIỂM HỌC TẬP` với `Bảng điểm`, hoặc máy không biết đó là tiêu đề) | Cần xem lại |
| Cột gom chung, key chính chưa Khớp | các cột khác của dòng đều Cần xem lại |
| Cột gom chung, key chính Khớp, cột khác giống giá trị ở dòng khác | cột đó Cần xem lại, key chính vẫn Khớp |
| Chưa nộp tệp, chưa trích | Không có minh chứng |

1. **Ghép nhãn**: nhãn trên giấy (mục Nhãn minh chứng) trùng một nhãn trong list của key. Trùng là giống cả nhãn, không xét hoa thường, dấu tiếng Việt, dấu câu, khoảng trắng thừa; không tính chứa một phần (`Điểm rèn luyện` không trùng `Điểm`).
   - Ngoài bảng: so từng nhãn, trùng một nhãn là đủ.
   - Trong bảng: tên cột hay bị cắt thành nhiều mảnh nên thử từng mảnh và mọi cách ghép theo thứ tự đọc. Mảnh không nằm trong cách ghép nào trùng là **mảnh thừa**; nhiều ô cùng trùng thì lấy ô thừa ít nhất, bằng nhau thì lấy hết. Vd list có `Điểm`, `Đ.10`: cột `Điểm` + `Đ.10` thừa 0, cột `Điểm` + `Đ.4` thừa 1, nên lấy cột trước. Tên cột trên 10 mảnh thì chỉ thử từng mảnh.
2. **So giá trị**: giống nguyên cả ô, chuẩn hóa như nhãn, không tính chứa một phần. Cả hai bên đều là một con số thì so theo số (dấu phẩy như dấu chấm, bỏ số 0 thừa cuối phần thập phân, giữ số 0 ở đầu); đều là một ngày thì so theo ngày.

   | Giấy | So với | Kết quả |
   |---|---|---|
   | `TRIẾT HỌC` | Triết học | Khớp |
   | `Triết học Mác` | Triết học | Lệch |
   | `7.0` | 7 | Khớp |
   | `8,40` | 8.4 | Khớp |
   | `6/5/1993` | 06/05/1993 | Khớp |
   | `84` | 8.4 | Lệch |
   | `3.2/4` | 3.2 | Lệch |
   | `079` | 79 | Lệch |

   **Chữ xuống dòng**: một ô trên giấy xuống dòng thì máy đọc thành nhiều box. Không box nào đủ giá trị thì ghép các box liền nhau (tối đa 6) rồi so lại. Chỉ ghép khi: cùng bảng, cùng tên cột, nằm kề nhau, không có đường kẻ ở giữa, và ghép lại ra **đúng nguyên** giá trị cần so. Số, ngày thì không ghép.

3. **Key chính của dòng**: chỉ xét các cột của bảng gom chung một mục. Key chính (người soạn chọn, vd tên môn) cho biết dòng nào trên giấy: chưa Khớp thì cả dòng Cần xem lại; Khớp thì từng cột khác xét riêng, giá trị phải nằm cùng hàng với key chính mới Khớp. Giá trị ghép từ nhiều box thì tính mọi hàng nó trải qua.

Đoạn bôi đen của đơn cũ (Word, PDF) không có nhãn: giá trị có trong đoạn thì Cần xem lại, không có thì Chưa thấy trong khung.

### Kết quả

- **Còn chỗ Lệch, Chưa thấy trong khung hoặc Không đọc được thì không gửi được đơn** (`REDO_MATCHES`), cả nộp mới lẫn sửa đơn, tính cả câu Tải tệp có key. Không có ngoại lệ: dịch vụ đọc chữ lỗi cũng không gửi được.
  Dưới câu đó báo rõ chỗ nào, kết quả gì; người nộp sửa chữ nếu nhập sai, trích lại, hoặc tải tệp rõ hơn rồi trích lại. Máy chủ kiểm lại bằng chữ tự đọc từ tệp (`validateAnswers`).
- **Cần xem lại thì vẫn gửi được**, để cán bộ xem: trong khung có giá trị đúng mà máy không tìm được nhãn (giấy không in tên cột, hoặc ghi tên khác), bắt trích lại cũng vẫn vậy.
- Người nộp thấy y như cán bộ, ở mọi lúc: nộp, sửa đơn, đơn đã khóa. Chỉ hiện tên kết quả, không kèm giải thích.
- **Màu**: Khớp xanh lá · Lệch, Chưa thấy trong khung đỏ · Cần xem lại vàng · Không đọc được tím · Không có minh chứng xám, chỉ có viền.
- **Từng mục** hiện các dòng Nhập tay (hoặc Hồ sơ), Máy đọc kèm kết quả. **Chưa xác định**: chỉ hiện khi còn key máy chưa tìm ra giá trị, gồm các chữ còn lại trong khung. Chữ hiện đủ cả ô như trên giấy (vd `Họ tên: Nguyễn Văn A`), lúc so chỉ xét giá trị.
- **Lúc xem đơn**: bấm Xem thì trình xem mở đúng tệp, cuộn tới chỗ đã trích và tô đậm; chọn mục khác ở bảng trong trình xem thì nhảy sang chỗ đó, kể cả ở tệp khác.
- **Kết quả cả đơn**: lấy chỗ xấu nhất, tính cả câu Tải tệp có key. Hiện ở cột **Kết quả khớp** của các bảng đơn (lọc, sắp xếp được) và khung Thông tin đơn. Máy chủ tính lúc trả đơn (`formMatchOf`), không lưu; để biết nên xem đơn nào trước, không dùng để tự duyệt.

  | Trong đơn có | Kết quả cả đơn |
  |---|---|
  | Ít nhất một chỗ Lệch | Lệch |
  | Không Lệch, có chỗ Cần xem lại, Chưa thấy trong khung, Không đọc được hoặc Không có minh chứng | Cần xem lại |
  | Tất cả đều Khớp | Khớp |
  | Không chỗ nào cần so | không hiện |

- **Đo thử trên 30 bảng điểm lạ** (`experiments/evidence-labels/README.md`, Kết quả 8): gõ sai 410 lần thì 3 lần Khớp nhầm, đều là gõ điểm hệ 4 vào điểm hệ 10; gõ đúng 226 lần thì 54% Khớp, 7,5% Lệch oan, còn lại phải coi.

### Đo chất lượng tệp

Lúc vừa chọn ảnh, PDF ở chỗ phải trích (câu Tải tệp có key, minh chứng có key; `shared/src/api-contract/ocr.ts`), đo từ chính chữ VietOCR vừa đọc cả trang. Word có sẵn chữ nên không đo.

- Ảnh đo một trang. PDF xét từng trang: trang chữ đạt sẵn, trang scan đổi thành ảnh (300 DPI) rồi đo như ảnh; gặp trang không đạt đầu tiên thì dừng, báo số trang và lỗi của trang đó.
- **Cách chụp**, đo trước khi đọc chữ. Dính một mục là không nhận, khỏi đọc:
  - **nghiêng** quá 4° so với ngang / dọc (chụp xoay hẳn 90° không tính);
  - **chữ nhỏ** hơn 12 px;
  - **dính dòng**: quá 60% số chữ nằm trong các ô cao hơn 4 lần cỡ chữ. Máy chỉ đọc được mỗi ô một dòng; đoạn văn dài nghiêng chừng 1,5° đã dính, bảng điểm thì ít bị vì ô ngắn (`api/src/ocr/split/`).
- **Chữ đọc được**, phải đạt cả ba:
  - **độ tự tin** của VietOCR từ 60%;
  - **từ đúng cấu tạo** (phần từ là âm tiết tiếng Việt hoặc trông như từ tiếng Anh; không xét nghĩa) từ 65%;
  - **độ phủ chữ** (phần nét chữ trên ảnh đã đọc ra) từ 65%.
- Không nhận thì xóa tệp tạm, báo đỏ lí do kèm nút **Chụp lại** (PDF: **Tải tệp khác**).
- **Cảnh báo**, vẫn nhận tệp: từ 15% số chữ bị **mờ**, hoặc nền giấy **tối** (độ sáng dưới 155 / 255). Báo vàng kèm hai nút **Vẫn dùng ảnh này** và **Chụp lại**
  (PDF: **Vẫn dùng tệp này** và **Tải tệp khác**); PDF liệt kê đủ các trang mờ, tối.
- Không số đo nào biết được chữ số đọc sai (ngày, điểm, MSSV). Máy hay sót dấu chấm của điểm (`8.4` → `84`).
- Ngưỡng nằm ở `api/src/ocr/quality/page-verdict.ts`, chọn bằng cách đo 177 ảnh thật có nhãn; riêng dính dòng đo trên 546 ảnh thật và 36 ảnh văn bản nghiêng (`experiments/photo-quality/README.md`).

### Nhãn minh chứng

Đọc xong cả trang, mỗi ô chữ được gắn nhãn lấy từ chính tờ giấy (`api/src/ocr/labels/`), để biết giá trị đó là gì:

- **Trong bảng**: nhãn là tên cột ở header, mỗi mảnh chữ trên cột là một nhãn, xếp theo thứ tự đọc, không nối sẵn. Có hai loại bảng:
  - bảng có kẻ: cụm đường kẻ chạm nhau, từ 2 hàng × 2 cột;
  - bảng không kẻ dọc: dựng cột từ các dòng chữ thẳng hàng nhau; bảng bắt đầu từ dòng đầu tiên cùng bố cục với dữ liệu (cột số thì cũng là số), ngay trên đó là tên cột; dòng có số mà khác bố cục ở phía trên (`Ngành … 2003 2006`) là thông tin chung của tờ giấy.
- **Header** là phần nằm trên nhóm hàng dữ liệu (các hàng chia cột giống nhau). Hàng đầu đã là dữ liệu thì bảng không có header, không lấy dữ liệu làm tên cột. Ô là dữ liệu khi trông như số, mã, điểm chữ, hoặc (chỉ bảng có kẻ) chữ của nó lặp lại ở hàng khác trong cùng cột (`Miễn`, `Đạt`), vì tên cột chỉ in một lần; hàng không có số nào, hoặc hai hàng giống nhau gần hết, là tên cột in lại giữa bảng. Không dùng danh sách từ nào.
- **Bảng bị cắt** (sang trang, sang ảnh khác, nửa phải cùng ảnh) không in lại header thì mượn tên cột của phần có header: cùng số cột, bề ngang các cột gần bằng nhau, chữ từng cột cùng kiểu. Chỉ tìm trong các trang và các tệp nộp cùng câu hỏi, đã đọc. Hai chỗ giống như nhau mà tên cột khác nhau thì để trống.
- **Ngoài bảng**: ô có `:` và chữ hai bên thì trước là nhãn, sau là giá trị; còn lại nhãn là ô gần nhất bên trái và ô gần nhất bên trên.
- **Ô không phải giá trị** thì không mang nhãn nào, nên không được chọn để so (`cell-kinds.ts`):
  - header của bảng;
  - tiêu đề: chữ ở giữa hoặc IN HOA, không nằm ở 30% cuối trang; trong bảng là ô một mình một hàng, không có tên cột;
  - nhãn: kết thúc bằng `:`, hoặc được ô bên phải lấy làm nhãn;
  - chữ khác: chữ ngoài bảng còn lại.
- **Không chắc thì để trống**: không rõ cột, ô nằm dưới nhiều cột, header không có chữ.

Kéo khung thì máy chủ trả chữ kèm giá trị, nhãn của từng ô, ô nằm trong hay ngoài bảng. Nhãn dùng để so khớp, chạy ngầm: người nộp chỉ thấy chữ.

### Ảnh sạch, kết quả đọc

- **Ảnh sạch** là ảnh cả trang đã qua bộ xử lí ảnh, chỉ để máy đọc; tệp gửi kèm đơn, ảnh người dùng thấy vẫn là ảnh gốc.
  Mỗi trang làm một lần lúc tải lên, đo chất lượng và đọc chữ cùng dùng; chỉ nằm trong bộ nhớ, chạy xong là bỏ, không ghi ra ổ đĩa.
- **Kết quả đọc** (vị trí ô, chữ, độ tự tin, nhãn minh chứng) lưu theo tệp gốc ở `UPLOAD_DIR/page-reads`: gửi đơn thì giữ cùng tệp của đơn, tệp gốc bị xóa (gỡ tệp, tệp tạm quá 10 phút không dùng tới, xóa đơn) thì mất theo. Tệp chưa có kết quả (nộp từ trước khi có bước này) hoặc kết quả kiểu cũ (chưa lưu các bảng của trang) thì lần kéo khung đầu tiên đọc cả trang từ tệp gốc rồi lưu.
- **Kí tự rác** do nét kẻ, vết bẩn (`|`, `~`, `—`, phụ âm thường đứng lẻ) không lọc: chữ VietOCR đọc sao giữ vậy.

**Bộ xử lí ảnh** (`api/src/ocr/clean/clean-page.ts`), 7 bước:

1. Xoay theo hướng chụp.
2. Đổi sang xám.
3. Đo cỡ chữ (các vết mực cỡ chữ cái, lấy vết ở giữa).
4. Phóng to / thu nhỏ cả ảnh cho chữ về cỡ chuẩn (vết chữ cái cao 32 px, cạnh dài ảnh tối đa 4000 px).
5. Làm sáng đều nền (ảnh tối, bóng đổ); viền trơn một màu quanh tờ giấy được đo trước, không tính là giấy.
6. Xóa đường kẻ bảng (`api/src/ocr/clean/erase-table-lines/`): nền chấm li ti thì làm mịn trước (trên bản sao chỉ để tìm kẻ), lọc cạnh để tìm vệt thẳng dài, ghép thành thanh kẻ, chỉ xóa đoạn là cạnh của một ô bảng. Nét chữ thẳng, gạch chân không nằm giữa hai đường kẻ vuông góc nên còn nguyên. Chạy ở luồng riêng để không làm đứng máy chủ.
7. Khử nhiễu (median 3×3 khử muối tiêu, rồi Gaussian nhẹ).

**Trang ngược đầu**: tách ô xong, máy đọc thử 8 ô dài ở cả hai chiều. Chiều ngược tự tin hơn trung bình từ 15 điểm thì xoay cả trang 180°, tách lại rồi mới đọc hết (`api/src/ocr/frame/upside-down.ts`). Khung người nộp kéo trên ảnh gốc được xoay theo. Trên 546 ảnh: 12 trang ngược, nhận đúng cả 12, mỗi ảnh thêm khoảng 1,4 giây.

Vì sao thứ tự như vậy:
- Đổi cỡ (4) đưa chữ về một cỡ, nên độ nhòe nền, độ dài đường kẻ luôn đúng tỉ lệ với chữ, chữ li ti được phóng to.
- Làm sáng nền (5) sau đổi cỡ (4): làm sáng nền là làm nhòe ảnh (40 px) cho chữ tan hết, còn lại độ sáng nền, rồi chia ảnh cho nền. Chữ đã về 32 px thì nhòe 40 px luôn làm chữ tan; chữ to chưa đổi cỡ (vd 150 px) không tan, bị tính vào nền, chia xong nét chữ nhạt đi.
- Đo cỡ chữ (3) vẫn làm sáng nền trước, nhưng trên bản nháp thu nhỏ (≤ 2000 px), chỉ để thấy vết chữ trên ảnh tối; đo xong bỏ bản nháp.
- Xóa đường kẻ (6) sau làm sáng nền (5): nền sáng đều thì mới tách được mực với giấy ở cả chỗ sáng lẫn chỗ tối.

## Xuất file theo mẫu

Mỗi loại đơn có hai nhóm mẫu, lưu ở máy chủ theo loại đơn, dùng chung mọi phiên bản, cùng một bộ mã trường:
- **Mẫu xuất đơn** (Word `.docx`): điền dữ liệu của một lá đơn, xuất ra PDF.
- **Mẫu xuất danh sách đơn** (Excel `.xlsx`): điền các lá đơn của loại đơn theo phiên bản và ngày nộp, mỗi đơn một hàng.

Thêm, đổi tên, xóa mẫu ở trình soạn loại đơn chỉ là thay đổi chưa lưu. Chọn file mẫu thì file tải lên chỗ tạm ngay như tệp của đơn (mục Gửi tệp). Bấm Lưu, hết 10 giây Hoàn tác thì gửi mọi thay đổi kèm mã tệp tạm trong một lần, máy chủ chép nội dung file vào mẫu rồi xóa tệp tạm. File mẫu tối đa 20 MB.
Hoàn tác thì giữ file; gỡ mẫu mới hoặc Bỏ thay đổi thì máy chủ xóa ngay tệp tạm. Rời trình soạn thì giữ, vì thay đổi chưa lưu còn giữ file.

### Mẫu xuất đơn (soạn bằng Word, xuất ra PDF)

- Cán bộ soạn mẫu bằng Word, gõ **mã trường** trong ngoặc nhọn vào chỗ cần điền (vd `{ho_ten}`, `{mssv}`), rồi tải file `.docx` lên ở khung "Mẫu xuất đơn" của trình soạn loại đơn.
- Ở trang chi tiết đơn, **Xuất đơn** mở hộp "Chọn mẫu xuất đơn": mỗi mẫu một dòng, hệ thống tự **đối chiếu mã trong mẫu với các câu hỏi của lá đơn này** (bản chụp lúc nộp). Mã nào đơn không có thì báo đỏ như khi kiểm tra ở trình soạn ("sẽ để trống khi xuất file"); khớp hết thì báo xanh. Người xem đơn bấm **Xuất** ở mẫu muốn dùng, kể cả khi mẫu còn mã không khớp.
- Xuất đơn điền dữ liệu đơn vào mẫu (máy chủ dùng docxtemplater) rồi đổi sang PDF bằng LibreOffice (`api/src/exports/docx-to-pdf.ts`), xem trước rồi tải file PDF. Khoảng 1 giây một lá, tối đa hai lá đổi cùng lúc.
  **Tệp đã nộp** (câu Tải tệp và minh chứng kèm câu trả lời) tự nối sau tờ đơn, theo thứ tự câu hỏi, mỗi tệp bắt đầu ở trang riêng: ảnh mỗi ảnh một trang A4 (ảnh ngang thì trang ngang), PDF giữ nguyên các trang (`api/src/exports/attach-files.ts`). Người soạn không phải đặt mã. Tệp không mở được thì chỗ đó là một trang báo.
  Chỉ ra file PDF, không sửa tay được: cần sửa chữ thì sửa mẫu rồi xuất lại. Máy chủ không có Times New Roman nên dùng Liberation Serif, cùng độ rộng chữ; mẫu dùng font khác thì dàn trang có thể lệch.
- Các loại mã (`shared/src/business-rules/exports--tags.ts`):
  - **Mã chung**: thông tin người nộp đơn và thông tin đơn; ngày nộp tách thêm `{ngay}` `{thang}` `{nam}`.
    MSSV, lớp, khóa, hình thức lấy theo MSSV ghi trong lá đơn; đơn không kèm MSSV thì để trống.
  - **Mã câu hỏi**: ô "Mã dùng trong file Word" của câu hỏi; bỏ trống thì lấy theo nội dung câu hỏi bỏ dấu (`Tệp bảng điểm` → `tep_bang_diem`).
    Mã sai dạng, trùng nhau hoặc trùng mã chung thì không lưu được loại đơn. Đổi tên câu hỏi khi chưa đặt mã riêng thì mã đổi theo.
  - **Mã của tệp**: mã câu Tải tệp; câu có bật minh chứng thì có thêm `{<mã câu hỏi>_minh_chung}` (vd `{ngay_dong_hoc_phi_minh_chung}`). Xuất đơn ra PDF thì ghi **"Xem trang sau"**, mẫu danh sách đơn (Excel) thì ghi tên tệp; không có tệp thì để trống.
  - **Câu hỏi dạng bảng**: mã từng cột là mã bảng + tên cột, số thứ tự dòng là `{<mã bảng>_stt}` (vd bảng `ielts` có `{ielts_stt}`, `{ielts_so_hieu}`),
    nên hai bảng có cột cùng tên không trùng mã. Cột tên "STT" trùng `{<mã bảng>_stt}` nên báo trùng mã.
    **Không cần vòng lặp** `{#…}` `{/…}`: hàng bảng Word hay đoạn văn nào có mã cột thì khi xuất tự nhân lên, mỗi dòng của bảng một hàng / một đoạn
    (bảng không có dòng nào thì hàng / đoạn đó biến mất). Một hàng có mã cột của hai bảng thì số hàng theo bảng dài hơn, bảng ngắn để trống phần còn lại, giống mẫu Excel.
    Thêm `{so_<mã bảng>}` (số dòng) và `{tong_<mã cột>}` (tổng cột), đặt ở đâu cũng được. Mẫu còn `{#…}` `{/…}` thì Kiểm tra mẫu báo lỗi, bảo xóa đi.
- **Kiểm tra** mẫu báo mã không có trong loại đơn và lỗi ngoặc. **Xuất thử** điền bằng một đơn của loại đơn, chưa có đơn thì bằng dữ liệu giả.

### Mẫu xuất danh sách đơn (Excel)

- Cán bộ soạn mẫu bằng Excel, dùng cùng các mã như mẫu Word, rồi tải file `.xlsx` lên ở khung "Mẫu xuất danh sách đơn" của trình soạn loại đơn.
  Mục **Xuất danh sách đơn** trong menu ⋯ ở đầu trình soạn mở hộp "Xuất danh sách đơn" (máy chủ dùng ExcelJS, `shared/src/business-rules/exports--xlsx.ts`). Cần quyền `manageFormTypes`.
- Hộp có hai điều kiện, rồi hai cách xuất: **Bảng để lọc** (mục dưới) và **Theo mẫu** (các mẫu danh sách đơn đã lưu):
  - **Phiên bản**: một phiên bản (mặc định là phiên bản đang xem ở trình soạn) hoặc **Tất cả**. Bản nháp chưa có đơn nên không có trong danh sách.
  - **Ngày nộp**: từ ngày nào đến ngày nào, tính cả hai đầu, theo giờ Việt Nam; bỏ trống = không giới hạn.
  Mỗi mẫu tự **đối chiếu mã với câu hỏi của phiên bản được chọn** (chọn Tất cả thì báo theo từng phiên bản): mã nào phiên bản đó không có thì báo đỏ "sẽ để trống", khớp hết thì báo xanh. Bấm **Xuất** ở mẫu muốn dùng để mở trình xem file Excel đã điền, rồi **Tải file Excel**.
- **Mỗi phiên bản một sheet**: chọn một phiên bản thì file có một sheet; chọn Tất cả thì mỗi phiên bản (đã từng mở) một sheet tên "Phiên bản N", kể cả phiên bản không có đơn nào.
  Các sheet đều là **bản sao cấu trúc của mẫu** (mẫu nhiều sheet thì mỗi sheet được sao cho từng phiên bản), mỗi sheet chỉ chứa đơn của phiên bản đó, theo thứ tự nộp, mọi trạng thái.
  Mã nào phiên bản đó không có câu hỏi thì ô để trống, cột vẫn còn. `{loai_don}` là tên của phiên bản trong sheet đó, `{so_don}` là số đơn của sheet đó.
- **Hàng có mã của đơn** (vd `{ma_don}`, `{ho_ten}`) là hàng mẫu: hàng đó nhân lên, mỗi đơn một hàng, giữ định dạng của hàng mẫu.
  `{stt}` là số thứ tự của đơn trong file. Không có đơn nào thì bỏ hàng mẫu.
- **Hàng chỉ có mã của cả file** (`{so_don}` số đơn, `{loai_don}`, `{ngay_xuat}`) điền một lần, vd tiêu đề, dòng tổng.
  `so_don` cũng là mã dành riêng, không đặt làm mã câu hỏi được.
- Câu hỏi dạng bảng có hai cách đặt trong mẫu:
  - **Mỗi cột một ô** (file mẫu dựng sẵn làm vậy): đặt `{<mã cột>}` ở hàng mẫu. Đơn có bảng n dòng thì **chiếm n hàng**: mỗi hàng điền một dòng của bảng,
    các ô còn lại của đơn (mã đơn, họ tên, tổng…) **gộp dọc** n hàng. Đơn không có dòng nào thì chiếm một hàng, ô của bảng để trống.
    Đơn có nhiều bảng thì số hàng theo bảng dài nhất; bảng ngắn hơn để trống phần còn lại. `{<mã bảng>_stt}` là số thứ tự dòng của bảng (đánh lại từ 1 ở mỗi đơn), như mẫu Word.
  - **Cả bảng một ô**: đặt `{<mã bảng>}`, mỗi dòng của bảng một dòng trong ô, vd "1. Triết học · 3".
  - Cả hai cách đều có `{so_<mã bảng>}`, `{tong_<mã cột>}` như mẫu Word.
- **File mẫu dựng sẵn** có đầu cột hai tầng: cột thường gộp dọc hai hàng; câu hỏi dạng bảng là ô gộp ngang trên các cột của nó, STT của bảng và tên từng cột nằm ở tầng dưới.
  Cột tổng (`{tong_<mã cột>}`) đứng sau bảng, thuộc cả đơn nên cũng gộp dọc.
- Ô chỉ có một mã mà giá trị là số (vd `{stt}`, `{tong_cac_mon_xin_mien_so_tin_chi}`) được điền thành số, để Excel tính toán được.
- Công thức trong mẫu không tự giãn theo số hàng chèn thêm; nên đặt dòng tổng bằng mã `{so_don}` hoặc tự viết công thức sau khi xuất.

### Bảng để lọc (Excel, không cần mẫu)

Để cán bộ lọc trong Excel chỗ nào phải xem lại; cột do máy chủ dựng, giống file mẫu danh sách đơn dựng sẵn, chỉ thêm tầng so khớp (`shared/src/business-rules/exports--filter-table.ts`). Cùng điều kiện phiên bản, ngày nộp, cùng quyền với xuất theo mẫu; mỗi phiên bản một sheet.

```
tầng 1 │        │        │                      Các môn xin miễn
tầng 2 │        │        │ Môn học                         │ Điểm
tầng 3 │ Mã đơn │ Họ tên │ Nhập tay  │ Máy đọc   │ Kết quả │ Nhập tay │ Máy đọc │ Kết quả
       │ …00001 │ An     │ Triết học │ Triết học │ Khớp    │ 8.4      │ 8.4     │ Khớp
       │ …00001 │ An     │ Tin học   │ Tin học   │ Khớp    │ 7        │ 7.5     │ Cần xem lại
```

- Đầu cột ba tầng: tên bảng (câu hỏi) → chỗ phải so → tên cột; nút lọc ở tầng dưới cùng. Tên cột của cùng một bảng đứng thẳng một hàng; cột không so gộp dọc xuống tầng dưới cùng. Loại đơn không có chỗ phải so thì chỉ còn hai tầng như xuất theo mẫu. Chỗ phải so với minh chứng (câu trả lời, cột của bảng, Họ tên, MSSV, key tự đặt, key của câu Tải tệp) có 3 cột **Nhập tay** (Họ tên, MSSV lấy từ hệ thống nên ghi **Hồ sơ**), **Máy đọc**, **Kết quả**; chỗ không so chỉ có 1 cột. Kết quả là nhãn người nộp, cán bộ thấy ở đơn.
- **Câu dạng bảng**: mỗi dòng của bảng một hàng, thông tin đơn và câu khác **lặp lại** ở mọi hàng, không gộp ô. Đơn có nhiều bảng thì các bảng đặt cạnh nhau, bảng ngắn để trống phần thiếu; bảng trống thì đơn vẫn có một hàng. Vì vậy số hàng không phải số đơn.
- Câu Chọn nhiều: các lựa chọn chung một ô, Kết quả lấy chỗ xấu nhất. Câu để trống thì không có kết quả.
- Máy chưa biết chữ nào trong khung là của chỗ phải so thì ô Máy đọc ghi **Chưa xác định:** kèm các chữ còn lại trong khung, như ở trình xem. Ô trống là chưa trích, hoặc không đọc được.
- Số, ngày điền thành số, ngày để lọc theo khoảng. Không có CCCD trong các cột chung.

## Thống kê ở trang Quản lí đơn

- Theo trạng thái (số đơn và % của từng trạng thái) và theo loại đơn (vành khuyên: 5 loại nhiều đơn nhất mỗi loại một màu, còn lại gộp "Khác" màu xám, bấm để xem; lát từ 10% ghi phần trăm trên hình, số đơn và phần trăm đủ ở chú thích). Máy chủ đếm.
- Theo tình trạng hạn: thanh ngang (mỗi tình trạng một hàng: tên, thanh dài theo phần trăm, số đơn, phần trăm), dưới khung Theo trạng thái, đủ 6 tình trạng (kể cả chưa có đơn), màu như nhãn ở bảng; bấm một hàng để lọc bảng.
- Đếm trên **tất cả** đơn, không đổi theo ô tìm kiếm / bộ lọc. Bấm một mục để lọc bảng theo mục đó; bấm lại để bỏ lọc.

## Thống kê câu trả lời của loại đơn

Thẻ **Thống kê** ở trình soạn loại đơn (cạnh Soạn, Xem trước; chỉ loại đơn đã lưu), kiểu Google Form. Cần quyền `manageFormTypes`.
API `GET /form-types/:formTypeId/stats`; máy chủ đếm và chia nhóm bằng `computeFormTypeAnswerStats` (`shared/src/business-rules/form-types--answer-stats.ts`).

- **Điều kiện** chỉ quyết định đơn nào được đếm: phiên bản (Tất cả hoặc một phiên bản đã phát hành), khoảng ngày nộp (tính cả hai đầu), trạng thái (bấm nhiều nút được; không chọn = mọi trạng thái).
  Số trên các nút trạng thái đếm theo phiên bản và ngày nộp, chưa lọc trạng thái.
- **Gộp phiên bản**: các phần, câu hỏi theo thứ tự của phiên bản mới nhất; phần, câu chỉ có ở phiên bản cũ chen vào sau phần, câu đứng trước nó. Câu trùng id **và cùng dạng** là một câu (tên, bắt buộc, lựa chọn lấy theo phiên bản mới nhất).
  Câu đổi dạng giữa các phiên bản (vd Trả lời ngắn → Bảng nhiều dòng) thành nhiều câu, mỗi dạng một câu, dạng mới hơn đứng trước, dạng cũ ngay sau; mỗi đơn đọc theo dạng của phiên bản mình.
  Câu chỉ có ở một số phiên bản thì ghi "Chỉ có ở phiên bản …" và chỉ tính đơn của các phiên bản đó. Cột bảng gộp theo tên cột. Bỏ khối thông báo.
- Mỗi câu hỏi ghi số đơn có trả lời / số đơn có câu này, rồi thống kê theo loại:
  - **Chọn một, Danh sách thả xuống**: vành khuyên, phần trăm trên số đơn trả lời. **Chọn nhiều**: cột ngang, phần trăm trên số đơn trả lời (tổng có thể quá 100%).
    Lựa chọn theo thứ tự soạn (kể cả lựa chọn chưa ai chọn), rồi các giá trị khác (vd lựa chọn của phiên bản cũ), nhiều trước.
  - **Số**: nhỏ nhất, trung bình, lớn nhất và cột đứng. Không quá 10 giá trị khác nhau (nguyên hay lẻ): mỗi giá trị một cột.
    Còn lại chia đều, tối đa 8 nhóm, độ rộng tròn (…, 0,5, 1, 2, 5, 10…), mốc đầu là bội của độ rộng (vd 0–4, 5–9; số lẻ ghi 5–6 = từ 5 tới dưới 6).
  - **Ngày**: sớm nhất, muộn nhất và cột đứng theo khoảng từ ngày sớm nhất tới muộn nhất: dưới 2 tuần theo ngày · dưới 2 tháng theo tuần (tuần lịch, cột ghi thứ Hai đầu tuần) · dưới 2 năm theo tháng (T6/26) · từ 2 năm theo năm. Không có nhóm "Trước …"; nhóm 0 ở giữa vẫn hiện.
  - **Trả lời ngắn**: gộp câu trùng (không phân biệt hoa thường, bỏ khoảng trắng thừa), nhiều trước; hiện 4 câu, "Xem thêm" mở tới 50 câu.
  - **Đoạn văn**: 20 câu mới nhất kèm mã đơn (bấm để mở đơn), ngày nộp; hiện 3 câu. Xem đủ thì dùng Xuất danh sách đơn.
  - **Tải tệp**: tổng số tệp, trung bình mỗi đơn, tỉ lệ theo đuôi tệp.
  - **Bảng nhiều dòng**: số dòng, trung bình mỗi đơn; mỗi cột thống kê như câu hỏi cùng kiểu (cột Chọn: phần trăm trên số dòng có điền).

## Cấu hình email

- Chỉ cấu hình phía **gửi**: tên người gửi, chữ kí. Địa chỉ gửi lấy từ cấu hình SMTP của máy chủ, chỉ hiện ra. Bấm "Trả lời" thì thư về địa chỉ gửi.
- **Bảy lúc gửi** (`EMAIL_EVENT_KINDS`, `shared/src/aux-schema/email--events.ts`), mỗi lúc một tab, bật / tắt riêng, có tiêu đề và nội dung riêng; tab ghi rõ người nhận:

  | Nhóm | Lúc gửi | Người nhận |
  |---|---|---|
  | Thư cho sinh viên | Đã nộp, Cần bổ sung, Từ chối, Đã duyệt | người nộp đơn |
  | Thư cho cán bộ | Nhắc sắp tới hạn, Nhắc quá hạn | người xử lí đơn; đơn chưa tiếp nhận (chưa có người xử lí) thì mọi Admin |
  | | Được chuyển giao | người nhận đơn (người xử lí mới) |

- Mã chèn vào thư (`shared/src/business-rules/email--tags.ts`): `{ho_ten}`, `{ma_don}`, `{loai_don}`, `{ngay_nop}`, `{han_xu_li}` (hạn xử lí; "Không giới hạn", hoặc "Chưa có, chờ bổ sung"),
  `{nguoi_xu_li}`, `{nguoi_chuyen_giao}`, `{ly_do}`, `{link_don}`, `{chu_ki}`.
- Có xem trước bằng dữ liệu mẫu và gửi thư thử.
- Cấu hình lưu ở một dòng JSON. Cấu hình đã lưu kiểu cũ (bốn lúc gửi, mỗi thư ghi `status`) đọc bằng `withAllEmailEvents`: giữ bốn thư cũ, tự thêm ba thư cho cán bộ mặc định, không cần migration.
- **Thư tự động**, theo tiêu đề, nội dung của lúc gửi đó; đang tắt thì không gửi. Thư gửi sau khi đơn đã lưu; gửi lỗi chỉ ghi log, không làm hỏng việc nộp đơn, ra quyết định, chuyển giao.
  - Nộp đơn xong (Đã nộp), ra quyết định xong (Cần bổ sung, Từ chối, Đã duyệt): gửi người nộp đơn. Tiếp nhận, sửa đơn không gửi thư.
  - Chuyển giao xong: thư Được chuyển giao gửi người nhận đơn, `{nguoi_chuyen_giao}` là người bấm chuyển giao.
  - **Thư nhắc**: backend tự kiểm **mỗi 10 phút** (`api/src/email/deadline-reminder.service.ts`), chỉ gửi **từ 07:00** (đơn tới lúc nhắc trong đêm thì 07:00 mới gửi).
    Đơn đang có hạn chạy (Đã nộp, Đang xét, Đã bổ sung; Cần bổ sung thì đồng hồ dừng, không nhắc) mà Sắp tới hạn thì gửi Nhắc sắp tới hạn, Quá hạn thì gửi Nhắc quá hạn.
    **Mỗi đơn, mỗi loại thư gửi một lần cho mỗi hạn**: hạn đã nhắc ghi ở cột `Form.dueSoonRemindedFor` / `overdueRemindedFor`, nên kiểm lại hay restart backend không gửi trùng;
    hạn lùi vì bổ sung thì khác hạn đã ghi, nhắc lại theo hạn mới. Gửi lỗi thì không ghi, lần kiểm sau gửi lại. Lúc gửi đang tắt thì coi như đã nhắc (bật lại không gửi bù cho hạn đó).
    Seed dev coi các đơn mẫu đang Sắp tới hạn / Quá hạn là đã nhắc, để bật dev không gửi cả loạt thư.
  - `{link_don}` dựng từ `WEB_BASE_URL_DEV` khi `APP_ENV=dev`, còn lại `WEB_BASE_URL_PRODUCTION`; thư thử cũng vậy.
  - Bản giả `dev-email` (`ENABLE_DEMO_APIS=true`, không có `dev-email` trong `ALWAYS_REAL_APIS`): mọi thư tự động gửi về `DEV_EMAIL_REDIRECT_TO` thay vì người nhận thật
    (nhiều người nhận vẫn chỉ một thư; bỏ trống thì chỉ in ra console), để không gửi nhầm tới email của người dùng mẫu. Bản thật gửi tới người nhận thật, mỗi người một thư.
- Backend: bảng `EmailSettings` (một dòng), module `api/src/email/`. Máy chủ thư đặt ở `.env.dev` / `.env.prod` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` là địa chỉ gửi, `SMTP_PASSWORD`).
  Chưa đặt `SMTP_HOST` thì chưa gửi được thư; riêng bản giả `dev-email` thì thư in ra console thay vì gửi đi.

## Sao lưu

- Trang **Sao lưu** (`#/cau-hinh/sao-luu`, chỉ Admin). Mỗi bản sao lưu luôn gồm **cả database lẫn tệp tải lên**, là một tệp `sao-luu-<YYYYMMDD-HHmmss>.tar.gz`
  chứa `manifest.json`, `database.dump` (`pg_dump` dạng custom, khôi phục bằng `pg_restore`) và thư mục `uploads/`.
- **Nơi lưu**: thư mục trên máy chủ (thư mục con trong `BACKUP_DIR`, không ra ngoài được) hoặc Google Drive (trong hộp thêm / sửa nơi lưu, Admin bấm
  **Kết nối Google**, chọn tài khoản, thấy email rồi mới bấm Lưu; chưa kết nối thì không lưu được. Bản giả `dev-google-drive-connect` không qua Google: gõ email bất kì,
  sao lưu vào đó báo lỗi trong lịch sử vì không có quyền thật. Bản thật mở cửa sổ popup sang Google; chọn tài khoản, đồng ý xong thì Google chuyển về
  `/api/backups/google-drive/callback`, máy chủ đổi mã lấy refresh token, trang đó báo email về hộp thoại rồi tự đóng; bấm Hủy hoặc lỗi thì hộp thoại báo lỗi.
  Kết nối chỉ người bấm dùng được, giữ 30 phút trong bộ nhớ máy chủ (khởi động lại backend thì phải kết nối lại);
  cổng chỉ xin quyền `drive.file`: chỉ thấy tệp do chính nó tạo và thư mục Admin chọn. Ô thư mục kiểu hộp "Lưu thành…": **Lưu vào** (mặc định My Drive;
  nút **Chọn…**: máy chủ cấp access token ngắn hạn của tài khoản đó (`POST /backups/google-drive/picker`), giao diện mở **Google Picker**
  (cửa sổ duyệt Drive của Google, chỉ hiện thư mục); thư mục chọn được cấp cho cổng, nên cổng lưu thẳng vào thư mục có sẵn) và **Thư mục mới bên trong**
  (không bắt buộc: Picker không tạo được thư mục, nên gõ tên ở đây, bấm Lưu thì máy chủ tạo thư mục đó bên trong chỗ lưu rồi lưu vào đó).
  Dòng "Sẽ lưu vào: …" cho thấy trước kết quả. Bấm Lưu thì máy chủ hỏi Drive xem mở được thư mục không, lấy tên thật;
  không mở được (đã xóa, chọn bằng tài khoản khác) thì báo chọn lại. Đổi tài khoản thì chỗ lưu về My Drive. Tài khoản kết nối bằng bản giả thì
  không có Picker, gõ tên thư mục bất kì; thư mục mới là thư mục giả, không gọi Google. Thẻ Nơi lưu có đường dẫn ↗ mở thẳng thư mục trên Drive; thư mục bị xóa hoặc mất quyền thì lần sao lưu sau báo lỗi
  trong lịch sử, sửa nơi lưu chọn lại). Mỗi nơi lưu đặt **giữ N bản gần nhất**:
  sau mỗi lần sao lưu thành công vào đó, bản cũ hơn bị xóa (lịch sử vẫn ghi, đánh dấu đã xóa). Hai nơi lưu không được dùng chung thư mục
  (thư mục máy chủ theo đường dẫn, Drive theo thư mục đã chọn; hai thư mục Drive khác nhau cùng tên thì được).
  Bỏ nơi lưu: lịch không lưu vào đó nữa, bản đã lưu và lịch sử giữ nguyên.
- **Sao lưu ngay** (popup): chọn **một hoặc nhiều nơi lưu** (một tệp, chép vào từng nơi, mỗi nơi một dòng lịch sử), hoặc **Tải về máy này**
  (tạo bản rồi tải thẳng về trình duyệt, không giữ trên máy chủ; lịch sử: Đang chạy từ lúc bấm, trình duyệt nhận đủ tệp thì Thành công, đứt giữa chừng thì Lỗi; trang không biết người dùng bấm Hủy ở hộp lưu của trình duyệt). Tải về đi một mình: tích ô này thì các nơi lưu bị khóa. Nơi lưu Drive chưa kết nối không chọn được;
  gửi lên vẫn có thì cả lần bị từ chối (409). Mỗi lúc chỉ chạy một bản; đang chạy thì bấm lại báo 409. Bản lưu ở thư mục máy chủ có nút Tải về trong lịch sử, bản trên Google Drive có nút Mở trên Drive (mở tệp trên Drive ở thẻ mới); bản đã bị xóa vì quá số bản giữ lại thì không có.
- **Lịch định kì**: một danh sách lịch (thêm, sửa, bỏ). Mỗi lịch: bật / tắt, hằng ngày hoặc hằng tuần (thứ mấy), giờ chạy theo giờ Việt Nam,
  lưu vào một hoặc nhiều nơi (một tệp, chép vào từng nơi; nơi nào lỗi thì chỉ dòng đó lỗi). Nhiều lịch trúng cùng một phút thì chạy chung một lần,
  lưu vào mọi nơi của các lịch đó. "Lần tới" là lần sớm nhất trong các lịch đang bật. Backend kiểm mỗi 30 giây; tắt đúng phút chạy thì lần ấy bỏ qua; khởi động lại trong cùng phút không chạy trùng.
  Bản thật mặc định (seed:production, chỉ thêm khi chưa có nơi lưu lẫn lịch nào): một nơi lưu "Trên máy chủ" (`hang-ngay`, giữ 14 bản), một lịch 02:00 hằng ngày, **tắt sẵn** (Admin tự bật, không tự sao lưu khi chưa ai biết).
- **Trước cập nhật**: mỗi lần đưa phiên bản mới lên (CI/CD, `docker/deploy.sh`), trước khi đổi bản cổng tự sao lưu một bản vào **mọi nơi lưu kiểu thư mục trên máy chủ**
  (không lưu lên Drive), giữ N bản như thường. Đang có lần khác chạy thì chờ xong. Chưa có nơi lưu kiểu này thì bỏ qua (chỉ cảnh báo trong log deploy); sao lưu lỗi thì không cập nhật.
  Chạy ngoài backend (lệnh `backup-before-update` trong container api), nên "mỗi lúc chỉ chạy một bản" kiểm cả lần đang chạy ghi trong database.
- Giao diện: lịch sử bên trái; khung "Lịch và nơi lưu" bên phải (hẹp thì trượt ra từ bên phải) gồm hai mục thu gọn được kiểu VS Code, mỗi mục có nút + để thêm.
- **Lịch sử**: mỗi lần sao lưu vào mỗi nơi một dòng: lúc bắt đầu, nơi lưu (tên chép lại lúc chạy), cách chạy (Bấm tay · tên người bấm / Định kì / Trước cập nhật), dung lượng,
  tình trạng (Đang chạy / Thành công / Lỗi kèm câu lỗi / Đã xóa vì quá số bản giữ). Bảng phân trang ở máy chủ (`GET /backups/runs`, 10 dòng mỗi trang),
  tìm kiếm (cả câu lỗi), Sắp xếp, Lọc như các bảng khác; mặc định mới nhất trước.
  Backend tắt khi đang sao lưu thì lần đó ghi lỗi lúc bật lại.
- Google Drive: refresh token lưu mã hóa (khóa băm từ `GOOGLE_CLIENT_SECRET`), không trả về giao diện; đổi bí mật hoặc thu hồi quyền thì phải kết nối lại.
  Cần thêm redirect URI `<địa chỉ cổng>/api/backups/google-drive/callback` vào OAuth client, bật Google Drive API, Google Picker API
  và tạo API key `GOOGLE_PICKER_API_KEY` (README, mục Đăng nhập Google).
- Khôi phục từ bản sao lưu: chưa làm.
- Backend: bảng `BackupTarget`, `BackupSchedule` (một dòng), `BackupRun`, module `api/src/backups/`. Image api cài sẵn `pg_dump` 18 (khớp PostgreSQL).

## Văn bản có định dạng

Khối thông báo của loại đơn, câu trả lời Đoạn văn, ghi chú nội bộ, nội dung thư (Cấu hình email) dùng chung **ô soạn theo khối như Notion** (thư viện BlockNote, `web/src/components/rich-text/`; cùng cơ chế với app Quản lý công việc).

- **Mỗi dòng một khối.** Enter tạo khối mới; Shift+Enter xuống dòng trong khối. **Tab** thụt khối vào thành khối con của khối trên, Shift+Tab đưa ra.
- Loại khối: đoạn, tiêu đề **H1–H4**, gạch đầu dòng, danh sách số, **khối thu gọn ▸** (bấm ▸ để mở / đóng khối con), **đường kẻ**, **bảng**. Gõ tắt: `- ` hoặc `* ` gạch đầu dòng, `1. ` danh sách số, `# ` đến `#### ` tiêu đề, `> ` khối thu gọn, `---` đường kẻ; gõ `/` mở menu chọn loại khối (tìm được bằng cả từ khóa tiếng Anh).
- Tô chữ thì hiện thanh định dạng nổi: đậm (Ctrl+B), nghiêng (Ctrl+I), gạch chân (Ctrl+U), gạch ngang, **màu chữ, màu nền**. Không có ảnh, tệp, code, trích dẫn, checklist.
- **Di chuyển khối**: rê chuột vào khối thì hiện nút ＋ ⋮⋮ bên trái; kéo ⋮⋮ để đổi chỗ (khối con đi theo), bấm ⋮⋮ mở thanh nút: loại khối, màu, xóa (thụt ra / vào trên máy cảm ứng). Điện thoại: chạm vào khối thì hiện nút.
- **Đường dẫn** `http://`, `https://` trong chữ thành liên kết mở thẻ mới khi xem; không lưu link, trong ô soạn đường dẫn có màu liên kết nhưng bấm là để sửa.
- Ô chỉ xem hiện cùng kiểu với ô soạn; khối thu gọn mặc định đóng.
- Lưu dạng **danh sách khối** (`RichTextDocSchema`, `shared/src/aux-schema/rich-text.ts`): máy chủ chỉ nhận các loại khối, định dạng ở trên. Dữ liệu cũ (JSON của Tiptap) đã đổi sang khối bằng migration `20261217090000_van_ban_khoi`.
- **Thư**: máy chủ đổi khối sang HTML, mọi kiểu ghi thẳng vào thẻ (trình đọc thư bỏ CSS ngoài); khối thu gọn hiện mở sẵn, màu theo bảng màu sáng. Mã `{…}` trong ô soạn thư tô xanh (mã có) / đỏ (mã lạ).
- Xuất Word, xuất Excel, thống kê dùng **chữ thường** của văn bản: mỗi khối một dòng, danh sách có `- ` / `1. ` đầu dòng, khối con thụt vào, hàng bảng nối ô bằng ` | `.

## Cuộn lồng nhau

Một cơ chế cho mọi khung cuộn (giống Quản lí công việc, `web/src/lib/wheelPassThrough.ts`, bật một lần ở `main.tsx`): lăn chuột trong khung cuộn tới đáy / đỉnh thì phần còn lại cuộn tiếp ra khung ngoài (cuối cùng là cả trang) ngay trong cùng một nấc lăn, không kẹt; điện thoại vuốt tới cuối khung thì trang cuộn tiếp. Khung nổi (hộp thoại, khung Ghi chú nội bộ, khung trượt) là điểm dừng: cơ chế không chuyển phần lăn dư ra trang phía sau.

## Quy ước màu

Biến màu ở `web/src/styles/tokens.css`. Màu chủ đạo là **xanh da trời** (`--accent`); xanh lá chỉ dùng cho trạng thái Đã duyệt.

| Thành phần | Quy tắc |
|---|---|
| Chữ | Chỉ tiêu đề lớn (tên cổng, tiêu đề trang, khung, nhóm, popup) và tên trường mang màu xanh. Chữ khác dùng màu chữ chính; nhãn, gợi ý dùng xám. |
| Bấm được | Luôn có **nền đặc**. Nút chính và mọi nút trên phần đầu khung: nền xanh. Nút khác: nền xám. Yêu cầu bổ sung / Từ chối / Duyệt dùng màu trạng thái. Không dùng nút viền rỗng. |
| Không bấm được | **Nền rỗng, chỉ viền**: nhãn trạng thái, nhãn vai trò, nhãn "Bạn", số thứ tự mục. |
| Trạng thái | Đã nộp xanh lơ · Đang xét xanh dương · Cần bổ sung vàng · Đã bổ sung tím · Đã duyệt xanh lá · Từ chối đỏ (`--s-<mã>-bg` / `--s-<mã>-fg`). Chỉ dùng cho nhãn trạng thái, khung thông báo và 3 nút ra quyết định. |
| Vai trò | Chỉ hiện ở Quản lí tài khoản: Người nộp đơn xám, Người xử lí đơn xanh nhạt, Người quản lí xanh nhạt có viền, Admin xanh đậm. |
