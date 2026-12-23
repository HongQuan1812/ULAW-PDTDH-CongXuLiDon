# Kế hoạch

Các giai đoạn, việc đã xong (✓) đã bỏ khỏi đây; chi tiết xem git log và code.

## Thống kê (đang làm, nhánh `thong-ke`)

Trang Thống kê cho vai trò mới **Người quản lí** (vd trưởng phòng đào tạo): mọi quyền của Người xử lí đơn, thêm quyền xem Thống kê. Mục menu đặt cạnh Lịch học.
Thống kê **theo năm học**, **không chọn học kỳ** ở tab nào. Bản mẫu https://claude.ai/artifact/ESYLEMSpJSA1ECRxdWxYMg **chỉ để tham khảo ý chính**, không làm theo từng chi tiết (số trong đó là số giả, trừ biểu đồ Tốt nghiệp): biểu đồ nào app đã có kiểu tương tự thì dùng component của app; theo các nguyên tắc ghi ở mục Trình bày và quy ước của app.
Mọi chỉ số đã dò trong database trường (ghi ở mục `THONG_KE` của `school-database.json`): chỉ số không có dữ liệu thì bỏ, không làm thẻ.
Mỗi bước xong thì báo cậu xem, cậu cho phép mới làm bước sau, mới commit.

### Trình bày

- **Đầu trang**: chọn Bậc (`psc_GraduateLevels`) · Hình thức (`psc_StudyTypes`, danh sách thật của trường, có "Tất cả hình thức") · Năm học. Không có dòng chữ nhắc lại phạm vi.
- **Tab**: `Quy mô · Tốt nghiệp · Học tập và đào tạo · Học phí · Đơn từ`.
- **Thẻ chỉ số** (lưới tối đa 3 cột, mỗi thẻ rộng tối thiểu 260px, màn hẹp 2 hoặc 1 cột): tên đầy đủ · số lớn của năm đang chọn · so với năm trước (▲ tăng, ▼ giảm; màu theo tốt / xấu của từng thẻ: tốt xanh, xấu đỏ, không tốt không xấu xám — số tăng là tốt: nhập học, đang học, có đăng ký học phần, tốt nghiệp; số giảm là tốt: thôi học, nghỉ học tạm thời, tỉ lệ SV rớt học phần, SV nợ học phí, thời gian xử lí, tỉ lệ đơn trễ hạn, tỉ lệ đơn phải bổ sung; xám: lớp học phần mở, sĩ số trung bình, tỉ lệ buổi trực tuyến, tổng số đơn) · cột nhỏ: năm đang chọn (bên phải cùng, tô đậm) và 4 năm liền trước, năm chưa có dữ liệu thì ít cột hơn; bấm cột để đổi năm · một dòng cách tính dưới cùng.
- **Khung**: khối nào cũng có khung (viền 1px, bo 16px); chỉ bỏ khung khi biểu đồ / bảng là khối duy nhất của tab (Tốt nghiệp). **Không để ô trống**: khối rộng (vành khuyên, biểu đồ) nằm chung lưới với thẻ, lấp các ô còn trống của hàng thẻ cuối.
- **Vành khuyên** dùng lại `DonutChart` của app: số phần có màu là tham số (loại đơn 5 như Quản lí đơn, còn lại 7), phần còn lại gộp "Khác (n …)" màu xám, bấm mở danh sách (cuộn khi dài). Thêm `--chart-6` `#6E8B00`, `--chart-7` `#A0409A` và màu bản tối (chọn bằng công cụ kiểm màu).

### Chỉ số

