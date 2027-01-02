/* Nhãn có sẵn để gợi ý, khi chưa loại đơn nào dùng: nhãn in trên 476 bảng điểm, phụ lục văn bằng thật của nhiều trường (experiments/ground-truth),
   lấy nhãn gặp ở từ 2 ảnh, gom tay theo nghĩa. Chỉ có tên cột, tên mục; không có dữ liệu sinh viên. Không hết hạn.
   Mỗi dòng là một nhóm cùng nghĩa. Một nhãn chỉ nằm trong một nhóm: trùng thì hai nhóm bị gom làm một (api/src/label-suggestions/label-groups.ts), vd điểm hệ 4 dính vào điểm hệ 10.
   Nhãn nhiều nghĩa (Hệ, Số, Xếp loại, Kết quả, Thang điểm…) cố ý không đưa vào. */
export const BUILT_IN_LABELS: readonly (readonly string[])[] = [
  /* ---------- Môn học trong bảng điểm ---------- */
  ['Tên học phần', 'Tên môn học', 'Môn học', 'Học phần', 'Tên môn', 'Tên môn học (học phần)', 'Course Title', 'Course Name', 'Subject title', 'Tên học phần Subject', 'Tên học phần Course’s Name', 'Tên học phần/ Course', 'Học phần/Courses', 'Học phần / Course title', 'Tên môn học/ Course Title', 'Môn học Subjects'],
  ['Mã học phần', 'Mã môn học', 'Mã HP', 'Mã MH', 'Mã môn', 'MSMH', 'Course ID', 'Course Code', 'Subject Code', 'Mã HP Code', 'Mã học phần Course code', 'Mã học phần (Course ID)', 'Mã môn học (Course ID)'],
  ['Số tín chỉ', 'Tín chỉ', 'Số TC', 'STC', 'TC', 'TChỉ', 'Tín chỉ (TC)', 'Credits', 'Credit', 'Tín chỉ Credits', 'Tín chỉ/ Credit(s)', 'Số tín chỉ Credit', 'Số tín chỉ Credit(s)', 'Số tín chỉ/ Credits', 'Số tín chỉ Number of Credit'],
  ['Số đơn vị học trình', 'Đơn vị học trình', 'Số ĐVHT', 'ĐVHT', 'Số HT'],
  // Điểm môn, thang 10 hoặc không ghi thang
  ['Điểm', 'Điểm học phần', 'Điểm HP', 'Điểm môn học', 'Điểm thi', 'Điểm số', 'Điểm kết thúc học phần', 'Điểm tổng kết môn học', 'ĐTK', 'Điểm hệ 10', 'Hệ 10', 'Thang 10', 'Thang điểm 10', 'Thang điểm hệ 10', 'Điểm thang 10', 'Điểm 10', 'Đ.10', 'Điểm hệ số 10', 'Điểm số hệ 10', 'Điểm (thập phân)', 'Grade', 'Score', 'Grade 10', 'Điểm/ Grade', 'Điểm số (Grade Point)', 'Điểm số (Grade points)', 'Điểm số Number Grade', 'Điểm số Score in Number', 'Điểm số Score in numbers', 'Hệ 10 10-point', 'Hệ 10 (10 scale)', 'Hệ 10 (10.0 scale)', 'Thang điểm 10/ Scale 0-10', 'Thang điểm 10 10-point grade scale'],
  ['Điểm hệ 4', 'Hệ 4', 'Thang 4', 'Thang 04', 'Thang điểm 4', 'Thang điểm hệ 4', 'Điểm thang 4', 'Điểm 4', 'Đ.4', 'Điểm số hệ 4', 'Grade 4', 'Hệ 4 4-point', 'Hệ 4 (4 scale)', 'Hệ 4 (4.0 scale)', 'Thang điểm 4/ Scale 0-4', 'Thang điểm 4.0 4.0 grade scale', 'Điểm số (Thang điểm 4) Score in Number (Scale of 4.0)'],
  ['Điểm chữ', 'Đ.Chữ', 'Chữ', 'Bằng chữ', 'Hệ chữ', 'Thang chữ', 'Thang điểm chữ', 'Điểm M', 'Chữ Letter', 'Điểm chữ (Grade)', 'Điểm chữ Letter Grade', 'Điểm chữ By character', 'Điểm chữ By letters', 'Điểm chữ Score in letter', 'Điểm chữ/ In letter'],
  ['Điểm L1', 'Lần 1', 'L1', 'Điểm lần 1 MarkOut of 10', 'Điểm lần 1 1st time credit score'],
  ['Điểm L2', 'Lần 2', 'L2'],

  /* ---------- Điểm trung bình, tín chỉ tích lũy ---------- */
  ['Điểm trung bình tích lũy', 'Điểm trung bình chung tích lũy', 'Điểm trung bình tích lũy toàn khóa', 'Điểm trung bình chung tích lũy toàn khóa', 'Điểm trung bình toàn khóa', 'Điểm trung bình chung toàn khóa', 'Điểm trung bình chung học tập', 'Điểm trung bình chung học tập toàn khóa', 'Điểm trung bình học tập toàn khóa', 'Điểm trung bình chung', 'Điểm trung bình', 'Trung bình chung tích lũy', 'Trung bình cộng học tập', 'ĐTB', 'ĐTBTL', 'ĐTB chung', 'ĐTB tích lũy', 'ĐTB toàn khóa', 'Điểm TBC', 'Điểm TBC tích lũy', 'Điểm TBC tích lũy toàn khóa', 'Điểm TBCHT', 'Cumulative GPA', 'Cumulative Grade Point Average', 'Grade Point Average (GPA)', 'Điểm trung bình chung tích lũy (GPA)', 'Điểm trung bình toàn khóa/ GPA', 'Điểm trung bình chung học tập toàn khóa (GPA)'],
  ['Điểm trung bình tích lũy (hệ 10)', 'Điểm trung bình toàn khóa (hệ 10)', 'Điểm trung bình chung tích lũy (thang điểm 10)', 'Điểm trung bình chung tích lũy toàn khóa (thang điểm 10)', 'Trung bình chung toàn khóa thang điểm 10', 'Điểm trung bình chung hệ số 10', 'Điểm trung bình chung hệ điểm 10', 'ĐTB tích lũy (hệ 10)', 'ĐTB chung tích lũy hệ 10', 'ĐTB chung hệ điểm 10'],
  ['Điểm trung bình tích lũy (hệ 4)', 'Điểm trung bình toàn khóa (hệ 4)', 'Điểm trung bình cả khóa học (hệ 4)', 'Điểm trung bình chung tích lũy (thang điểm 4)', 'Điểm trung bình chung tích lũy toàn khóa (thang điểm 4)', 'Điểm trung bình chung tích lũy toàn khóa học (hệ 4)', 'Trung bình chung toàn khóa thang điểm 4', 'Điểm trung bình chung hệ điểm 4', 'ĐTB tích lũy (hệ 4)', 'ĐTB chung tích lũy hệ 4', 'ĐTB chung hệ điểm 4'],
  ['Điểm trung bình học kỳ', 'Trung bình học kỳ', 'Điểm trung bình chung học kỳ', 'Điểm TB học kỳ', 'ĐTB học kỳ', 'ĐTBHK'],
  ['Tổng số tín chỉ tích lũy', 'Số tín chỉ tích lũy', 'Tín chỉ tích lũy', 'Tổng tín chỉ tích lũy', 'Tổng số tín chỉ tích lũy toàn khóa', 'Tổng số tín chỉ', 'Tổng số TC', 'Tổng tín chỉ', 'Tổng số tín chỉ đạt', 'Tổng số tín chỉ đạt chung', 'Số tín chỉ đạt', 'Total accumulated credits', 'Total Credits Gained', 'Tổng số tín chỉ/ Total credits', 'Tổng số tín chỉ tích lũy/ Total Credits', 'Tổng số tín chỉ tích lũy (Total Accumulated Credits)', 'Tổng số tín chỉ đã hoàn thành/Total credits completed'],

  /* ---------- Người học ---------- */
  ['Họ và tên', 'Họ tên', 'Họ và tên sinh viên', 'Họ tên sinh viên', 'Họ và tên SV', 'Tên sinh viên', 'Tên SV', 'Sinh viên', 'Cấp cho', 'Full Name', 'Student Name', 'Họ tên (Full name)', 'Họ và tên/Full Name', 'Anh/Chị (Full name)'],
  ['Mã số sinh viên', 'Mã sinh viên', 'MSSV', 'Mã SV', 'Mã số SV', 'MSV', 'Student ID', 'MSSV/Roll No', 'Mã số sinh viên (Student ID)', 'Mã sinh viên (Student number)'],
  ['Ngày sinh', 'Sinh ngày', 'Ngày, tháng, năm sinh', 'Date of birth', 'Born on', 'Ngày sinh (Date of birth)', 'Ngày sinh/ Date of Birth (dd/mm/yyyy)'],
  ['Nơi sinh', 'Place of birth', 'Nơi sinh (Place of birth)'],
  ['Giới tính', 'Gender', 'Giới tính (Sex)'],
  ['Số định danh cá nhân', 'Định danh cá nhân'],
  ['Lớp', 'Tên lớp', 'Lớp học', 'Sinh viên lớp', 'Class', 'Lớp (Class)'],
  ['Khóa học', 'Khóa', 'Khóa đào tạo', 'Niên khóa', 'Khóa (Intake)', 'Khóa học (Course)', 'Khóa học (Cohort)'],

  /* ---------- Chương trình đào tạo ---------- */
  ['Ngành', 'Ngành đào tạo', 'Ngành học', 'Major', 'Ngành (Majors)', 'Ngành đào tạo/ Field(s) of Study'],
  ['Chuyên ngành', 'Chuyên ngành đào tạo', 'Chuyên ngành đào tạo (nếu có)', 'Specialization', 'Chuyên ngành (Field of study)'],
  ['Hình thức đào tạo', 'Hệ đào tạo', 'Loại hình đào tạo', 'Hình thức ĐT', 'Mode of study', 'Type of training', 'Hệ đào tạo (Type of Training)', 'Hình thức đào tạo/ Mode of Study'],
  ['Trình độ đào tạo', 'Trình độ', 'Bậc đào tạo', 'Bậc', 'Level of qualification', 'Level of degree'],
  ['Thời gian đào tạo', 'Duration of study', 'Thời gian đào tạo (Duration)', 'Thời gian đào tạo chính thức', 'Thời gian đào tạo chuẩn'],
  ['Ngôn ngữ đào tạo', 'Medium of instruction', 'Instruction Language', 'Ngôn ngữ đào tạo (Language of training)', 'Ngôn ngữ đào tạo (Language of instruction)', 'Ngôn ngữ đào tạo/ Language(s) of Program'],
  ['Ngày nhập học', 'Ngày nhập học (Date of admission)', 'Ngày nhập học (Time of Admission)', 'Ngày nhập học/Date of Enrollment', 'Ngày nhập học/ Admission Date (dd/mm/yyyy)'],
  ['Học kỳ', 'Semester'],
  ['Năm học', 'Niên học'],

  /* ---------- Tốt nghiệp, văn bằng ---------- */
  ['Xếp loại tốt nghiệp', 'Hạng tốt nghiệp', 'Xếp hạng tốt nghiệp', 'Phân loại tốt nghiệp', 'Loại tốt nghiệp', 'Xếp loại TN', 'Loại TN', 'Degree Classification', 'Graduation classification', 'Hạng tốt nghiệp/ Degree Classification'],
  ['Xếp loại học tập', 'Xếp loại học lực', 'Học lực', 'Xếp loại học tập toàn khóa', 'Xếp loại học tập toàn khóa học', 'Xếp loại toàn khóa'],
  ['Xếp loại rèn luyện', 'Phân loại rèn luyện', 'Kết quả rèn luyện', 'Xếp loại điểm rèn luyện', 'Xếp loại rèn luyện toàn khóa', 'Xếp loại rèn luyện toàn khóa học', 'Xếp loại rèn luyện khóa học', 'Kết quả rèn luyện toàn khóa'],
  ['Điểm rèn luyện', 'Điểm rèn luyện toàn khóa', 'Điểm rèn luyện khóa học', 'Điểm trung bình rèn luyện toàn khóa'],
  ['Năm tốt nghiệp', 'Năm ra trường', 'Year of graduation', 'Năm tốt nghiệp (Year of Graduation)'],
  ['Ngày tốt nghiệp', 'Date of graduation', 'Ngày tốt nghiệp/ Graduation Date (dd/mm/yyyy)'],
  ['Số hiệu văn bằng', 'Số hiệu bằng', 'Số hiệu bằng TN', 'Số hiệu', 'Số hiệu văn bằng/ Diploma Code'],
  ['Số vào sổ gốc cấp văn bằng', 'Số vào sổ cấp bằng', 'Số vào sổ cấp chứng chỉ', 'Số vào sổ', 'Reg. No'],
  ['Quyết định tốt nghiệp số', 'Số quyết định tốt nghiệp', 'Quyết định tốt nghiệp', 'Quyết định công nhận tốt nghiệp', 'Quyết định công nhận tốt nghiệp số', 'Số Quyết định công nhận tốt nghiệp', 'Tốt nghiệp theo quyết định số', 'Được công nhận tốt nghiệp theo Quyết định số', 'QĐTN', 'Quyết định tốt nghiệp số (Reference for the President\'s Decision on graduation)'],
  ['Tên văn bằng', 'Văn bằng', 'Tên văn bằng/ Qualification', 'Tên bằng cấp (Name of Degree)'],
  ['Ngày cấp', 'Ngày cấp/ Date of issue (dd/mm/yyyy)'],
];
