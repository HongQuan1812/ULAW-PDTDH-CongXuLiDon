/* Đường dẫn và tên hiển thị của các trang. Vd #/quan-li-don. */
import { ROLES, type Page, type RoleId } from '@ulaw/shared';

export const LOGIN_PATH = '/dang-nhap';
export const ONBOARDING_PATH = '/bo-sung-thong-tin';

/** state gửi kèm khi chuyển sang trang Đăng nhập / Bổ sung thông tin, để xong thì mở lại trang trong link (vd link nộp đơn). */
export interface ReturnPathState {
  /** đường dẫn trang cần mở sau đó, vd '/nop-don/xmr' */
  from: string;
}

/**
 * Đọc trang cần mở sau khi đăng nhập / bổ sung thông tin.
 * @param locationState  location.state của React Router
 * @returns              đường dẫn trang, hoặc undefined nếu trang trước không gửi kèm
 */
export function readReturnPath(locationState: unknown): string | undefined {
  const from = (locationState as Partial<ReturnPathState> | null)?.from;
  return typeof from === 'string' ? from : undefined;
}

export const PAGE_PATH: Record<Page, string> = {
  profile: '/thong-tin-ca-nhan',
  schoolSchedule: '/lich-hoc-toan-truong',
  stats: '/thong-ke',
  forms: '/quan-li-don',
  formTypes: '/quan-li-loai-don',
  // Các trang trong Cấu hình nằm dưới /cau-hinh, nên mục Cấu hình trên menu sáng khi đang ở các trang này
  settings: '/cau-hinh',
  accounts: '/cau-hinh/tai-khoan',
  emailSettings: '/cau-hinh/email',
  dataSources: '/cau-hinh/nguon-du-lieu',
  backups: '/cau-hinh/sao-luu',
  holidays: '/cau-hinh/ngay-nghi',
  appearance: '/cau-hinh/giao-dien',
};

/** Trang nộp đơn mới, khai báo trong router: /nop-don/<mã loại đơn>. */
export const NEW_FORM_ROUTE = '/nop-don/:formTypeId';

/**
 * Đường dẫn trang nộp đơn mới của một loại đơn (mở sau khi chọn trong hộp "Chọn loại đơn").
 * @param formTypeId  mã loại đơn, vd 'xmr'
 * @returns           vd '/nop-don/xmr'
 */
export function newFormPath(formTypeId: string): string {
  return `/nop-don/${encodeURIComponent(formTypeId)}`;
}

/** Trang mở link nộp đơn, khai báo trong router: /link-nop-don/<mã ngẫu nhiên>. */
export const SUBMIT_LINK_ROUTE = '/link-nop-don/:code';

/**
 * Link nộp đơn đầy đủ để gửi cho người nộp đơn (như link Google Form). Mã trong link ngẫu nhiên, không theo mã đơn.
 * App dùng đường dẫn sau dấu # (createHashRouter) nên link là <trang web>/#/link-nop-don/<mã>.
 * @param code  mã ngẫu nhiên của link
 * @returns     vd 'https://don.hcmulaw.edu.vn/#/link-nop-don/Ab3x…'
 */
export function submitLinkUrl(code: string): string {
  return `${location.origin}/#${SUBMIT_LINK_ROUTE.replace(':code', encodeURIComponent(code))}`;
}

/**
 * Đường dẫn trang chi tiết của một lá đơn.
 * @param code  mã đơn, vd 'XMR-2026-001-00001'
 * @returns     vd '/don/XMR-2026-001-00001'
 */
export function formPath(code: string): string {
  return `/don/${encodeURIComponent(code)}`;
}

/**
 * Khóa chớp sáng của một lá đơn (lib/flash.ts): rời trang chi tiết đơn thì dòng của đơn đó trong bảng đơn chớp lên.
 * @param code  mã đơn
 * @returns     vd 'don:XMR-2026-001-00001'
 */
export function formFlashKey(code: string): string {
  return `don:${code}`;
}

