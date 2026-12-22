/* Thông tin sinh viên, lịch học, lịch thi, điểm, số liệu Thống kê từ database trường (config/demo-apis.ts):
   bản giả dev-student-directory đọc bảng StudentInfo do seed điền, dev-student-schedule sinh lịch học, lịch thi, điểm từ mẫu (dev-schedule.ts, dev-exams.ts, dev-grades.ts)
   · bản thật đọc database trường theo email, lịch theo MSSV (school-database.service.ts). */
import { Injectable } from '@nestjs/common';
import {
  EXAM_MESSAGES,
  GRADE_MESSAGES,
  SCHEDULE_MESSAGES,
  SCHOOL_SCHEDULE_MESSAGES,
  STATS_MESSAGES,
  STUDENTS_MESSAGES,
  type ClassSession,
  type Exam,
  type GradesResponse,
  type SchoolClass,
  type SchoolSession,
  type SchoolSessionsQuery,
  type SchoolLearningData,
  type SchoolStatsData,
  type SchoolTerm,
  type SchoolTermsResponse,
  type StudentInfo,
  type StudentsResponse,
} from '@ulaw/shared';
import { ApiException } from '../common/api-exception';
import { PrismaService } from '../common/prisma.service';
import { AppConfig } from '../config/app-config';
import type { User } from '../generated/prisma/client';
import { devExams } from './dev-exams';
import { devGrades } from './dev-grades';
import { devMonthSessions, devSchoolTerms, devTermClasses } from './dev-school-schedule';
import { devSchedule } from './dev-schedule';
import { SchoolDatabaseService } from './school-database.service';

/** Người cần tra thông tin sinh viên: bản giả tra theo id, bản thật tra theo email. */
export type StudentOwner = Pick<User, 'id' | 'email'>;

/** Người cần biết MSSV đang dùng: thêm MSSV đã chọn và có đang dùng hồ sơ chung không. */
export type ProfileOwner = Pick<User, 'id' | 'email' | 'mainStudentId' | 'usesCommonProfile'>;

@Injectable()
export class StudentDirectoryService {
  /* JUST FOR DEMO: START · dev-school-database-switch: nút Ngắt kết nối ở trang Nguồn dữ liệu. Bản thật: không có */
  /** true: đã bấm Ngắt kết nối, thông tin sinh viên và lịch học báo 503 như database trường lỗi (chỉ trong bộ nhớ, restart là nối lại) */
  switchedOff = false;

  /**
   * Báo lỗi như database trường lỗi khi đã bấm Ngắt kết nối.
   * @param message  câu báo 503
   * @throws         503 khi đã ngắt kết nối
   */
  assertSwitchedOn(message: string): void {
    if (this.switchedOff) throw new ApiException(503, message);
  }
  /* JUST FOR DEMO: END */

  /**
   * @param prisma          kết nối database của cổng (bản giả đọc bảng mẫu)
   * @param appConfig       cấu hình, để biết dùng bản giả hay bản thật
   * @param schoolDatabase  kết nối database trường (bản thật)
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly appConfig: AppConfig,
    private readonly schoolDatabase: SchoolDatabaseService,
  ) {}

  /**
   * Lấy các MSSV của một người dùng, MSSV trùng phần trước @ của email đứng đầu.
   * @param owner  người dùng (id, email)
   * @returns      các MSSV; không phải sinh viên thì []
   * @throws       503 (bản thật) chưa cấu hình hoặc không đọc được database trường · 503 đã bấm Ngắt kết nối (bản giả)
   */
  async findStudents(owner: StudentOwner): Promise<StudentInfo[]> {
    /* JUST FOR DEMO: START · dev-school-database-switch: đã bấm Ngắt kết nối thì báo lỗi. Bản thật: không có */
    this.assertSwitchedOn(STUDENTS_MESSAGES[503]);
    /* JUST FOR DEMO: END */
    if (this.appConfig.usesDemoApi('dev-student-directory')) return this.findDevStudents(owner.id);

    // Bản thật: tra database trường theo email đăng nhập
    return this.schoolDatabase.findStudentsByEmail(owner.email);
  }

  /* JUST FOR DEMO: START · dev-student-directory: bản giả, đọc bảng mẫu. Bản thật: đọc database trường */
  /**
   * Lấy các MSSV của một người dùng từ bảng StudentInfo do seed điền.
   * @param userId  id người dùng
   * @returns       các MSSV; không phải sinh viên thì []
   */
  private async findDevStudents(userId: string): Promise<StudentInfo[]> {
    const rows = await this.prisma.studentInfo.findMany({ where: { userId }, orderBy: { position: 'asc' } });
    return rows.map(({ studentId, className, trainingMode, major, currentCohort, originalCohort }) => ({
      studentId,
      className,
      trainingMode,
      major,
      currentCohort,
      originalCohort,
    }));
  }
  /* JUST FOR DEMO: END */

