/* HỢP ĐỒNG nhóm API Thống kê: đường dẫn, dữ liệu nhận, câu thông báo.
   Số liệu theo năm học (không chọn học kỳ), lọc theo Bậc và Hình thức đào tạo; cần quyền viewStats (Người quản lí, Admin).
   Mỗi tab trả về các thẻ chỉ số (số của năm đang chọn và các năm liền trước) và các khối biểu đồ.
   Frontend vẽ chung một kiểu cho mọi tab nên máy chủ chỉ gửi dữ liệu, không gửi cách vẽ. Frontend và backend cùng theo file này. */
import { z } from 'zod';
import { DEADLINE_STATES } from '../aux-schema/forms--deadlines';

/* ---------- Đường dẫn (phần sau /api) ---------- */

export const STATS_ENDPOINTS = {
  /** GET → StatsFiltersResponse: các Bậc, Hình thức, Năm học để chọn. 401 · 403 thiếu quyền viewStats · 503 database trường lỗi */
  filters: '/stats/filters',
  /** GET ?level=&studyType=&year= → StatsTabResponse: thẻ chỉ số và khối biểu đồ của một tab.
      401 · 403 thiếu quyền viewStats · 404 tab không có · 422 tham số sai · 503 database trường lỗi */
  tab: '/stats/tabs/:tab',
  /** GET ?level=&studyType= → StatsGraduationResponse: tab Tốt nghiệp, mỗi năm nhập học một cột.
      401 · 403 thiếu quyền viewStats · 422 tham số sai · 503 database trường lỗi */
  graduation: '/stats/graduation',
  /** GET ?level=&studyType=&year= → StatsTabResponse: tab Học tập và đào tạo của một đơn vị phụ trách học phần (bấm đơn vị ở vành khuyên).
      401 · 403 thiếu quyền viewStats · 422 tham số sai · 503 database trường lỗi */
  learningUnit: '/stats/learning/units/:unit',
  /** GET ?level=&studyType=&year=&major= → StatsTabResponse: tab Quy mô của một ngành (bấm ngành ở bảng Theo ngành).
      401 · 403 thiếu quyền viewStats · 422 tham số sai · 503 database trường lỗi */
  scaleMajor: '/stats/scale/major',
} as const;

/** Máy chủ giữ số đọc từ database trường bao lâu (phút): trường sửa dữ liệu thì trễ tối đa chừng này mới thấy. */
export const STATS_CACHE_MINUTES = 10;

/** Thẻ chỉ số hiện số của năm đang chọn và chừng này năm (tính cả năm đang chọn). */
export const STATS_HISTORY_YEARS = 5;

/** Các tab của trang Thống kê, theo thứ tự hiện. */
export const STATS_TABS = ['scale', 'graduation', 'learning', 'fees', 'forms'] as const;
export type StatsTab = (typeof STATS_TABS)[number];

/** Tên tab. */
export const STATS_TAB_LABEL: Record<StatsTab, string> = {
  scale: 'Quy mô',
  graduation: 'Tốt nghiệp',
  learning: 'Học tập và đào tạo',
  fees: 'Học phí',
  forms: 'Đơn từ',
};

/** Các tab gồm thẻ chỉ số, khối biểu đồ theo năm học (GET /stats/tabs/:tab). Tốt nghiệp theo năm nhập học nên có API riêng (GET /stats/graduation). */
export const STATS_YEAR_TABS = ['scale', 'learning', 'fees', 'forms'] as const satisfies readonly StatsTab[];
export type StatsYearTab = (typeof STATS_YEAR_TABS)[number];

/* ---------- Dữ liệu ---------- */

/** Năm học, vd '2025-2026'. */
export const SchoolYearSchema = z.string().regex(/^\d{4}-\d{4}$/, 'Năm học không đúng dạng.');

/** Một lựa chọn của ô chọn Bậc / Hình thức: mã của trường và tên hiện. */
export const StatsOptionSchema = z.object({
  /** mã của database trường, vd 'DH', 'CQ' */
  id: z.string(),
  /** tên hiện, vd 'Đại học', 'Chính quy' */
  name: z.string(),
});
export type StatsOption = z.infer<typeof StatsOptionSchema>;

/** Body trả về từ GET /stats/filters. */
export const StatsFiltersResponseSchema = z.object({
  /** các Bậc đào tạo */
  levels: z.array(StatsOptionSchema),
  /** các Hình thức đào tạo (danh sách của trường); "Tất cả hình thức" do frontend thêm, mã '' */
  studyTypes: z.array(StatsOptionSchema),
  /** các năm học có số liệu, mới trước */
  years: z.array(SchoolYearSchema),
  /** chọn sẵn khi mở trang */
  defaultLevel: z.string(),
  defaultStudyType: z.string(),
  /** năm học đang học (năm học tính từ 01/8) */
  defaultYear: SchoolYearSchema,
});
export type StatsFiltersResponse = z.infer<typeof StatsFiltersResponseSchema>;

