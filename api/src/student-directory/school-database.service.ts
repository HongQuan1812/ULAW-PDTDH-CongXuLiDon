/* Kết nối tới database trường (SQL Server), chỉ đọc. Một pool dùng chung, kết nối lần đầu khi cần, đóng khi tắt backend.
   Database trường chưa cấu hình, không tới được hoặc lỗi: trả 503, các trang khác vẫn chạy. */
import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import {
  EMPTY_GRADES,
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
  type SchoolDatabaseProblem,
  type SchoolSession,
  type SchoolSessionsQuery,
  type SchoolLearningData,
  type SchoolStatsData,
  type SchoolTerm,
  type SchoolTermsResponse,
  type StudentInfo,
} from '@ulaw/shared';
import sql from 'mssql';
import { ApiException } from '../common/api-exception';
import { AppConfig } from '../config/app-config';
import { buildExamsQuery, toExams, type SchoolExamRow } from './school-exams-query';
import { buildGradesQueries, toGrades, type SchoolOverallGpaRow, type SchoolSubjectGradeRow, type SchoolTermGpaRow } from './school-grades-query';
import { buildScheduleQuery, studentParameter, toClassSessions, type SchoolSessionRow } from './school-schedule-query';
import {
  TERM_PARAMETERS,
  buildMonthSessionsQuery,
  buildTermLecturersQuery,
  buildTermSlotsQuery,
  buildTermStudentClassesQuery,
  buildTermsQuery,
  monthRange,
  termsQueryParameters,
  toSchoolClasses,
  toSchoolSessions,
  toSchoolTerms,
  type SchoolClassLecturerRow,
  type SchoolClassStudentClassRow,
  type SchoolMonthSessionRow,
  type SchoolSlotRow,
  type SchoolTermRow,
} from './school-term-schedule-query';
import {
  DEBT_RESULT,
  STATS_PARAMETERS,
  buildDebtorsQuery,
  buildLevelsQuery,
  buildRegisteredQuery,
  buildStudentGroupsQuery,
  buildStudyTypesQuery,
  buildStudyingQuery,
  toSchoolStatsData,
  type SchoolMajorYearCountRow,
  type SchoolOptionRow,
  type SchoolStudentGroupRow,
  type SchoolYearCountRow,
} from './school-stats-query';
import {
  buildLearningClassesQuery,
  buildLearningGradesQuery,
  buildLearningSubjectsQuery,
  buildUnitsQuery,
  toSchoolLearningData,
  type SchoolLearningClassRow,
  type SchoolLearningGradeRow,
  type SchoolLearningSubjectRow,
} from './school-learning-query';
import { buildStudentsByEmailQuery, EMAIL_PARAMETER, SCHOOL_DATABASE_NAME, toStudentInfos, type SchoolStudentRow } from './school-students-query';

/** Chờ kết nối / chờ trả kết quả tối đa bao lâu, để trang không treo khi database trường chậm. */
const CONNECTION_TIMEOUT_MS = 5000;
const REQUEST_TIMEOUT_MS = 10000;

/** Câu SELECT dựng một lần, chỉ phụ thuộc school-database.json. */
const STUDENTS_BY_EMAIL_QUERY = buildStudentsByEmailQuery();
const TERMS_QUERY = buildTermsQuery();
const TERM_SLOTS_QUERY = buildTermSlotsQuery();
const MONTH_SESSIONS_QUERY = buildMonthSessionsQuery();
const TERM_LECTURERS_QUERY = buildTermLecturersQuery();
const TERM_STUDENT_CLASSES_QUERY = buildTermStudentClassesQuery();
const STATS_QUERIES = {
  levels: buildLevelsQuery(),
  studyTypes: buildStudyTypesQuery(),
  studentGroups: buildStudentGroupsQuery(),
  studying: buildStudyingQuery(),
  registered: buildRegisteredQuery(),
  debtors: buildDebtorsQuery(),
};
const LEARNING_QUERIES = {
  units: buildUnitsQuery(),
  classes: buildLearningClassesQuery(),
  grades: buildLearningGradesQuery(),
  subjects: buildLearningSubjectsQuery(),
};