| Tab | Chỉ số | Cách tính, nguồn |
|---|---|---|
| Quy mô | SV nhập học · SV đang học · **SV có đăng ký học phần** · SV thôi học · SV tốt nghiệp · SV nghỉ học tạm thời | Nhập học: `psc_Courses.EnrollYear` qua lớp sinh hoạt. Đang học, thôi học (3, 4, 7), nghỉ học tạm thời (2): `psc_StudentStudyStatus` theo năm học (học kỳ ghi không đúng, chỉ tin đến năm); thôi học, nghỉ tạm thời đếm SV **lần đầu** có trạng thái đó trong năm. Tốt nghiệp: đếm SV có **năm tốt nghiệp** là năm đang chọn (mục Đã quyết). Có đăng ký học phần: SV có ít nhất 1 lớp học phần trong năm (`DANG_KY_HOC_PHAN`). Lưu ý: "Còn học" đếm dư nhiều so với SV có đăng ký (2025-2026 ĐH CQ 24.840 so với 10.526); tốt nghiệp (theo năm tốt nghiệp) thiếu năm 2020-2021, 2021-2022 |
| Tốt nghiệp | Biểu đồ cột chồng **Tỉ lệ tốt nghiệp theo năm nhập học**, nút `Bảng \| Biểu đồ`, **mặc định Biểu đồ**; không theo năm học, chỉ theo Bậc và Hình thức | Mỗi năm nhập học một cột (cao = số SV), phần tốt nghiệp sau ≤3 · 4 · 5 · 6 · 7+ năm (xanh đậm dần), thôi học (đỏ), chưa xác định (sọc xám); cột rộng 32–44px, cuộn ngang, mở ra sát phải, trục đứng yên. Tốt nghiệp sau mấy năm tính theo **năm tốt nghiệp** (mục Đã quyết) |
| Học tập và đào tạo | Chữ dùng: **học phần** là môn (vd Luật Dân sự 1), **lớp học phần** là một lớp mở cho học phần trong một học kỳ. **Trang đầu**: Lớp học phần mở · Sĩ số trung bình mỗi lớp học phần · Tỉ lệ buổi học trực tuyến (mọi đơn vị) · vành khuyên **Lượt đăng ký học phần theo đơn vị phụ trách** · vành khuyên **Lượt rớt học phần theo đơn vị phụ trách** (màu theo đơn vị ở vành trên). Bấm một đơn vị → **chi tiết đơn vị** (nút ‹ Quay lại tất cả đơn vị): 3 thẻ trên của đơn vị · thẻ Tỉ lệ sinh viên rớt học phần · vành khuyên Học phần được đăng ký nhiều nhất | Lớp học phần mở = lớp học phần có SV (của Bậc, Hình thức đang chọn) đăng ký; sĩ số trung bình = lượt đăng ký ÷ số lớp; trực tuyến = buổi ở phòng `PhongTT` ÷ mọi buổi của các lớp đó (`LICH_TOAN_TRUONG`); đơn vị = `psc_Curriculums.DepartmentID`; lượt đăng ký = dòng `psc_StudentScheduleStudyUnits`; rớt = điểm chữ F (mục `DIEM`; chưa có điểm, điểm đặc biệt không tính); tỉ lệ SV rớt = SV rớt ít nhất 1 học phần của đơn vị ÷ SV có điểm học phần của đơn vị. **Không có cảnh báo học vụ** (trường không lưu) |
| Học phí | **SV còn nợ học phí** (một thẻ) | SV khác nhau còn ít nhất 1 lớp học phần "Nợ HP" trong năm (`NO_PHI_TABLE` → lớp học phần → năm học), không tính SV có trạng thái mới nhất là nghỉ học tạm thời / thôi học; dữ liệu chỉ có từ HK2 năm 2023-2024 |
| Đơn từ | Tổng số đơn · Thời gian xử lí trung bình (nộp → duyệt / từ chối) · Tỉ lệ đơn trễ hạn · Tỉ lệ đơn phải bổ sung · vành khuyên **Theo loại đơn** (5 loại + Khác) · **Theo tình trạng hạn** (`DeadlineBars`). Không có bảng theo cán bộ | Dữ liệu của cổng: `Form.submittedAt`, `FormEvent` (từng ở `bs`, lúc duyệt / từ chối), hạn xử lí như thư nhắc hạn. Năm cổng chưa chạy ghi "Cổng chưa chạy năm này" |

