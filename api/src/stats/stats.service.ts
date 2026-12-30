/* Số liệu trang Thống kê.
   - Đơn từ: bản thật, tính từ đơn của cổng (shared/business-rules/stats--forms.ts).
   - Bộ lọc, Quy mô (cả chi tiết một ngành), Tốt nghiệp, Học phí: bản thật, đọc database trường một lần cho mọi Bậc, Hình thức rồi giữ STATS_CACHE_MINUTES phút trong bộ nhớ backend,
     lọc theo lựa chọn bằng shared/business-rules/stats--school.ts.
   - Học tập: bản thật, đọc database trường như trên (số riêng, giữ cùng thời gian), tính bằng shared/business-rules/stats--learning.ts. */
import { Injectable } from '@nestjs/common';
import {
  STATS_CACHE_MINUTES,
  STATS_MESSAGES,
  feesStatsTab,
  formsStatsTab,
  graduationStats,
  learningStatsTab,
  learningUnitStatsTab,
  mainVersionOf,
  scaleMajorStatsTab,
  scaleStatsTab,
  schoolStatsFilters,
  schoolYearOf,
  toVietnamTime,
  vietnamNow,
  type FormType,
  type SchoolLearningData,
  type SchoolStatsData,
  type StatsFiltersResponse,
  type StatsForm,
  type StatsGraduationQuery,
  type StatsGraduationResponse,
  type StatsMajorQuery,
  type StatsQuery,
  type StatsTabResponse,
  type StatsYearTab,
} from '@ulaw/shared';
import { ExpiringCache } from '../common/expiring-cache';
import { PrismaService } from '../common/prisma.service';
import { AppConfig } from '../config/app-config';
import { HolidaysService } from '../holidays/holidays.service';
import { StudentDirectoryService } from '../student-directory/student-directory.service';
import { devStatsFilters, devStatsGraduation, devStatsLearningUnit, devStatsScaleMajor, devStatsTab } from './dev-stats';

@Injectable()
export class StatsService {
  /** Số đã gom từ database trường, theo năm học đang học (sang năm học mới thì đọc lại) */
  private readonly cache = new ExpiringCache(STATS_CACHE_MINUTES);

  /**
   * @param appConfig         chọn bản giả hay bản thật
   * @param prisma            đọc đơn của cổng
   * @param holidays          ngày nghỉ, để tính hạn xử lí
   * @param studentDirectory  đọc số đã gom từ database trường
   */
  constructor(
    private readonly appConfig: AppConfig,
    private readonly prisma: PrismaService,
    private readonly holidays: HolidaysService,
    private readonly studentDirectory: StudentDirectoryService,
  ) {}

  /**
   * Bậc, Hình thức, Năm học để chọn ở đầu trang.
   * @returns  danh sách và lựa chọn mặc định
   * @throws   503 không đọc được database trường
   */
  async findFilters(): Promise<StatsFiltersResponse> {
    /* JUST FOR DEMO: START · dev-stats: bộ lọc giả. Bản thật: đọc psc_GraduateLevels, psc_StudyTypes, khóa nhập học của database trường */
    if (this.appConfig.usesDemoApi('dev-stats')) return devStatsFilters();
    /* JUST FOR DEMO: END */
    const today = vietnamNow().slice(0, 10);
    return schoolStatsFilters(await this.schoolStatsData(today), today);
  }

  /**
   * Thẻ chỉ số và khối biểu đồ của một tab.
   * @param tab    tab theo năm học
   * @param query  Bậc, Hình thức, năm học (Đơn từ chỉ dùng năm học)
   * @returns      số liệu của tab
   * @throws       503 không đọc được database trường
   */
  async findTab(tab: StatsYearTab, query: StatsQuery): Promise<StatsTabResponse> {
    if (tab === 'forms') return this.findFormsTab(query.year);
    /* JUST FOR DEMO: START · dev-stats: số liệu giả. Bản thật: database trường (Quy mô, Học tập, Học phí) */
    if (this.appConfig.usesDemoApi('dev-stats')) return devStatsTab(tab, query);
    /* JUST FOR DEMO: END */
    if (tab === 'learning') return learningStatsTab(await this.schoolLearningData(), query);
    const schoolStats = await this.schoolStatsData(vietnamNow().slice(0, 10));
    return tab === 'scale' ? scaleStatsTab(schoolStats, query) : feesStatsTab(schoolStats, query);
  }

  /**
   * Tab Học tập và đào tạo của một đơn vị phụ trách học phần.
   * @param unit   mã đơn vị
   * @param query  Bậc, Hình thức, năm học
   * @returns      bốn thẻ, vành khuyên Học phần được đăng ký nhiều nhất
   * @throws       503 không đọc được database trường
   */
  async findLearningUnit(unit: string, query: StatsQuery): Promise<StatsTabResponse> {
    /* JUST FOR DEMO: START · dev-stats: số liệu giả. Bản thật: database trường */
    if (this.appConfig.usesDemoApi('dev-stats')) return devStatsLearningUnit(unit, query);
    /* JUST FOR DEMO: END */
    return learningUnitStatsTab(await this.schoolLearningData(), query, unit);
  }