/**
 * Khóa chớp sáng của một thẻ trong lưới thẻ trang thông tin (lib/flash.ts), vd thẻ Đơn đã nộp khi có đơn vừa về hồ sơ chung.
 * @param subpage  trang con của thẻ
 * @returns        vd 'the:submitted'
 */
export function profileTileFlashKey(subpage: ProfileSubpage): string {
  return `the:${subpage}`;
}

/** Trình soạn loại đơn, khai báo trong router: /soan-don/<mã loại đơn>. */
export const FORM_TYPE_EDITOR_ROUTE = '/soan-don/:formTypeId';

/** Mã loại đơn trên đường dẫn khi tạo loại đơn mới: /soan-don/moi. */
export const NEW_FORM_TYPE_ID = 'moi';

/** Tên tham số trên đường dẫn trình soạn để mở đúng một phiên bản: /soan-don/xmr?phien-ban=2. */
export const FORM_TYPE_VERSION_PARAM = 'phien-ban';

/**
 * Đường dẫn trình soạn của một loại đơn.
 * @param formTypeId  mã loại đơn, vd 'xmr'; tạo mới thì NEW_FORM_TYPE_ID
 * @param version     phiên bản muốn mở; bỏ trống thì mở phiên bản mới nhất
 * @returns           vd '/soan-don/xmr', '/soan-don/xmr?phien-ban=2'
 */
export function formTypeEditorPath(formTypeId: string, version?: number): string {
  const path = `/soan-don/${encodeURIComponent(formTypeId)}`;
  return version === undefined ? path : `${path}?${FORM_TYPE_VERSION_PARAM}=${version}`;
}

/** Trang hồ sơ người nộp đơn (chỉ xem), khai báo trong router: /ho-so/<id người dùng>. */
export const PERSON_PROFILE_ROUTE = '/ho-so/:userId';

/**
 * Đường dẫn trang hồ sơ của một người nộp đơn.
 * @param userId  id người dùng
 * @returns       vd '/ho-so/sv-2'
 */
export function personProfilePath(userId: string): string {
  return `/ho-so/${encodeURIComponent(userId)}`;
}

/** Các trang con của trang thông tin (của mình hoặc của người khác), mở từ thẻ trong lưới dưới thẻ thông tin. */
export const PROFILE_SUBPAGES = ['submitted', 'handled', 'grades', 'schedule', 'exams'] as const;
export type ProfileSubpage = (typeof PROFILE_SUBPAGES)[number];

/** Phần đuôi đường dẫn của trang con, vd /thong-tin-ca-nhan/don-da-nop, /ho-so/sv-2/don-da-nop. */
export const PROFILE_SUBPAGE_SEGMENT: Record<ProfileSubpage, string> = {
  submitted: 'don-da-nop',
  handled: 'don-phu-trach',
  grades: 'diem',
  schedule: 'lich-hoc',
  exams: 'lich-thi',
};

/** Tên trang con: tiêu đề thẻ, tiêu đề trang, nút "‹ Quay lại …" của trang chi tiết đơn mở từ đó. */
export const PROFILE_SUBPAGE_LABEL: Record<ProfileSubpage, string> = {
  submitted: 'Đơn đã nộp',
  handled: 'Đơn phụ trách',
  grades: 'Điểm',
  schedule: 'Lịch học',
  exams: 'Lịch thi',
};

/**
 * Đường dẫn trang con của một trang thông tin.
 * @param profilePath  đường dẫn trang thông tin, vd PAGE_PATH.profile, personProfilePath('sv-2')
 * @param subpage      trang con
 * @returns            vd '/thong-tin-ca-nhan/don-da-nop'
 */
export function profileSubpagePath(profilePath: string, subpage: ProfileSubpage): string {
  return `${profilePath}/${PROFILE_SUBPAGE_SEGMENT[subpage]}`;
}