### Các bước

| # | Bước | Gồm | |
|---|---|---|---|
| 1 | Vai trò Người quản lí | `ROLES` (`shared/src/business-rules/accounts--permissions.ts`): vai trò mới = quyền Người xử lí đơn + quyền xem Thống kê · API kiểm quyền · Quản lí tài khoản chọn được vai trò mới · test || ✓ |
| 2 | Khung trang | `shared/src/api-contract/stats.ts` · mục menu · bộ lọc · tab · thẻ chỉ số (`StatCard`) · lưới lấp ô trống · `DonutChart` thêm tham số số phần có màu, màu 6, 7 · `pages/stats/` · API bản giả `dev-stats` · 390 / 360 / desktop · cậu xem trước khi nối dữ liệu thật || ✓ |
| 3 | Đơn từ | API thật từ dữ liệu cổng · test || ✓ |
| 4 | Quy mô, Tốt nghiệp | đọc database trường theo mục `THONG_KE`: năm câu gom số cho mọi Bậc, Hình thức một lần (`school-stats-query.ts`, năm tốt nghiệp ở một chỗ `graduationYearSql`), lọc, tính ở `shared/src/business-rules/stats--school.ts` · bộ lọc thật (Bậc, Hình thức của trường, năm học từ khóa sớm nhất) · máy chủ giữ kết quả 10 phút (`common/expiring-cache.ts`, dùng chung với Lịch học toàn trường) · `GET /stats/graduation` · tab Tốt nghiệp (`GraduationPanel`): Bảng \| Biểu đồ, cột chồng cuộn ngang, trục co giãn theo cột đang thấy, ẩn ô Năm học · test | ✓ |
| 5 | Học tập và đào tạo | đọc database trường theo mục `THONG_KE.HOC_TAP`: bốn câu gom cho mọi Bậc, Hình thức, đơn vị một lần (`school-learning-query.ts`; lớp học phần đếm sẵn dòng mọi hình thức vì một lớp có SV nhiều hình thức), tính ở `shared/src/business-rules/stats--learning.ts`, giữ 10 phút như bước 4 · `GET /stats/learning/units/:unit` · `RankedDonut` thêm `colorKeys` (vành Rớt theo màu vành Đăng ký) · bấm đơn vị mở chi tiết (`BackButton` dùng lại) · bản giả theo tên mới · test | ✓ |
| 6 | Học phí | câu thứ sáu cùng nhóm bước 4 (`buildDebtorsQuery`: SV khác nhau có lớp học phần "Nợ HP", năm học của lớp học phần, bỏ SV có trạng thái mới nhất là nghỉ học tạm thời / thôi học vì trường không xóa dòng nợ của các bạn này; giá trị "Nợ HP" gửi bằng tham số), giữ 10 phút chung `school:<năm>` · `feesStatsTab` dùng chung cách tính thẻ với Quy mô (`yearCountCard`), cột từ 2023-2024 · bản giả dùng `FEES_CARDS` · test · màu so với năm trước theo tốt / xấu của từng thẻ (`StatCard.better`) | ✓ |
| 7 | Tài liệu | `docs/business-rules.md` mục Thống kê (thẻ, màu tốt / xấu, từng tab, năm tốt nghiệp), bảng quyền thêm cột Người quản lí, quy ước màu vai trò · `plan.md` | ✓ |
| 8 | Quy mô theo ngành | nhánh `thong-ke-nganh` · ngành của SV: `psc_StudentEnrolls` → `psc_Ologies`, gom theo **tên ngành** (khóa cũ nhiều mã trùng tên), mã không có trong danh mục là "Chưa ghi ngành"; mỗi SV đúng 1 ngành, song ngành / liên ngành không có dữ liệu riêng (Quản trị - Luật là một ngành) · thêm cột ngành vào câu nhóm SV, câu Còn học, câu có đăng ký (không thêm câu mới, giữ 10 phút chung `school:<năm>`) · tab Quy mô: dưới 6 thẻ thêm khối bảng "Theo ngành" của năm đang chọn: SV có đăng ký học phần (số chính, ▲▼ so với năm trước, màu tốt / xấu), nhập học, tốt nghiệp; nhiều SV có đăng ký trước; bỏ ngành cả ba số đều 0; hàng Tổng nền xanh (máy chủ tính, gồm cả ngành bị bỏ); khung hẹp cuộn ngang như mọi bảng · nút Bảng | Biểu đồ, mặc định Biểu đồ (ba vành khuyên, mỗi vành một cột, cùng một khung) · bấm một ngành: trang chi tiết ngành (nút quay lại, tên ngành) gồm 6 thẻ Quy mô chỉ đếm SV ngành đó, cột năm bắt đầu từ năm ngành có SV nhập học đầu tiên · `GET /stats/scale/major?level=&studyType=&year=&major=` · bản giả · test · 390 / 360 / desktop · `docs/business-rules.md` | ✓ |