/** Kết quả thử kết nối database trường. */
export interface SchoolDatabaseConnectionCheck {
  connected: boolean;
  /** thời gian thử, mili giây; null khi chưa kết nối được */
  latencyMs: number | null;
  /** vì sao chưa kết nối được; null khi đã kết nối */
  problem: SchoolDatabaseProblem | null;
}

/**
 * Xếp lỗi của mssql vào một lí do để hiện cho Admin.
 * @param error  lỗi bắt được khi kết nối / truy vấn
 * @returns      'loginFailed' sai tài khoản, mật khẩu · 'unreachable' không tới được máy chủ, hết thời gian chờ · 'error' lỗi khác
 */
export function problemOf(error: unknown): SchoolDatabaseProblem {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 'ELOGIN') return 'loginFailed';
  if (code === 'ESOCKET' || code === 'ETIMEOUT' || code === 'EINSTLOOKUP' || code === 'ECONNCLOSED') return 'unreachable';
  return 'error';
}

@Injectable()
export class SchoolDatabaseService implements OnModuleDestroy {
  private readonly logger = new Logger(SchoolDatabaseService.name);
  /** Pool đang kết nối hoặc đã kết nối; null khi chưa kết nối hoặc lần trước lỗi (lần sau kết nối lại). */
  private connectingPool: Promise<sql.ConnectionPool> | null = null;

  /** @param appConfig  cấu hình, lấy địa chỉ và tài khoản database trường */
  constructor(private readonly appConfig: AppConfig) {}

  /**
   * Tìm các MSSV có email trường này.
   * @param email  email đăng nhập, vd '2253801011001@email.hcmulaw.edu.vn'
   * @returns      các MSSV, MSSV trùng phần trước @ đứng đầu; email không có trong database trường thì []
   * @throws       503 chưa cấu hình SCHOOL_DB_HOST, hoặc database trường không tới được / lỗi
   */
  async findStudentsByEmail(email: string): Promise<StudentInfo[]> {
    // Email là tham số (không nối vào câu SQL); kiểu VarChar cho khớp kiểu cột, SQL Server khỏi đổi kiểu từng dòng
    return this.read(STUDENTS_MESSAGES[503], async (pool) => {
      const queryResult = await pool.request().input(EMAIL_PARAMETER, sql.VarChar(sql.MAX), email).query<SchoolStudentRow>(STUDENTS_BY_EMAIL_QUERY);
      return toStudentInfos(queryResult.recordset, email);
    });
  }

  /**
   * Đọc lịch học, mọi học kỳ, của các MSSV.
   * @param studentIds  các MSSV của một người
   * @returns           các buổi học, sớm trước; không có MSSV nào thì [] (không hỏi database trường)
   * @throws            503 chưa cấu hình SCHOOL_DB_HOST, hoặc database trường không tới được / lỗi
   */
  async findScheduleByStudentIds(studentIds: readonly string[]): Promise<ClassSession[]> {
    if (!studentIds.length) return [];

    // Mỗi MSSV một tham số (không nối vào câu SQL)
    return this.read(SCHEDULE_MESSAGES[503], async (pool) => {
      const request = pool.request();
      studentIds.forEach((studentId, index) => request.input(studentParameter(index), sql.VarChar(sql.MAX), studentId));
      const queryResult = await request.query<SchoolSessionRow>(buildScheduleQuery(studentIds.length));
      return toClassSessions(queryResult.recordset);
    });
  }

  /**
   * Đọc lịch thi, mọi học kỳ, của các MSSV: chỉ ca thi trường đánh dấu đang dùng.
   * @param studentIds  các MSSV của một người
   * @returns           các ca thi, sớm trước; không có MSSV nào thì [] (không hỏi database trường)
   * @throws            503 chưa cấu hình SCHOOL_DB_HOST, hoặc database trường không tới được / lỗi
   */
  async findExamsByStudentIds(studentIds: readonly string[]): Promise<Exam[]> {
    if (!studentIds.length) return [];

    // Mỗi MSSV một tham số (không nối vào câu SQL)
    return this.read(EXAM_MESSAGES[503], async (pool) => {
      const request = pool.request();
      studentIds.forEach((studentId, index) => request.input(studentParameter(index), sql.VarChar(sql.MAX), studentId));
      const queryResult = await request.query<SchoolExamRow>(buildExamsQuery(studentIds.length));
      return toExams(queryResult.recordset);
    });
  }