  /**
   * Tab Quy mô của một ngành.
   * @param query  Bậc, Hình thức, năm học, tên ngành
   * @returns      sáu thẻ chỉ đếm SV ngành đó
   * @throws       503 không đọc được database trường
   */
  async findScaleMajor(query: StatsMajorQuery): Promise<StatsTabResponse> {
    /* JUST FOR DEMO: START · dev-stats: số liệu giả. Bản thật: database trường */
    if (this.appConfig.usesDemoApi('dev-stats')) return devStatsScaleMajor(query);
    /* JUST FOR DEMO: END */
    return scaleMajorStatsTab(await this.schoolStatsData(vietnamNow().slice(0, 10)), query, query.major);
  }

  /**
   * Tab Tốt nghiệp: mỗi năm nhập học một cột.
   * @param query  Bậc, Hình thức
   * @returns      các khóa, năm học đang học
   * @throws       503 không đọc được database trường
   */
  async findGraduation(query: StatsGraduationQuery): Promise<StatsGraduationResponse> {
    const today = vietnamNow().slice(0, 10);
    /* JUST FOR DEMO: START · dev-stats: khóa giả. Bản thật: database trường */
    if (this.appConfig.usesDemoApi('dev-stats')) return devStatsGraduation(query, today);
    /* JUST FOR DEMO: END */
    return graduationStats(await this.schoolStatsData(today), query, today);
  }

  /**
   * Số đã gom từ database trường cho mọi Bậc, Hình thức; giữ STATS_CACHE_MINUTES phút, nhiều người xem cùng lúc thì đọc một lần.
   * @param today  'YYYY-MM-DD' giờ Việt Nam
   * @returns      theo SchoolStatsData
   * @throws       503 không đọc được database trường
   */
  private schoolStatsData(today: string): Promise<SchoolStatsData> {
    /* JUST FOR DEMO: START · dev-school-database-switch: đã bấm Ngắt kết nối thì báo lỗi cả khi đang giữ kết quả. Bản thật: không có */
    this.studentDirectory.assertSwitchedOn(STATS_MESSAGES[503]);
    /* JUST FOR DEMO: END */
    const currentYear = schoolYearOf(today);
    return this.cache.get(`school:${currentYear}`, () => this.studentDirectory.findStatsData(currentYear));
  }

  /**
   * Số đã gom từ database trường cho tab Học tập, mọi Bậc, Hình thức, đơn vị; giữ STATS_CACHE_MINUTES phút như schoolStatsData.
   * @returns  theo SchoolLearningData
   * @throws   503 không đọc được database trường
   */
  private schoolLearningData(): Promise<SchoolLearningData> {
    /* JUST FOR DEMO: START · dev-school-database-switch: đã bấm Ngắt kết nối thì báo lỗi cả khi đang giữ kết quả. Bản thật: không có */
    this.studentDirectory.assertSwitchedOn(STATS_MESSAGES[503]);
    /* JUST FOR DEMO: END */
    const currentYear = schoolYearOf(vietnamNow().slice(0, 10));
    return this.cache.get(`learning:${currentYear}`, () => this.studentDirectory.findLearningData(currentYear));
  }

  /**
   * Tab Đơn từ: đọc mọi đơn kèm lịch sử, tên loại đơn, ngày nghỉ rồi tính (formsStatsTab).
   * @param year  năm học đang chọn
   * @returns     bốn thẻ, vành khuyên Theo loại đơn, thanh Theo tình trạng hạn
   */
  private async findFormsTab(year: string): Promise<StatsTabResponse> {
    const [forms, formTypes, holidayDates] = await Promise.all([
      this.prisma.form.findMany({
        select: {
          submittedAt: true,
          formTypeId: true,
          formTypeSnapshot: true,
          events: { select: { action: true, at: true, status: true }, orderBy: [{ at: 'asc' }, { id: 'asc' }] },
        },
      }),
      this.prisma.formType.findMany({ select: { id: true, versions: { select: { version: true, status: true, name: true } } } }),
      this.holidays.holidayDates(),
    ]);

    // Hạn xử lí lấy theo bản chụp loại đơn lúc nộp, như Quản lí đơn; đơn nộp trước khi có hạn xử lí thì không giới hạn
    const statsForms: StatsForm[] = forms.map((form) => ({
      submittedAt: toVietnamTime(form.submittedAt),
      formTypeId: form.formTypeId,
      maxDays: (form.formTypeSnapshot as unknown as Partial<FormType>).maxProcessingDays ?? null,
      history: form.events.map((event) => ({ action: event.action, at: toVietnamTime(event.at), status: event.status })),
    }));
    const formTypeNames = new Map(formTypes.filter(({ versions }) => versions.length > 0).map(({ id, versions }) => [id, mainVersionOf(versions).name]));
    return formsStatsTab(statsForms, formTypeNames, year, toVietnamTime(new Date()), holidayDates);
  }
}