### Đã quyết

- Đơn thuộc năm học theo **ngày nộp**; năm học tính từ 01/8 tới 31/7 năm sau (trường nhập học tháng 8).
- Tab Đơn từ đếm mọi đơn của cổng, không theo Bậc, Hình thức.
- **Năm tốt nghiệp** của một SV chỉ tính một cách, một hàm dùng chung cho thẻ SV tốt nghiệp (Quy mô) và tab Tốt nghiệp: năm học của quyết định công nhận tốt nghiệp (`psc_Decisions` loại 19), không có quyết định thì theo trạng thái 6: năm học có trạng thái 6 lần đầu, lùi 1 năm nếu lần đầu ở HK01 (trường ghi trạng thái từ học kỳ sau khi tốt nghiệp); không có cả hai thì SV chưa tốt nghiệp.
- Quy mô giữ thẻ SV tốt nghiệp dù trường thiếu số vài năm; dòng cách tính không ghi chuyện thiếu số.
- Học phí chỉ một thẻ, không chia theo ngành.
- Admin cũng xem được Thống kê.

## Lịch học (đang làm, nhánh `lich-hoc`)

Trang Lịch học trong hồ sơ, lịch tuần / tháng / năm chép từ QLCV, lọc theo học kỳ, môn…; thẻ trên trang hồ sơ hiện buổi học hôm nay. Lịch thi: thẻ + trang riêng, chỉ ca thi `IsUsed` = 1, ghi rõ là lịch dự kiến. Luật: `docs/business-rules.md` mục Lịch học, Lịch thi. Chờ cậu xem rồi mới commit.

## Lịch học toàn trường (đang làm, nhánh `lich-toan-truong`)

Trang mới trên menu, ngay sau Thông tin cá nhân, mọi vai trò: lịch học mọi lớp học phần của một học kỳ, để sinh viên muốn chuyển lớp, chuyển ngành biết có lớp nào. Chỉ lịch học, không có lịch thi. Đọc từ database trường (mục `LICH_TOAN_TRUONG` của `school-database.json`); máy chủ giữ kết quả 10 phút trong bộ nhớ.
Mỗi bước xong thì báo cậu xem, cậu cho phép mới làm bước sau, mới commit.