  /**
   * Đọc điểm của các MSSV: điểm từng môn, GPA tích lũy, GPA từng học kỳ (ba câu chạy song song).
   * @param studentIds  các MSSV của một người
   * @returns           theo GradesResponse; không có MSSV nào thì rỗng (không hỏi database trường)
   * @throws            503 chưa cấu hình SCHOOL_DB_HOST, hoặc database trường không tới được / lỗi
   */
  async findGradesByStudentIds(studentIds: readonly string[]): Promise<GradesResponse> {
    if (!studentIds.length) return EMPTY_GRADES;

    // Mỗi câu một request, mỗi MSSV một tham số (không nối vào câu SQL)
    const queries = buildGradesQueries(studentIds.length);
    return this.read(GRADE_MESSAGES[503], async (pool) => {
      const requestWithStudents = () => {
        const request = pool.request();
        studentIds.forEach((studentId, index) => request.input(studentParameter(index), sql.VarChar(sql.MAX), studentId));
        return request;
      };
      const [subjects, overall, terms] = await Promise.all([
        requestWithStudents().query<SchoolSubjectGradeRow>(queries.subjects),
        requestWithStudents().query<SchoolOverallGpaRow>(queries.overall),
        requestWithStudents().query<SchoolTermGpaRow>(queries.terms),
      ]);
      return toGrades(subjects.recordset, overall.recordset, terms.recordset);
    });
  }

  /**
   * Đọc các học kỳ có lịch học (lịch học toàn trường), kèm học kỳ đang học.
   * @param today  'YYYY-MM-DD' giờ Việt Nam
   * @returns      theo SchoolTermsResponse
   * @throws       503 chưa cấu hình SCHOOL_DB_HOST, hoặc database trường không tới được / lỗi
   */
  async findSchoolTerms(today: string): Promise<SchoolTermsResponse> {
    // Ngày gửi kiểu Date (không gửi chữ 'YYYY-MM-DD': SQL Server đọc chữ ngày theo cài đặt ngôn ngữ)
    const parameters = termsQueryParameters(today);
    return this.read(SCHOOL_SCHEDULE_MESSAGES[503], async (pool) => {
      const queryResult = await pool
        .request()
        .input(TERM_PARAMETERS.fromSchoolYear, sql.VarChar(sql.MAX), parameters.fromSchoolYear)
        .input(TERM_PARAMETERS.nearFrom, sql.Date, new Date(`${parameters.nearFrom}T00:00:00Z`))
        .input(TERM_PARAMETERS.nearTo, sql.Date, new Date(`${parameters.nearTo}T00:00:00Z`))
        .query<SchoolTermRow>(TERMS_QUERY);
      return toSchoolTerms(queryResult.recordset, today);
    });
  }

  /**
   * Đọc danh sách lớp của một học kỳ (lịch học toàn trường): khung học (GROUP BY), giảng viên, lớp sinh hoạt (ba câu chạy song song).
   * @param term  học kỳ
   * @returns     các lớp học phần có lịch, theo tên môn rồi mã lớp
   * @throws      503 chưa cấu hình SCHOOL_DB_HOST, hoặc database trường không tới được / lỗi
   */
  async findTermClasses(term: SchoolTerm): Promise<SchoolClass[]> {
    return this.read(SCHOOL_SCHEDULE_MESSAGES[503], async (pool) => {
      const [slots, lecturers, studentClasses] = await Promise.all([
        this.termRequest(pool, term).query<SchoolSlotRow>(TERM_SLOTS_QUERY),
        this.termRequest(pool, term).query<SchoolClassLecturerRow>(TERM_LECTURERS_QUERY),
        this.termRequest(pool, term).query<SchoolClassStudentClassRow>(TERM_STUDENT_CLASSES_QUERY),
      ]);
      return toSchoolClasses(slots.recordset, lecturers.recordset, studentClasses.recordset);
    });
  }