  /**
   * Lấy lịch học của một người dùng: mọi học kỳ của MSSV chính (mỗi MSSV như một hồ sơ riêng).
   * @param owner  người dùng (id, email, MSSV đã chọn, hồ sơ chung)
   * @returns      các buổi học, sớm trước; không phải sinh viên hoặc đang dùng hồ sơ chung thì []
   * @throws       503 (bản thật) chưa cấu hình hoặc không đọc được database trường · 503 đã bấm Ngắt kết nối (bản giả)
   */
  async findSchedule(owner: ProfileOwner): Promise<ClassSession[]> {
    /* JUST FOR DEMO: START · dev-school-database-switch: đã bấm Ngắt kết nối thì báo lỗi. Bản thật: không có */
    this.assertSwitchedOn(SCHEDULE_MESSAGES[503]);
    /* JUST FOR DEMO: END */
    const studentIds = await this.findMainStudentIds(owner);

    /* JUST FOR DEMO: START · dev-student-schedule: lịch học sinh từ mẫu. Bản thật: đọc database trường theo MSSV */
    if (this.appConfig.usesDemoApi('dev-student-schedule')) return devSchedule(studentIds);
    /* JUST FOR DEMO: END */

    return this.schoolDatabase.findScheduleByStudentIds(studentIds);
  }

  /**
   * Lấy lịch thi của một người dùng: mọi học kỳ của MSSV chính, chỉ ca thi trường đánh dấu đang dùng.
   * @param owner  người dùng (id, email, MSSV đã chọn, hồ sơ chung)
   * @returns      các ca thi, sớm trước; không phải sinh viên hoặc đang dùng hồ sơ chung thì []
   * @throws       503 (bản thật) chưa cấu hình hoặc không đọc được database trường · 503 đã bấm Ngắt kết nối (bản giả)
   */
  async findExams(owner: ProfileOwner): Promise<Exam[]> {
    /* JUST FOR DEMO: START · dev-school-database-switch: đã bấm Ngắt kết nối thì báo lỗi. Bản thật: không có */
    this.assertSwitchedOn(EXAM_MESSAGES[503]);
    /* JUST FOR DEMO: END */
    const studentIds = await this.findMainStudentIds(owner);

    /* JUST FOR DEMO: START · dev-student-schedule: lịch thi sinh từ lịch học mẫu. Bản thật: đọc database trường theo MSSV */
    if (this.appConfig.usesDemoApi('dev-student-schedule')) return devExams(studentIds);
    /* JUST FOR DEMO: END */

    return this.schoolDatabase.findExamsByStudentIds(studentIds);
  }

  /**
   * Lấy điểm của một người dùng theo MSSV chính: điểm từng môn, GPA từng học kỳ, GPA tích lũy (trường tính sẵn).
   * @param owner  người dùng (id, email, MSSV đã chọn, hồ sơ chung)
   * @returns      theo GradesResponse; không phải sinh viên hoặc đang dùng hồ sơ chung thì rỗng
   * @throws       503 (bản thật) chưa cấu hình hoặc không đọc được database trường · 503 đã bấm Ngắt kết nối (bản giả)
   */
  async findGrades(owner: ProfileOwner): Promise<GradesResponse> {
    /* JUST FOR DEMO: START · dev-school-database-switch: đã bấm Ngắt kết nối thì báo lỗi. Bản thật: không có */
    this.assertSwitchedOn(GRADE_MESSAGES[503]);
    /* JUST FOR DEMO: END */
    const studentIds = await this.findMainStudentIds(owner);

    /* JUST FOR DEMO: START · dev-student-schedule: điểm sinh từ lịch học mẫu. Bản thật: đọc database trường theo MSSV */
    if (this.appConfig.usesDemoApi('dev-student-schedule')) return devGrades(studentIds);
    /* JUST FOR DEMO: END */

    return this.schoolDatabase.findGradesByStudentIds(studentIds);
  }

  /**
   * Lấy các học kỳ có lịch học (lịch học toàn trường), kèm học kỳ đang học.
   * @param today  'YYYY-MM-DD' giờ Việt Nam
   * @returns      theo SchoolTermsResponse
   * @throws       503 (bản thật) chưa cấu hình hoặc không đọc được database trường · 503 đã bấm Ngắt kết nối (bản giả)
   */
  async findSchoolTerms(today: string): Promise<SchoolTermsResponse> {
    /* JUST FOR DEMO: START · dev-school-database-switch + dev-student-schedule: Ngắt kết nối thì báo lỗi; học kỳ sinh từ mẫu. Bản thật: đọc database trường */
    this.assertSwitchedOn(SCHOOL_SCHEDULE_MESSAGES[503]);
    if (this.appConfig.usesDemoApi('dev-student-schedule')) return devSchoolTerms(today);
    /* JUST FOR DEMO: END */

    return this.schoolDatabase.findSchoolTerms(today);
  }