| # | Bước | Gồm | |
|---|---|---|---|
| 1 | Đọc lịch (backend) | `shared/src/api-contract/school-schedule.ts` · `GET /school-schedule/terms` (học kỳ, học kỳ đang học = nhiều buổi nhất quanh hôm nay ± 14 ngày) · `GET /school-schedule/classes` (danh sách lớp: khung học gom bằng GROUP BY lớp, thứ, tiết, giờ, phòng; giảng viên giảng chính; lớp sinh hoạt; không có sĩ số) · `GET /school-schedule/sessions` (từng buổi theo tháng, cho dạng Lịch) · cache 10 phút (`school-schedule.service.ts`) · bản giả `dev-school-schedule.ts` · test | ✓ |
| 2 | Trang Lịch học toàn trường | mục menu sau Thông tin cá nhân · chọn học kỳ trong nút Lọc (điều kiện Học kỳ đầu tiên; không có thì học kỳ đang học) · nút chuyển Danh sách / Lịch (như QLCV) · Danh sách: nhóm theo môn, đóng / mở, mỗi lớp một dòng (khung học, giảng viên, lớp sinh hoạt) · Lịch: mở ra là lịch tháng (có cả tuần), tải theo tháng, vẽ mọi lớp đã tìm, lọc, không giới hạn số lớp · tìm, lọc (môn, lớp học phần, giảng viên, lớp sinh hoạt, thứ, phòng; cột nhiều giá trị: `TableField.getValues`) · `pages/school-schedule/` (Danh sách `ClassList`, Lịch `ClassCalendar` dùng lại `ScheduleCalendar`) · 390 / 360 / desktop | ✓ |
| 3 | Tài liệu | `docs/business-rules.md` mục Lịch học toàn trường (cập nhật trễ tối đa 10 phút; học kỳ đang học; Danh sách / Lịch; bộ lọc) · mục Lịch học: học trực tuyến (`PhongTT`, viền đậm, bộ lọc Hình thức học) · bảng quyền · `plan.md` | ✓ |

## Điểm (đang làm, nhánh `diem`)

Điểm của MSSV đang dùng, đọc từ database trường (mục `DIEM` của `school-database.json`): điểm từng môn `psc_StudentStudyUnits`, GPA học kỳ `psc_StudentAverageScoresByTerms`, GPA tích lũy `psc_StudentAverageScores`. Dùng số trường đã tính, không tự tính lại.
Mỗi bước xong thì báo cậu xem, cậu cho phép mới làm bước sau, mới commit.

| # | Bước | Gồm | |
|---|---|---|---|
| 1 | Đọc điểm (backend) | `school-database.json` mục `DIEM` · `shared/src/api-contract/grades.ts` · `GET /profile/me/grades`, `/profile/:userId/grades` (quyền như lịch thi) · nhiều chương trình đào tạo: lấy chương trình nhiều tín chỉ tích lũy nhất · bản giả `dev-grades.ts` (điểm sinh từ lịch học mẫu) · test | ✓ |
| 2 | Thẻ Điểm ở trang hồ sơ | **trước thẻ Lịch học** · GPA tích lũy chữ lớn, nút chuyển Thang 4 / Thang 10 ở góc phải (như Danh sách / Lịch của QLCV), tín chỉ tích lũy · hồ sơ chung thì ẩn như Lịch học · `GradesSummary.tsx`, hook `web/src/api/grades.ts` | ✓ |
| 3 | Trang Điểm | chép khung nhóm đóng / mở của Danh sách công việc (QLCV) · GPA tích lũy ở đầu · mỗi học kỳ một nhóm, mới trên cùng, GPA học kỳ bên phải · dòng môn: tên, tín chỉ, điểm 10, 4, chữ · chưa có điểm ghi "Chưa có điểm"; P ghi "Đạt", không tính GPA · 390 / 360 / desktop · `GradesPage.tsx`, `components/CollapsibleGroup` (chép từ QLCV) · mở trang thì mở sẵn học kỳ mới nhất đã có điểm | ✓ |
| 4 | Tài liệu | `docs/business-rules.md` mục Điểm (sau Lịch thi); câu "Hồ sơ chung không có Lịch học, Lịch thi" thêm Điểm · `plan.md` | ✓ |

## Hồ sơ theo MSSV (xong, nhánh `lich-hoc`)

Mỗi MSSV một hồ sơ, cộng hồ sơ chung (đơn không kèm MSSV). Lá đơn ghi MSSV lúc nộp; Đơn đã nộp theo hồ sơ đang dùng; xuất Word theo MSSV của đơn.
Mỗi bước xong thì cậu xem, cho phép mới commit.