  /**
   * Đọc các buổi học của một học kỳ trong một tháng (lịch học toàn trường, dạng Lịch).
   * @param query  học kỳ, tháng
   * @returns      các buổi học, sớm trước
   * @throws       503 chưa cấu hình SCHOOL_DB_HOST, hoặc database trường không tới được / lỗi
   */
  async findMonthSessions(query: SchoolSessionsQuery): Promise<SchoolSession[]> {
    const { monthStart, monthEnd } = monthRange(query.month);
    return this.read(SCHOOL_SCHEDULE_MESSAGES[503], async (pool) => {
      const queryResult = await this.termRequest(pool, query)
        .input(TERM_PARAMETERS.monthStart, sql.Date, new Date(`${monthStart}T00:00:00Z`))
        .input(TERM_PARAMETERS.monthEnd, sql.Date, new Date(`${monthEnd}T00:00:00Z`))
        .query<SchoolMonthSessionRow>(MONTH_SESSIONS_QUERY);
      return toSchoolSessions(queryResult.recordset);
    });
  }

  /**
   * Đọc số đã gom cho trang Thống kê (Quy mô, Tốt nghiệp, Học phí, bộ lọc), mọi Bậc, Hình thức (sáu câu chạy song song).
   * @param currentYear  năm học đang học, vd '2026-2027': chỉ đọc trạng thái, đăng ký, nợ học phí tới năm này
   * @returns            theo SchoolStatsData
   * @throws             503 chưa cấu hình SCHOOL_DB_HOST, hoặc database trường không tới được / lỗi
   */
  async findStatsData(currentYear: string): Promise<SchoolStatsData> {
    return this.read(STATS_MESSAGES[503], async (pool) => {
      const yearRequest = () => pool.request().input(STATS_PARAMETERS.currentYear, sql.VarChar(sql.MAX), currentYear);
      const [levels, studyTypes, studentGroups, studying, registered, debtors] = await Promise.all([
        pool.request().query<SchoolOptionRow>(STATS_QUERIES.levels),
        pool.request().query<SchoolOptionRow>(STATS_QUERIES.studyTypes),
        yearRequest().query<SchoolStudentGroupRow>(STATS_QUERIES.studentGroups),
        yearRequest().query<SchoolMajorYearCountRow>(STATS_QUERIES.studying),
        yearRequest().query<SchoolMajorYearCountRow>(STATS_QUERIES.registered),
        yearRequest().input(STATS_PARAMETERS.debtResult, sql.NVarChar(sql.MAX), DEBT_RESULT).query<SchoolYearCountRow>(STATS_QUERIES.debtors),
      ]);
      return toSchoolStatsData({
        levels: levels.recordset,
        studyTypes: studyTypes.recordset,
        studentGroups: studentGroups.recordset,
        studying: studying.recordset,
        registered: registered.recordset,
        debtors: debtors.recordset,
      });
    });
  }

  /**
   * Đọc số đã gom cho tab Học tập và đào tạo của trang Thống kê, mọi Bậc, Hình thức, đơn vị (bốn câu chạy song song).
   * @param currentYear  năm học đang học, vd '2026-2027': chỉ đọc đăng ký, điểm tới năm này
   * @returns            theo SchoolLearningData
   * @throws             503 chưa cấu hình SCHOOL_DB_HOST, hoặc database trường không tới được / lỗi
   */
  async findLearningData(currentYear: string): Promise<SchoolLearningData> {
    return this.read(STATS_MESSAGES[503], async (pool) => {
      const yearRequest = () => pool.request().input(STATS_PARAMETERS.currentYear, sql.VarChar(sql.MAX), currentYear);
      const [units, classes, grades, subjects] = await Promise.all([
        pool.request().query<SchoolOptionRow>(LEARNING_QUERIES.units),
        yearRequest().query<SchoolLearningClassRow>(LEARNING_QUERIES.classes),
        yearRequest().query<SchoolLearningGradeRow>(LEARNING_QUERIES.grades),
        yearRequest().query<SchoolLearningSubjectRow>(LEARNING_QUERIES.subjects),
      ]);
      return toSchoolLearningData({ units: units.recordset, classes: classes.recordset, grades: grades.recordset, subjects: subjects.recordset });
    });
  }