/** Tham số của GET /stats/tabs/:tab. */
export const StatsQuerySchema = z.object({
  /** mã Bậc, vd 'DH' */
  level: z.string().regex(/^[A-Za-z0-9_]{1,20}$/, 'Bậc không đúng dạng.'),
  /** mã Hình thức, vd 'CQ'; '' = tất cả hình thức */
  studyType: z.string().regex(/^[A-Za-z0-9_]{0,20}$/, 'Hình thức không đúng dạng.'),
  year: SchoolYearSchema,
});
export type StatsQuery = z.infer<typeof StatsQuerySchema>;

/** Mã đơn vị phụ trách học phần (psc_Departments), vd 'BMLDS', '08.2', 'BM.TTHCM_LSDCSVN'. */
export const StatsUnitIdSchema = z.string().regex(/^[\w.-]{1,40}$/, 'Đơn vị không đúng dạng.');

/** Tên ngành (gom theo tên vì nhiều mã ngành trùng tên), vd 'Luật', 'Luật (CLC)'. */
export const StatsMajorSchema = z.string().trim().min(1, 'Thiếu ngành.').max(200, 'Tên ngành quá dài.');

/** Tham số của GET /stats/scale/major. */
export const StatsMajorQuerySchema = StatsQuerySchema.extend({ major: StatsMajorSchema });
export type StatsMajorQuery = z.infer<typeof StatsMajorQuerySchema>;

/** Tham số của GET /stats/graduation: tab Tốt nghiệp theo năm nhập học nên không chọn năm học. */
export const StatsGraduationQuerySchema = StatsQuerySchema.pick({ level: true, studyType: true });
export type StatsGraduationQuery = z.infer<typeof StatsGraduationQuerySchema>;

/** Cách ghi số của thẻ: đếm (1.234) · phần trăm (12,3%) · số thập phân (52,4) · số ngày (4,2 ngày). */
export const STAT_FORMATS = ['count', 'percent', 'decimal', 'days'] as const;
export type StatFormat = (typeof STAT_FORMATS)[number];

/** Số tăng là tốt hay xấu, để tô màu câu so với năm trước: higher: tăng xanh, giảm đỏ · lower: tăng đỏ, giảm xanh · neither: xám (không tốt không xấu). */
export const STAT_BETTER = ['higher', 'lower', 'neither'] as const;
export type StatBetter = (typeof STAT_BETTER)[number];

/** Số của một năm học. */
export const StatYearValueSchema = z.object({
  year: SchoolYearSchema,
  /** null = năm này không có số liệu */
  value: z.number().nullable(),
});
export type StatYearValue = z.infer<typeof StatYearValueSchema>;

/** Một thẻ chỉ số. */
export const StatCardSchema = z.object({
  /** khóa riêng trong tab, vd 'enrolled' */
  key: z.string(),
  /** tên đầy đủ, vd 'Sinh viên nhập học' */
  title: z.string(),
  /** dòng cách tính dưới cùng thẻ */
  note: z.string(),
  format: z.enum(STAT_FORMATS),
  better: z.enum(STAT_BETTER),
  /** số các năm, cũ trước, năm cuối là năm đang chọn; năm trước khi có dữ liệu thì không có trong danh sách (tối đa STATS_HISTORY_YEARS) */
  history: z.array(StatYearValueSchema),
  /** câu hiện thay số khi năm đang chọn không có số liệu; bỏ trống = "Chưa có số liệu" */
  missingText: z.string().optional(),
});
export type StatCard = z.infer<typeof StatCardSchema>;
/** Phần cố định của một thẻ (không đổi theo năm): khóa, tên, cách tính, cách ghi số, số tăng là tốt hay xấu. */
export type StatCardDefinition = Pick<StatCard, 'key' | 'title' | 'note' | 'format' | 'better'>;

/** Một phần của vành khuyên. */
export const StatDonutItemSchema = z.object({
  /** khóa riêng, vd mã đơn vị */
  key: z.string(),
  name: z.string(),
  count: z.number().int().nonnegative(),
});
export type StatDonutItem = z.infer<typeof StatDonutItemSchema>;