| # | Bước | Gồm | |
|---|---|---|---|
| 1 | Hồ sơ chung | "Không dùng thông tin sinh viên" đầu danh sách MSSV (cột `User.usesCommonProfile`) · Đơn đã nộp: đơn không kèm MSSV · ẩn thẻ Lịch học · đơn mới không kèm MSSV | ✓ |
| 2 | Nộp khi mất kết nối | không đọc được database trường: bấm Gửi đơn mở hộp "MSSV của đơn" (`ManualStudentDialog`), nhập tay MSSV (13 chữ số) hoặc không dùng thông tin sinh viên · `SubmitFormRequest.manualStudentId`, máy chủ chỉ nhận khi đó · gửi lỗi 503 thì tải lại thông tin sinh viên, lần sau hỏi | ✓ |
| 3 | MSSV sai về hồ sơ chung | đọc được database trường: đơn ghi MSSV không thuộc người nộp tính vào hồ sơ chung (`findFormsOf`) · chính người nộp tải Đơn đã nộp (`GET /forms/mine`) thì bỏ hẳn MSSV, trả mã đơn trong `movedToCommon` · trang thông tin cá nhân, Đơn đã nộp (`useMovedToCommonNotice`): báo lỗi một lần, chuyển sang "Không dùng thông tin sinh viên", chớp thẻ Đơn đã nộp và dòng đơn · không chọn lại MSSV | ✓ |
| 4 | Xuất file | đơn không kèm MSSV (hoặc MSSV không tìm thấy) thì để trống MSSV, không hỏi chọn MSSV (đơn nộp bằng hồ sơ nào giữ hồ sơ đó); đã đúng sẵn từ bước 1 | ✓ |
| 5 | Tài liệu | `docs/business-rules.md`: mục Thông tin sinh viên chia ý (hồ sơ, nộp, xuất file, mất kết nối, MSSV sai), mục Mẫu xuất đơn ghi mã MSSV theo lá đơn · `plan.md` | ✓ |

## Tải tệp trước (Optimistic Upload) và nháy (đang làm)

Làm như QLCV (commit `fec4ef4`, `9dc99f2`, `dc271bf`, `lib/flash.ts`).

Hiện tại, có 3 chỗ gửi tệp đều chờ hết 10 giây Hoàn tác rồi mới gửi tệp cùng nội dung trong một lần (multipart): nộp đơn, sửa đơn và mẫu Word/Excel ở trình soạn loại đơn.

Sau khi làm, bấm gửi là tệp **tải lên chỗ tạm ngay**, song song với 10 giây Hoàn tác. Hết giờ chỉ còn gửi nội dung kèm mã tệp tạm, nên xong gần như ngay:

```
bấm gửi ─► [chờ 10 giây          ] ─► gửi nội dung ─► xong
           [tải tệp ▓▓▓▓▓▓ 100%  ]
```

- Mỗi tệp hiện tình trạng:
  - **Đang chờ** khi chưa tới lượt.
  - **Đang tải lên 45%** khi đang tải.
  - Tải xong thì thôi hiện %.
- Tối đa 2 tệp tải cùng lúc.
- Hết 10 giây (hoặc bấm Ngay và luôn) mà tệp chưa tải xong thì đợi tải xong rồi mới gửi.
- **Hoàn tác**: hủy tệp đang tải; tệp đã tải thì máy chủ xóa ngay.
- **Tải lỗi** (mất mạng, sai định dạng, quá cỡ): báo như lỗi lúc gửi, form hiện lại, ghi rõ lí do.
- Gửi lại sau lỗi thì tệp đã tải không tải lại. Gửi lỗi rồi bỏ tệp (gỡ tệp, Bỏ thay đổi, rời trang sửa đơn) thì máy chủ xóa tệp tạm ngay.
- **Tệp tạm** là tệp đã tải lên mà chưa gắn vào đâu:
  - Chỉ người tải dùng hoặc xóa được.
  - Khi gắn vào đơn hay mẫu, tệp tạm thành tệp thật trong cùng giao dịch, không chép tệp.
  - Quá 1 giờ chưa gắn thì máy chủ tự xóa.

