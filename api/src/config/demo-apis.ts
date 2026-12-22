/* API giả của backend. Quy ước: tên có tiền tố "dev-" là bản giả, vd dev-login, dev-student-directory
   (TypeScript báo lỗi nếu tên trong DEMO_APIS thiếu "dev-"). Code của bản giả bọc trong JUST FOR DEMO.
   ENABLE_DEMO_APIS=true thì dùng bản giả, trừ các API trong ALWAYS_REAL_APIS; ENABLE_DEMO_APIS=false thì mọi API dùng bản thật
   (cả hai biến nằm trong .env.dev / .env.prod, mỗi máy đặt riêng).
   Bản thật chưa được phát triển thì request gọi tới báo lỗi 501 (realApiNotBuilt); backend vẫn chạy bình thường. */
import { COMMON_MESSAGES } from '@ulaw/shared';
import { ApiException } from '../common/api-exception';

/** Mọi API giả. Thêm API giả mới thì thêm tên vào đây. */
export const DEMO_APIS = [
  /** đăng nhập thử theo vai trò · bản thật: đăng nhập Google */
  'dev-login',
  /** thông tin sinh viên đọc từ bảng StudentInfo do seed điền · bản thật: đọc database trường theo email */
  'dev-student-directory',
  /** lịch học sinh từ mẫu theo MSSV (các học kỳ của 3 năm học gần nhất, quanh ngày hôm nay), lịch thi sinh từ lịch học đó · bản thật: đọc database trường theo MSSV */
  'dev-student-schedule',
  /** thư tự động không tới người nộp đơn: gửi về DEV_EMAIL_REDIRECT_TO, trống thì in ra console; chưa có SMTP_HOST thì mọi thư chỉ in ra
      · bản thật: gửi tới email người nộp đơn qua SMTP */
  'dev-email',
  /** kết nối Google Drive cho nơi lưu sao lưu không qua Google: tài khoản là email gửi kèm (mặc định email người đang đăng nhập),
      không có quyền thật nên sao lưu vào nơi đó báo lỗi trong lịch sử · bản thật: popup sang Google (chưa làm) */
  'dev-google-drive-connect',
  /** nút Ngắt kết nối / Kết nối database trường ở trang Nguồn dữ liệu, để thử cổng khi database trường lỗi (chỉ trong bộ nhớ, restart là nối lại)
      · bản thật: không có (501) */
  'dev-school-database-switch',
  /** số liệu trang Thống kê sinh theo Bậc, Hình thức, năm học · bản thật: database trường và đơn của cổng (chưa làm) */
  'dev-stats',
] as const satisfies readonly `dev-${string}`[];
export type DemoApi = (typeof DEMO_APIS)[number];

/**
 * Một API dùng bản giả hay bản thật.
 * @param demoApisEnabled  ENABLE_DEMO_APIS = "true"
 * @param api              tên API giả, vd 'dev-login'
 * @param alwaysRealApis   ALWAYS_REAL_APIS: các API luôn dùng bản thật, kể cả khi bật bản giả
 * @returns                true: dùng bản giả · false: dùng bản thật
 */
export function usesDemoApi(demoApisEnabled: boolean, api: DemoApi, alwaysRealApis: ReadonlySet<DemoApi>): boolean {
  return demoApisEnabled && !alwaysRealApis.has(api);
}

/**
 * Lỗi trả về khi phải dùng bản thật mà bản thật chưa được phát triển. Bản thật chưa làm thì chỉ cần `throw realApiNotBuilt('dev-…')`.
 * @param api  tên API giả, vd 'dev-student-directory'
 * @returns    lỗi 501 kèm câu "API thật thay cho … chưa được phát triển."
 */
export function realApiNotBuilt(api: DemoApi): ApiException {
  return new ApiException(501, COMMON_MESSAGES.realApiNotBuilt(api));
}