/** Khối vành khuyên: các phần nhiều nhất có màu riêng, còn lại gộp "Khác". */
export const StatDonutBlockSchema = z.object({
  kind: z.literal('donut'),
  key: z.string(),
  /** tên khối, vd 'Theo loại đơn' */
  title: z.string(),
  /** chữ dưới tổng ở giữa và sau số ở chú thích, vd 'đơn', 'lượt' */
  unit: z.string(),
  /** tên một phần, ghi ở "Khác (n …)", vd 'loại đơn', 'đơn vị' */
  itemNoun: z.string(),
  /** số phần nhiều nhất có màu riêng */
  coloredCount: z.number().int().positive(),
  /** khóa các phần theo thứ tự màu, để cùng một phần cùng màu với khối khác (vd đơn vị ở vành Rớt theo màu ở vành Đăng ký); bỏ trống = theo số, nhiều trước */
  colorKeys: z.array(z.string()).optional(),
  /** bấm một phần thì mở chi tiết của phần đó (đơn vị phụ trách ở tab Học tập) */
  opensUnit: z.boolean().optional(),
  /** các phần, nhiều trước */
  items: z.array(StatDonutItemSchema),
});
export type StatDonutBlock = z.infer<typeof StatDonutBlockSchema>;

/** Khối thanh ngang Theo tình trạng hạn (như Quản lí đơn). */
export const StatDeadlineBlockSchema = z.object({
  kind: z.literal('deadline'),
  key: z.string(),
  title: z.string(),
  /** số đơn theo tình trạng hạn */
  byDeadline: z.record(z.enum(DEADLINE_STATES), z.number().int().nonnegative()),
});
export type StatDeadlineBlock = z.infer<typeof StatDeadlineBlockSchema>;

/** Một ngành của bảng Theo ngành: số của năm đang chọn. */
export const StatMajorRowSchema = z.object({
  /** tên ngành; bấm thì mở chi tiết ngành (GET /stats/scale/major) */
  major: z.string(),
  /** SV đăng ký ít nhất 1 lớp học phần trong năm (số chính, xếp theo số này) */
  registered: z.number().int().nonnegative(),
  /** như registered nhưng của năm trước, để so; null = năm trước chưa có số liệu */
  registeredPrevious: z.number().int().nonnegative().nullable(),
  /** SV khóa nhập học năm này */
  enrolled: z.number().int().nonnegative(),
  /** SV được công nhận tốt nghiệp trong năm này */
  graduated: z.number().int().nonnegative(),
});
export type StatMajorRow = z.infer<typeof StatMajorRowSchema>;

/** Số của cả Bậc, Hình thức đang chọn (hàng Tổng của bảng Theo ngành), cùng các cột như một ngành. */
export const StatMajorTotalSchema = StatMajorRowSchema.omit({ major: true });
export type StatMajorTotal = z.infer<typeof StatMajorTotalSchema>;

/** Khối bảng Theo ngành (tab Quy mô): mỗi ngành một dòng, bấm dòng thì mở chi tiết ngành; hàng Tổng ở cuối. */
export const StatMajorsBlockSchema = z.object({
  kind: z.literal('majors'),
  key: z.string(),
  title: z.string(),
  /** các ngành, nhiều SV có đăng ký trước; không có ngành cả ba số đều 0 */
  rows: z.array(StatMajorRowSchema),
  /** tổng mọi ngành, tính cả ngành không hiện (vd số đăng ký năm trước của ngành năm nay không còn SV) */
  total: StatMajorTotalSchema,
});
export type StatMajorsBlock = z.infer<typeof StatMajorsBlockSchema>;

/** Một khối biểu đồ của tab. */
export const StatBlockSchema = z.discriminatedUnion('kind', [StatDonutBlockSchema, StatDeadlineBlockSchema, StatMajorsBlockSchema]);
export type StatBlock = z.infer<typeof StatBlockSchema>;

/** Body trả về từ GET /stats/tabs/:tab. */
export const StatsTabResponseSchema = z.object({
  cards: z.array(StatCardSchema),
  blocks: z.array(StatBlockSchema),
});
export type StatsTabResponse = z.infer<typeof StatsTabResponseSchema>;

/** Các nhóm "tốt nghiệp sau mấy năm" của tab Tốt nghiệp: sau ≤3 năm, 4, 5, 6, 7+ năm (số năm tính cả năm nhập học). */
export const GRADUATION_YEAR_GROUPS = [3, 4, 5, 6, 7] as const;