  /**
   * Lấy danh sách lớp của một học kỳ (lịch học toàn trường), mỗi lớp kèm các khung học.
   * @param term  học kỳ
   * @returns     lớp theo tên môn rồi mã lớp
   * @throws      503 (bản thật) chưa cấu hình hoặc không đọc được database trường · 503 đã bấm Ngắt kết nối (bản giả)
   */
  async findTermClasses(term: SchoolTerm): Promise<SchoolClass[]> {
    /* JUST FOR DEMO: START · dev-school-database-switch + dev-student-schedule: Ngắt kết nối thì báo lỗi; lớp sinh từ mẫu. Bản thật: đọc database trường */
    this.assertSwitchedOn(SCHOOL_SCHEDULE_MESSAGES[503]);
    if (this.appConfig.usesDemoApi('dev-student-schedule')) return devTermClasses(term);
    /* JUST FOR DEMO: END */

    return this.schoolDatabase.findTermClasses(term);
  }

  /**
   * Lấy các buổi học của một học kỳ trong một tháng (lịch học toàn trường, dạng Lịch).
   * @param query  học kỳ, tháng
   * @returns      buổi sớm trước
   * @throws       503 (bản thật) chưa cấu hình hoặc không đọc được database trường · 503 đã bấm Ngắt kết nối (bản giả)
   */
  async findMonthSessions(query: SchoolSessionsQuery): Promise<SchoolSession[]> {
    /* JUST FOR DEMO: START · dev-school-database-switch + dev-student-schedule: Ngắt kết nối thì báo lỗi; buổi sinh từ mẫu. Bản thật: đọc database trường */
    this.assertSwitchedOn(SCHOOL_SCHEDULE_MESSAGES[503]);
    if (this.appConfig.usesDemoApi('dev-student-schedule')) return devMonthSessions(query);
    /* JUST FOR DEMO: END */

    return this.schoolDatabase.findMonthSessions(query);
  }

  /**
   * Lấy số đã gom cho trang Thống kê (Quy mô, Tốt nghiệp, Học phí, bộ lọc), mọi Bậc, Hình thức. Chỉ có bản thật: bản giả của Thống kê (dev-stats) ở stats/.
   * @param currentYear  năm học đang học, vd '2026-2027'
   * @returns            theo SchoolStatsData
   * @throws             503 chưa cấu hình hoặc không đọc được database trường · 503 đã bấm Ngắt kết nối (bản giả)
   */
  findStatsData(currentYear: string): Promise<SchoolStatsData> {
    /* JUST FOR DEMO: START · dev-school-database-switch: Ngắt kết nối thì báo lỗi. Bản thật: không có */
    this.assertSwitchedOn(STATS_MESSAGES[503]);
    /* JUST FOR DEMO: END */
    return this.schoolDatabase.findStatsData(currentYear);
  }

  /**
   * Lấy số đã gom cho tab Học tập và đào tạo của trang Thống kê, mọi Bậc, Hình thức, đơn vị. Chỉ có bản thật: bản giả ở stats/dev-stats.
   * @param currentYear  năm học đang học, vd '2026-2027'
   * @returns            theo SchoolLearningData
   * @throws             503 chưa cấu hình hoặc không đọc được database trường · 503 đã bấm Ngắt kết nối (bản giả)
   */
  findLearningData(currentYear: string): Promise<SchoolLearningData> {
    /* JUST FOR DEMO: START · dev-school-database-switch: Ngắt kết nối thì báo lỗi. Bản thật: không có */
    this.assertSwitchedOn(STATS_MESSAGES[503]);
    /* JUST FOR DEMO: END */
    return this.schoolDatabase.findLearningData(currentYear);
  }

  /**
   * MSSV dùng để tra lịch học, lịch thi, điểm.
   * @param owner  người dùng
   * @returns      [MSSV chính]; không có hoặc đang dùng hồ sơ chung thì []
   * @throws       503 (bản thật) chưa cấu hình hoặc không đọc được database trường
   */
  private async findMainStudentIds(owner: ProfileOwner): Promise<string[]> {
    const mainStudentId = await this.findMainStudentId(owner);
    return mainStudentId ? [mainStudentId] : [];
  }

  /**
   * Lấy MSSV chính (MSSV đang dùng) của một người dùng.
   * @param owner  người dùng (id, email, MSSV đã chọn, hồ sơ chung)
   * @returns      như mainStudentId của findStudentsResponse; không có MSSV hoặc đang dùng hồ sơ chung thì null
   * @throws       503 (bản thật) chưa cấu hình hoặc không đọc được database trường
   */
  async findMainStudentId(owner: ProfileOwner): Promise<string | null> {
    return (await this.findStudentsResponse(owner)).mainStudentId;
  }

  /**
   * Lấy các MSSV kèm MSSV chính, theo hợp đồng StudentsResponse.
   * @param owner  người dùng (id, email, MSSV đã chọn, hồ sơ chung)
   * @returns      MSSV chính là MSSV đã chọn nếu còn trong danh sách, không thì MSSV đầu;
   *               không có MSSV hoặc đang dùng hồ sơ chung thì null
   */
  async findStudentsResponse(owner: ProfileOwner): Promise<StudentsResponse> {
    const students = await this.findStudents(owner);
    if (owner.usesCommonProfile) return { students, mainStudentId: null };
    const chosen = students.find((student) => student.studentId === owner.mainStudentId);
    return { students, mainStudentId: (chosen ?? students[0])?.studentId ?? null };
  }
}