/** Trang nộp đơn mới thay cho người khác, khai báo trong router: /ho-so/<id>/nop-don/<mã loại đơn>. */
export const NEW_FORM_FOR_APPLICANT_ROUTE = '/ho-so/:userId/nop-don/:formTypeId';

/**
 * Đường dẫn trang nộp đơn mới thay cho một người nộp đơn.
 * @param userId      id người nộp đơn (đơn thuộc về người này)
 * @param formTypeId  mã loại đơn, vd 'xmr'
 * @returns           vd '/ho-so/sv-5/nop-don/xmr'
 */
export function newFormForApplicantPath(userId: string, formTypeId: string): string {
  return `${personProfilePath(userId)}${newFormPath(formTypeId)}`;
}

/** state gửi kèm khi mở trang nộp đơn từ trong app (hộp "Chọn loại đơn", trang mở link nộp đơn).
    Mở thẳng đường dẫn /nop-don/<mã loại đơn> (link cũ dán vào trình duyệt) thì không có state này: trang báo link không còn dùng. */
export interface NewFormState {
  openedInApp: true;
  /** tên trang trước (mở từ hộp Chọn loại đơn) */
  previousPageLabel?: string;
}

/**
 * Trang nộp đơn có được mở từ trong app không (không phải link cũ dán thẳng).
 * @param locationState  location.state của React Router (giữ nguyên khi tải lại trang)
 * @returns              true khi mở từ hộp Chọn loại đơn hoặc từ link nộp đơn
 */
export function isNewFormOpenedInApp(locationState: unknown): boolean {
  return (locationState as Partial<NewFormState> | null)?.openedInApp === true;
}

/** Tên trang thông tin người khác, hiện trên nút "‹ Quay lại …" của trang mở từ đó. */
export const PERSON_PROFILE_LABEL = 'Thông tin người nộp đơn';

/** state gửi kèm khi chuyển trang, để trang mới có nút "‹ Quay lại <trang trước>". */
export interface ReturnState {
  /** tên trang trước, vd 'Thông tin cá nhân', 'đơn đang soạn' */
  previousPageLabel: string;
}

/** state gửi kèm khi mở trang chi tiết đơn từ một bảng đơn. */
export interface FormPageState extends ReturnState {
  /** true: mở sẵn khung Ghi chú nội bộ (bấm ô Ghi chú của bảng) */
  openNotes?: boolean;
}

/**
 * Đọc yêu cầu mở sẵn khung ghi chú từ state của trang chi tiết đơn.
 * @param locationState  location.state của React Router
 * @returns              true nếu trang trước muốn mở sẵn khung ghi chú
 */
export function readOpenNotes(locationState: unknown): boolean {
  return (locationState as Partial<FormPageState> | null)?.openNotes === true;
}

/**
 * Đọc tên trang trước từ state của trang (nếu trang trước có gửi kèm).
 * @param locationState  location.state của React Router
 * @returns              tên trang trước, hoặc undefined nếu không có
 */
export function readPreviousPageLabel(locationState: unknown): string | undefined {
  const previousPageLabel = (locationState as Partial<ReturnState> | null)?.previousPageLabel;
  return typeof previousPageLabel === 'string' ? previousPageLabel : undefined;
}

export const PAGE_LABEL: Record<Page, string> = {
  profile: 'Thông tin cá nhân',
  schoolSchedule: 'Lịch học toàn trường',
  stats: 'Thống kê',
  forms: 'Quản lí đơn',
  formTypes: 'Quản lí loại đơn',
  accounts: 'Quản lí tài khoản',
  settings: 'Cấu hình',
  emailSettings: 'Cấu hình email',
  dataSources: 'Nguồn dữ liệu',
  backups: 'Sao lưu',
  holidays: 'Ngày nghỉ',
  appearance: 'Giao diện',
};

/**
 * Trang mở ra sau khi đăng nhập.
 * @param role  vai trò
 * @returns     đường dẫn trang chính của vai trò, vd '/quan-li-don'
 */
export function homePath(role: RoleId): string {
  return PAGE_PATH[ROLES[role].home];
}