/** Một năm nhập học của tab Tốt nghiệp: mỗi SV của khóa thuộc đúng một phần (tốt nghiệp sau n năm, thôi học, chưa xác định). */
export const StatsCohortSchema = z.object({
  /** năm nhập học, vd 2019 (khóa vào tháng 8/2019, năm học 2019-2020) */
  enrollYear: z.number().int(),
  /** số SV của khóa */
  total: z.number().int().nonnegative(),
  /** số SV tốt nghiệp theo nhóm năm, cùng thứ tự GRADUATION_YEAR_GROUPS */
  graduatedAfter: z.array(z.number().int().nonnegative()).length(GRADUATION_YEAR_GROUPS.length),
  /** chưa tốt nghiệp, đã thôi học, buộc thôi học hoặc chuyển trường */
  dropped: z.number().int().nonnegative(),
  /** chưa tốt nghiệp, không thôi học: đang học, hoặc đã tốt nghiệp mà trường chưa ghi */
  undetermined: z.number().int().nonnegative(),
});
export type StatsCohort = z.infer<typeof StatsCohortSchema>;

/** Body trả về từ GET /stats/graduation. */
export const StatsGraduationResponseSchema = z.object({
  /** các năm nhập học, cũ trước */
  cohorts: z.array(StatsCohortSchema),
  /** năm học đang học, để biết khóa nào chưa đủ số năm (vd khóa 2024 chưa thể tốt nghiệp sau 4 năm) */
  currentYear: SchoolYearSchema,
});
export type StatsGraduationResponse = z.infer<typeof StatsGraduationResponseSchema>;

/* ---------- Đường dẫn có tham số ---------- */

/**
 * Đường dẫn API của một tab.
 * @param tab    tab theo năm học, vd 'scale'
 * @param query  Bậc, Hình thức, Năm học
 * @returns      vd '/stats/tabs/scale?level=DH&studyType=CQ&year=2025-2026'
 */
export function statsTabPath(tab: StatsYearTab, query: StatsQuery): string {
  const search = new URLSearchParams({ level: query.level, studyType: query.studyType, year: query.year });
  return `${STATS_ENDPOINTS.tab.replace(':tab', tab)}?${search.toString()}`;
}

/**
 * Đường dẫn API của tab Tốt nghiệp.
 * @param query  Bậc, Hình thức
 * @returns      vd '/stats/graduation?level=DH&studyType=CQ'
 */
export function statsGraduationPath(query: StatsGraduationQuery): string {
  const search = new URLSearchParams({ level: query.level, studyType: query.studyType });
  return `${STATS_ENDPOINTS.graduation}?${search.toString()}`;
}

/**
 * Đường dẫn API tab Học tập và đào tạo của một đơn vị phụ trách.
 * @param unit   mã đơn vị, vd 'BMLDS'
 * @param query  Bậc, Hình thức, Năm học
 * @returns      vd '/stats/learning/units/BMLDS?level=DH&studyType=CQ&year=2025-2026'
 */
export function statsLearningUnitPath(unit: string, query: StatsQuery): string {
  const search = new URLSearchParams({ level: query.level, studyType: query.studyType, year: query.year });
  return `${STATS_ENDPOINTS.learningUnit.replace(':unit', encodeURIComponent(unit))}?${search.toString()}`;
}

/**
 * Đường dẫn API tab Quy mô của một ngành.
 * @param query  Bậc, Hình thức, Năm học, tên ngành
 * @returns      vd '/stats/scale/major?level=DH&studyType=CQ&year=2025-2026&major=Lu%E1%BA%ADt'
 */
export function statsScaleMajorPath(query: StatsMajorQuery): string {
  const search = new URLSearchParams({ level: query.level, studyType: query.studyType, year: query.year, major: query.major });
  return `${STATS_ENDPOINTS.scaleMajor}?${search.toString()}`;
}

/**
 * Năm học liền trước.
 * @param year  vd '2025-2026'
 * @returns     vd '2024-2025'
 */
export function previousSchoolYear(year: string): string {
  const startYear = Number(year.slice(0, 4));
  return `${startYear - 1}-${startYear}`;
}

/** Tháng bắt đầu năm học (trường nhập học tháng 8). */
export const SCHOOL_YEAR_START_MONTH = 8;

/**
 * Năm học của một ngày: năm học tính từ 01/8 tới 31/7 năm sau.
 * @param date  'YYYY-MM-DD…'
 * @returns     vd ngày '2026-12-22' → '2026-2027'
 */
export function schoolYearOf(date: string): string {
  const startYear = Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < SCHOOL_YEAR_START_MONTH ? 1 : 0);
  return `${startYear}-${startYear + 1}`;
}

/* ---------- Câu thông báo ---------- */

export const STATS_MESSAGES = {
  403: 'Bạn không có quyền xem Thống kê.',
  404: 'Không có tab thống kê này.',
  422: 'Bậc, Hình thức, Năm học, đơn vị hoặc ngành không đúng.',
  /** không kết nối được database của trường (503) */
  503: 'Chưa lấy được số liệu thống kê từ hệ thống của trường.',
} as const;