  /**
   * Tạo request có sẵn tham số năm học, học kỳ (không nối vào câu SQL).
   * @param pool  pool đã kết nối
   * @param term  học kỳ
   * @returns     request
   */
  private termRequest(pool: sql.ConnectionPool, term: SchoolTerm): sql.Request {
    return pool.request().input(TERM_PARAMETERS.schoolYear, sql.VarChar(sql.MAX), term.schoolYear).input(TERM_PARAMETERS.term, sql.VarChar(sql.MAX), term.term);
  }

  /**
   * Đọc database trường; lỗi kết nối / truy vấn thì ghi log và báo 503 với câu cho người dùng.
   * @param unavailableMessage  câu báo khi không đọc được, vd STUDENTS_MESSAGES[503]
   * @param readRows            hàm đọc bằng pool đã kết nối
   * @returns                   kết quả của readRows
   * @throws                    503 chưa cấu hình SCHOOL_DB_HOST, hoặc database trường không tới được / lỗi
   */
  private async read<Result>(unavailableMessage: string, readRows: (pool: sql.ConnectionPool) => Promise<Result>): Promise<Result> {
    try {
      return await readRows(await this.pool(unavailableMessage));
    } catch (error) {
      if (error instanceof ApiException) throw error;
      this.logger.error(`Không đọc được database trường: ${error instanceof Error ? error.message : String(error)}`);
      throw new ApiException(503, unavailableMessage);
    }
  }

  /**
   * Thử kết nối và chạy một câu truy vấn nhỏ (SELECT 1), cho trang Nguồn dữ liệu. Không báo lỗi ra ngoài.
   * @returns  đã kết nối được chưa, mất bao lâu (mili giây), vì sao chưa kết nối được
   */
  async checkConnection(): Promise<SchoolDatabaseConnectionCheck> {
    if (!this.appConfig.schoolDatabase) return { connected: false, latencyMs: null, problem: 'notConfigured' };

    // Tính cả thời gian kết nối lần đầu (nếu pool chưa có)
    const startedAt = Date.now();
    try {
      const pool = await this.pool();
      await pool.request().query('SELECT 1 AS ok');
      return { connected: true, latencyMs: Date.now() - startedAt, problem: null };
    } catch (error) {
      this.logger.warn(`Thử kết nối database trường không được: ${error instanceof Error ? error.message : String(error)}`);
      return { connected: false, latencyMs: null, problem: problemOf(error) };
    }
  }

  /**
   * Lấy pool dùng chung, kết nối lần đầu khi cần. Kết nối lỗi thì bỏ pool đó, lần gọi sau thử lại.
   * @param unavailableMessage  câu báo 503 khi chưa cấu hình (mặc định câu của thông tin sinh viên)
   * @returns                    pool đã kết nối
   * @throws                     503 chưa cấu hình SCHOOL_DB_HOST · lỗi của mssql khi không kết nối được
   */
  private pool(unavailableMessage: string = STUDENTS_MESSAGES[503]): Promise<sql.ConnectionPool> {
    // Chưa cấu hình: ghi rõ vào log cho người quản trị, người dùng chỉ thấy câu thông báo chung
    const config = this.appConfig.schoolDatabase;
    if (!config) {
      this.logger.error('Chưa cấu hình database trường (SCHOOL_DB_HOST trống trong .env.dev / .env.prod).');
      throw new ApiException(503, unavailableMessage);
    }

    // Kết nối một lần, các request sau dùng lại; lỗi thì xóa để lần sau kết nối lại
    this.connectingPool ??= new sql.ConnectionPool({
      server: config.host,
      port: config.port,
      user: config.user,
      password: config.password,
      database: SCHOOL_DATABASE_NAME,
      connectionTimeout: CONNECTION_TIMEOUT_MS,
      requestTimeout: REQUEST_TIMEOUT_MS,
      pool: { max: 5, min: 0, idleTimeoutMillis: 60000 },
      // Mã hóa đường truyền; máy chủ trường dùng chứng chỉ tự kí trong LAN nên tin chứng chỉ của máy chủ
      options: { encrypt: true, trustServerCertificate: true },
    })
      .connect()
      .catch((error: unknown) => {
        this.connectingPool = null;
        throw error;
      });
    return this.connectingPool;
  }

  /** Đóng kết nối khi backend tắt. */
  async onModuleDestroy(): Promise<void> {
    const pool = await this.connectingPool?.catch(() => null);
    await pool?.close();
  }
}
