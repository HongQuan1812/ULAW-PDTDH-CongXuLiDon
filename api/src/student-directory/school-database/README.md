# Database trường (CoreUis)

Cấu trúc database trường: tên bảng, cột, ý nghĩa, chỗ thiếu / lệch dữ liệu. Mỗi file JSON là một mảng nghiệp vụ; `index.ts` ghép lại cho code dùng (`schoolDatabase.LICH_THI` …).

**Hai bản giống hệt nhau**: `Cong Xu Li Don/api/src/student-directory/school-database/` và `Gia-Bo-UIS/school-database/`. Sửa bản nào thì chép y nguyên sang bản kia.

**Trước khi dò database**: tìm tên bảng trong bảng dưới (hoặc grep thư mục này). Đã có thì ghi phát hiện mới vào `MO_TA` có sẵn, không thêm mục trùng; bảng mới thì thêm vào file đúng mảng rồi cập nhật README này.

## Các file

| File | Khóa trong `index.ts` | Nội dung |
|---|---|---|
| `dang-ky-hoc-phan.json` | `DANG_KY_HOC_PHAN` | Đăng ký học phần: học phần theo kỳ, lớp HP, SV trong lớp HP, lớp SV gán lớp HP |
| `thong-tin-danh-sach-thi.json` | `THONG_TIN_DANH_SACH_THI` | In danh sách SV dự thi: môn, SV, lớp SV, SV nợ học phí (cấm thi) |
| `lich-hoc.json` | `LICH_HOC` | Lịch học của một SV: buổi học, giờ tiết theo bậc, phòng trực tuyến |
| `lich-toan-truong.json` | `LICH_TOAN_TRUONG` | Lịch học mọi lớp HP của một học kỳ: buổi học, giảng viên, lớp SV |
| `lich-thi.json` | `LICH_THI` | Lịch thi của SV: ca thi, tuần thi, quy đổi ngày thi |
| `coi-thi.json` | `COI_THI` | Phân công coi thi, giám sát, thư ký; ghép file dự thảo phân công ra lớp HP |
| `mau-in.json` | `MAU_IN` | Mẫu in, người ký, chữ ký của UIS |
| `diem-thanh-phan.json` | `DIEM_THANH_PHAN` | Điểm thành phần theo lớp HP (Nhập điểm lớp học phần) |
| `diem.json` | `DIEM` | Điểm tổng kết từng môn, GPA học kỳ, GPA tích lũy |
| `thong-tin-sinh-vien.json` | `THONG_TIN_SINH_VIEN` | Hồ sơ SV: tra theo email, lớp, ngành, khóa, bậc, hình thức đào tạo |
| `thong-ke.json` | `THONG_KE` | Trang Thống kê: trạng thái học, quyết định, tốt nghiệp, chương trình đào tạo, học tập, học phí |

## Bảng / view nằm ở file nào

Một bảng có thể có ở nhiều file (mỗi mảng mô tả theo cách mình dùng).

| Bảng / view | File |
|---|---|
| `psc1_CurriculumStudyPrograms` | `thong-ke` |
| `psc1_StudyPrograms` | `thong-ke` |
| `psc_ClassStudents` | `lich-toan-truong`, `thong-tin-sinh-vien` |
| `psc_Courses` | `thong-tin-sinh-vien` |
| `psc_Curriculums` | `diem`, `lich-thi`, `lich-toan-truong`, `thong-ke`, `thong-tin-danh-sach-thi` |
| `psc_Decisions` | `thong-ke` |
| `psc_DecisionTypes` | `thong-ke` |
| `psc_Departments` | `thong-ke` |
| `psc_Dic_Periods` | `lich-hoc`, `lich-toan-truong` |
| `psc_Dic_Weeks` | `lich-thi` |
| `psc_EX_SinhVienNoPhi` | `thong-tin-danh-sach-thi` |
| `psc_Examinations` | `lich-thi` |
| `psc_ExaminationSchedules` | `thong-tin-danh-sach-thi` |
| `psc_ExamRoles` | `coi-thi` |
| `psc_GraduateLevels` | `thong-tin-sinh-vien` |
| `psc_Grd_ThangXepLoaiChiTiet` | `thong-ke` |
| `psc_Ologies` | `thong-tin-sinh-vien` |
| `psc_Pro_Professors` | `lich-toan-truong` |
| `psc_Sch_ClassStudentScheduleStudyUnits` | `dang-ky-hoc-phan`, `lich-toan-truong` |
| `psc_Sch_ProfessorExaminations` | `coi-thi` |
| `psc_Sch_ProfessorScheduleStudyUnits` | `lich-toan-truong` |
| `psc_ScheduleStudyUnits` | `dang-ky-hoc-phan`, `lich-thi`, `lich-toan-truong` |
| `psc_Scr_ThongTinNguoiDongDauKyTen` | `mau-in` |
| `psc_SignStaff` | `mau-in` |
| `psc_StudentAverageScores` | `diem` |
| `psc_StudentAverageScoresByTerms` | `diem` |
| `psc_StudentClassStudent` | `thong-tin-danh-sach-thi`, `thong-tin-sinh-vien` |
| `psc_StudentDecisionContents` | `thong-ke` |
| `psc_StudentEnrolls` | `thong-tin-sinh-vien` |
| `psc_StudentInfo` | `thong-tin-sinh-vien` |
| `psc_Students` | `thong-tin-danh-sach-thi`, `thong-tin-sinh-vien` |
| `psc_StudentScheduleStudyUnits` | `dang-ky-hoc-phan`, `lich-hoc`, `lich-thi` |
| `psc_StudentStudyStatus` | `thong-ke` |
| `psc_StudentStudyUnitAssignments` | `diem-thanh-phan` |
| `psc_StudentStudyUnits` | `diem` |
| `psc_StudyParts` | `thong-ke` |
| `psc_StudyStatus` | `thong-ke` |
| `psc_StudyTypes` | `thong-tin-sinh-vien` |
| `psc_StudyUnits` | `dang-ky-hoc-phan`, `diem`, `lich-thi`, `lich-toan-truong` |
| `psc_VanBangTotNghiep` | `thong-ke` |
| `vw_psc_Sch_WeekScheduleStudyUnits_Date` | `lich-hoc`, `lich-toan-truong` |
| `vw_tuln_Sch_WeekScheduleStudyUnits` | `lich-hoc`, `lich-toan-truong` |