Theo luật **Lưu tất cả hoặc không lưu gì** (chép từ QLCV, ở `docs/business-rules.md`): đang soạn thì chưa lưu gì; bấm lưu một lần thì lưu hết (tệp tạm trước, form chính sau cùng); Hủy / Hoàn tác thì không lưu gì.

Mỗi bước xong thì cậu xem, cậu cho phép mới commit, rồi làm bước sau. Web không còn API giả (MSW), chỉ gọi backend thật như QLCV.

| # | Bước | Gồm | |
|---|---|---|---|
| 1 | API tệp tạm | `shared/src/api-contract/uploads.ts` (endpoint, schema, câu thông báo) · bảng `TempUpload` + migration · `POST /uploads` (một tệp), `DELETE /uploads/:id` · dọn tệp tạm quá 1 giờ (lúc bật backend rồi mỗi 10 phút) · test e2e · chưa đổi giao diện · restart api (seed lại dữ liệu dev) | ✓ |
| 2 | Nộp đơn, sửa đơn | `web/src/api/uploads.ts` tải bằng XHR có % · `features/.../tempUploads.ts` giữ tệp ngoài React (2 tệp cùng lúc, Hoàn tác, `sendWithUploads`) · ô tệp của form hiện Đang chờ / % · `POST /forms`, `PUT /forms/:code` nhận JSON kèm mã tệp tạm (`uploadIds`), bỏ luôn multipart của nộp / sửa đơn · gửi lỗi rồi bỏ tệp (gỡ tệp; sửa đơn: Bỏ thay đổi, rời trang) thì xóa tệp tạm ngay (`useReleaseDroppedUploads`) · test | ✓ |
| 3 | Mẫu Word / Excel | trình soạn loại đơn: bấm Lưu là tải mẫu mới lên chỗ tạm ngay, dòng mẫu hiện Đang chờ / % (`features/uploads/UploadState.tsx` dùng chung với ô tệp của đơn) · `PUT` mẫu xuất nhận JSON kèm mã tệp tạm (`uploadIds`), bỏ luôn multipart của lệnh lưu mẫu (máy chủ đọc nội dung tệp tạm ghi vào `ExportTemplate.content` rồi xóa tệp tạm; mẫu tối đa 20 MB) · gỡ mẫu mới, Bỏ thay đổi thì xóa tệp tạm ngay; rời trang thì giữ (thay đổi chưa lưu còn giữ file) · test | ✓ |
| 4 | Bỏ gửi kèm tệp kiểu cũ | nộp / sửa đơn đã bỏ multipart ở bước 2, lưu mẫu xuất ở bước 3 (giữ `fileCheck`: kiểm file mẫu chưa lưu, không lưu gì) · dọn hàm không còn dùng: đã rà, không còn hàm, test, tài liệu nào của cách cũ; multipart chỉ còn `POST /uploads` và `fileCheck`; sửa chú thích `api/src/common/multer-file.ts` | ✓ |
| 5 | Nháy | `web/src/lib/flash.ts` + `keyStore.ts` + CSS `isFlash` (như QLCV) · ở trang chi tiết đơn: **không** nháy · rời trang chi tiết đơn: bảng danh sách cuộn tới dòng đơn vừa mở và nháy dòng đó · các bảng: Quản lí đơn, Đơn đã nộp, Đơn phụ trách, bảng đơn ở trang thông tin một người (cả bốn dùng chung `FormTable`: dòng `FormRow`, khóa `formFlashKey` ở `app/paths.ts`) · kiểm 390 / 360 / desktop | ✓ |
| 6 | Tài liệu | README / `docs/business-rules.md`: mục gửi tệp, tệp tạm, nháy · gửi tệp, tệp tạm đã ghi ở bước 2, 3 (mục Lưu tất cả hoặc không lưu gì, Tệp đính kèm, Xuất file theo mẫu); thêm mục nháy dòng đơn vào Vòng đời lá đơn; README không cần đổi | ✓ |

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
