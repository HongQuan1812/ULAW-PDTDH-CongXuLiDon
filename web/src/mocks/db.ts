/* Dữ liệu giả của API giả, giữ trong bộ nhớ trình duyệt. */
import type {
  BackupRun,
  BackupSchedule,
  BackupScheduleItem,
  BackupTarget,
  BackupTargetInput,
  BackupsResponse,
  EmailSettings,
  Account,
  ApplicantRef,
  CreateAccountRequest,
  ExportSource,
  ExportTemplate,
  FileRef,
  FormAnswers,
  FormDecision,
  FormDetail,
  FormNote,
  FormSection,
  FormStats,
  FormSummary,
  FormType,
  FormTypeStatus,
  FormTypeSummary,
  FormTypeTimeSettings,
  FormTypeVersion,
  DeadlineState,
  HandledFormSummary,
  ManagedFormType,
  ManagedFormSummary,
  OpenFormTypeChoice,
  OptionUsage,
  RichTextDoc,
  RoleId,
  SaveFormTypeTimeSettingsRequest,
  SaveFormTypeVersionRequest,
  Session,
  SessionUser,
  StaffRef,
  StatsFormSource,
  StatsVersionSource,
  StudentInfo,
  TempUpload,
  UpdateAccountRequest,
  UpdateProfileRequest,
} from '@ulaw/shared';
import {
  ACCOUNT_MESSAGES,
  DECISION_EVENT_ACTION,
  isFinished,
  DRIVE_ROOT_FOLDER_ID,
  DRIVE_ROOT_FOLDER_NAME,
  backupFileName,
  nextScheduledAtOf,
  ENDPOINTS,
  FORM_STATUSES,
  FORM_TYPE_MESSAGES,
  REVERT_TO_DRAFT_BLOCK_MESSAGE,
  revertToDraftBlock,
  dueScheduleSteps,
  issueMessages,
  markScheduleStepDone,
  pendingCloseAt,
  scheduledStatusChangeOf,
  timeSettingsAfterSave,
  validateFormTypeDraft,
  validateFormTypeTimeSettings,
  can,
  countLimitedChoices,
  hasOptionLimits,
  sumOptionUsage,
  takesOptionSlots,
  editEventAction,
  formDetailPath,
  formTypeStatusOf,
  isAnswerable,
  maskCccd,
  nextFormCode,
  SessionSchema,
} from '@ulaw/shared';
import { bypass } from 'msw';
import { buildSamplePdf } from './samplePdf';
import { REAL_BACKEND_GROUPS } from './realBackendGroups';
import type { SeedAccount, SeedForm, SeedFormType, SeedFormTypeVersion } from '@ulaw/shared';
import { HOLIDAYS_SEED, compareHolidays, countDeadlineStates, findOverlappingHoliday, formDeadline, holidayDatesOf, type Holiday, type HolidayInput } from '@ulaw/shared';
import {
  BACKUP_SCHEDULES_SEED,
  BACKUP_TARGETS_SEED,
  EMAIL_SETTINGS_SEED,
  EMAIL_SETTINGS_SEED_UPDATE,
  SAMPLE_EXPORT_TEMPLATE_BASE64,
  DEMO_USER_IDS,
  SEED_ACCOUNTS,
  SEED_EXPORT_TEMPLATE,
  STUDENT_DIRECTORY_DOWN_USER_IDS,
  SEED_FILE_ID_PREFIX,
  STUDENT_DIRECTORY,
  seedFormTypes,
  seedForms,
} from '@ulaw/shared';

/* Dữ liệu mẫu nằm ở shared/src/seed/ (API giả và seed database của backend dùng chung). Tên "Mock…" giữ cho phần còn lại của tệp. */
type MockAccount = SeedAccount;
type MockForm = SeedForm;
/** Loại đơn trong API giả: như dữ liệu mẫu, thêm giờ tự mở / tự đóng (dữ liệu mẫu chưa hẹn giờ nào). */
type MockFormType = SeedFormType & Pick<FormTypeTimeSettings, 'autoOpen' | 'autoClose'>;
type MockFormTypeVersion = SeedFormTypeVersion;

/* ---------- Tài khoản (hồ sơ, vai trò) ---------- */



/* Tài khoản đã tạo / sửa, lưu trong sessionStorage để tải lại trang không phải bổ sung thông tin lại
   (giống phiên đăng nhập bên dưới). Đóng tab là mất. */
const ACCOUNTS_KEY = 'mock-accounts';

/**
 * Sao chép tài khoản ban đầu để không sửa vào bản gốc.
 * @returns  bản sao của SEED_ACCOUNTS
 */
function cloneSeed(): Record<string, MockAccount> {
  return Object.fromEntries(Object.entries(SEED_ACCOUNTS).map(([id, account]) => [id, { ...account }]));
}

/**
 * Đọc tài khoản đã lưu trong sessionStorage, chồng lên tài khoản ban đầu (từng ô một, nên bản lưu thiếu ô vẫn dùng được).
 * @returns  mọi tài khoản; không đọc được thì dùng tài khoản ban đầu
 */
function loadAccounts(): Record<string, MockAccount> {
  const seed = cloneSeed();
  try {
    const raw = sessionStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return seed;
    const saved = JSON.parse(raw) as Record<string, Partial<MockAccount>>;
    for (const [id, account] of Object.entries(saved)) seed[id] = { ...seed[id], ...account } as MockAccount;
    return seed;
  } catch {
    return seed;
  }
}

/* Mọi tài khoản, khóa theo id. Thứ tự: tài khoản ban đầu rồi tài khoản mới tạo. */
let accounts = loadAccounts();

/**
 * Lưu mọi tài khoản vào sessionStorage.
 * @param next  mọi tài khoản
 */
function persistAccounts(next: Record<string, MockAccount>): void {
  try {
    sessionStorage.setItem(ACCOUNTS_KEY, JSON.stringify(next));
  } catch {
    // Trình duyệt chặn bộ nhớ: tài khoản chỉ không giữ được khi tải lại trang
  }
}

/**
 * Ghi đè một tài khoản rồi lưu lại.
 * @param userId   id tài khoản
 * @param account  tài khoản mới
 * @returns        tài khoản vừa lưu
 */
function putAccount(userId: string, account: MockAccount): MockAccount {
  accounts = { ...accounts, [userId]: account };
  persistAccounts(accounts);
  return account;
}

/**
 * Lấy một tài khoản.
 * @param userId  id tài khoản, vd 'sv-1'
 * @returns       tài khoản hiện tại
 */
export function getProfile(userId: string): MockAccount {
  const account = accounts[userId];
  if (!account) throw new Error(`Không có tài khoản giả ${userId}`);
  return account;
}

/**
 * Lưu họ tên, CCCD, SĐT của một tài khoản và đánh dấu đã bổ sung thông tin.
 * @param userId  id tài khoản
 * @param input   dữ liệu đã kiểm tra; cccd và phone là chuỗi rỗng nghĩa là không có
 * @returns       tài khoản sau khi lưu
 */
export function saveProfile(userId: string, input: UpdateProfileRequest): MockAccount {
  return putAccount(userId, {
    ...getProfile(userId),
    name: input.name,
    cccd: input.cccd || null,
    phone: input.phone || null,
    completed: true,
  });
}

/**
 * Lưu MSSV chính của một tài khoản.
 * @param userId     id tài khoản
 * @param studentId  MSSV đã kiểm tra là thuộc tài khoản này
 */
export function saveMainStudent(userId: string, studentId: string): void {
  putAccount(userId, { ...getProfile(userId), mainStudentId: studentId });
}

/**
 * CCCD đã thuộc tài khoản khác chưa (mỗi CCCD chỉ một tài khoản).
 * @param cccd          số CCCD cần kiểm tra
 * @param exceptUserId  tài khoản của chính người đang lưu, không tính là trùng
 * @returns             true nếu có tài khoản khác đang dùng số này
 */
export function isCccdTaken(cccd: string, exceptUserId: string): boolean {
  return Object.entries(accounts).some(([id, account]) => id !== exceptUserId && account.cccd === cccd);
}

/**
 * Email đã có tài khoản chưa (không phân biệt hoa thường).
 * @param email  email cần kiểm tra
 * @returns      true nếu đã có tài khoản dùng email này
 */
function isEmailTaken(email: string): boolean {
  return Object.values(accounts).some((account) => account.email.toLowerCase() === email.toLowerCase());
}

/**
 * Dựng một dòng của bảng Quản lí tài khoản (CCCD che).
 * @param userId  id tài khoản
 * @returns       tài khoản theo AccountSchema
 */
function toAccount(userId: string): Account {
  const { name, email, role, phone, cccd } = getProfile(userId);
  return { id: userId, name, email, role, phone, maskedCccd: maskCccd(cccd) };
}

/**
 * Lấy mọi tài khoản cho bảng Quản lí tài khoản.
 * @returns  các tài khoản, CCCD đã che
 */
export function getAccounts(): Account[] {
  return Object.keys(accounts).map(toAccount);
}

/**
 * Lấy CCCD đầy đủ của mọi tài khoản (cho nút "Hiện CCCD" ở Quản lí tài khoản).
 * @returns  CCCD theo id tài khoản; tài khoản chưa có CCCD thì không có mặt
 */
export function getAccountCccds(): Record<string, string> {
  return Object.fromEntries(Object.entries(accounts).flatMap(([id, account]) => (account.cccd ? [[id, account.cccd]] : [])));
}

/** Kết quả tạo / sửa tài khoản: thành công kèm tài khoản, hoặc mã HTTP và câu báo lỗi. */
export type AccountChange = { ok: true; account: Account } | { ok: false; status: number; message: string };

/**
 * Tạo tài khoản mới. Người dùng tự bổ sung thông tin khi đăng nhập lần đầu (chưa đánh dấu đã bổ sung).
 * @param input  dữ liệu đã kiểm tra (email đã đổi về chữ thường); cccd, phone rỗng = không có
 * @returns      tài khoản vừa tạo; email hoặc CCCD đã có tài khoản thì 409
 */
export function createAccount(input: CreateAccountRequest): AccountChange {
  if (isEmailTaken(input.email)) return { ok: false, status: 409, message: ACCOUNT_MESSAGES.emailTaken };
  if (input.cccd && isCccdTaken(input.cccd, '')) return { ok: false, status: 409, message: ACCOUNT_MESSAGES.cccdTaken };
  const userId = `tk-${Date.now()}`;
  putAccount(userId, {
    email: input.email,
    role: input.role,
    name: input.name,
    phone: input.phone || null,
    cccd: input.cccd || null,
    completed: false,
    mainStudentId: null,
  });
  return { ok: true, account: toAccount(userId) };
}

/**
 * Sửa họ tên, CCCD, SĐT, vai trò của một tài khoản. Email giữ nguyên.
 * Họ tên mới hiện ở mọi đơn người đó nộp, tiếp nhận, xử lí (đơn lưu id tài khoản, không chép họ tên).
 * @param userId  id tài khoản cần sửa
 * @param input   dữ liệu đã kiểm tra
 * @param editor  id người đang sửa: không được đổi vai trò của chính mình
 * @returns       tài khoản sau khi sửa; không có tài khoản thì 404, tự đổi vai trò 422, CCCD trùng 409
 */
export function updateAccount(userId: string, input: UpdateAccountRequest, editor: { id: string }): AccountChange {
  const account = accounts[userId];
  if (!account) return { ok: false, status: 404, message: ACCOUNT_MESSAGES[404] };
  if (userId === editor.id && input.role !== account.role) return { ok: false, status: 422, message: ACCOUNT_MESSAGES.ownRole };
  if (input.cccd && isCccdTaken(input.cccd, userId)) return { ok: false, status: 409, message: ACCOUNT_MESSAGES.cccdTaken };
  putAccount(userId, { ...account, name: input.name, cccd: input.cccd || null, phone: input.phone || null, role: input.role });
  return { ok: true, account: toAccount(userId) };
}


/**
 * Lấy các MSSV của một tài khoản.
 * @param userId  id tài khoản
 * @returns       danh sách MSSV (MSSV trùng email đứng đầu); không có thì []
 */
export function getStudents(userId: string): StudentInfo[] {
  return STUDENT_DIRECTORY[userId] ?? [];
}


/**
 * Database trường có "lỗi" khi lấy thông tin sinh viên của tài khoản này không (chỉ có ở API giả).
 * @param userId  id tài khoản
 * @returns       true nếu API thông tin sinh viên của người này trả lỗi 503
 */
export function isStudentDirectoryDown(userId: string): boolean {
  return STUDENT_DIRECTORY_DOWN_USER_IDS.includes(userId);
}

/* ---------- Loại đơn ---------- */



/** Các loại đơn hiện có (trình soạn tạo, sửa, xóa được); tải lại trang thì về ban đầu. */
let FORM_TYPES: MockFormType[] = seedMockFormTypes();

/**
 * Loại đơn ban đầu của API giả: dữ liệu mẫu, chưa hẹn giờ mở / đóng.
 * @returns  các loại đơn
 */
function seedMockFormTypes(): MockFormType[] {
  return seedFormTypes().map((formType) => ({ ...formType, autoOpen: null, autoClose: null }));
}

/** Mã đơn khóa khi đã có phiên bản từng được mở (Đang mở hoặc Đã đóng). */
const isPrefixLocked = (formType: MockFormType) => formType.versions.some((version) => version.status !== 'draft');
/** Phiên bản mới nhất. */
const latestVersion = (formType: MockFormType) => formType.versions[formType.versions.length - 1]!;
/** Phiên bản đang mở; không có thì undefined. */
const openVersion = (formType: MockFormType) => formType.versions.find((version) => version.status === 'open');
/** Tìm loại đơn theo mã. */
const findFormType = (formTypeId: string) => FORM_TYPES.find((formType) => formType.id === formTypeId);

/**
 * Đổi phiên bản trong API giả sang dạng gửi cho trình soạn (cán bộ lưu: id → tên).
 * @param version  phiên bản
 * @returns        phiên bản kèm cán bộ lưu
 */
function toVersion({ updatedById, ...version }: MockFormTypeVersion): FormTypeVersion {
  return { ...structuredClone(version), updatedBy: staffOf(updatedById)! };
}

/**
 * Loại đơn kèm mọi phiên bản, cho trình soạn.
 * @param formTypeId  mã loại đơn
 * @returns           loại đơn (phiên bản mới nhất trước); không có thì null
 */
export function getManagedFormType(formTypeId: string): ManagedFormType | null {
  runDueFormTypeSchedules();
  const formType = findFormType(formTypeId);
  if (!formType) return null;
  return {
    id: formType.id,
    prefix: formType.prefix,
    prefixLocked: isPrefixLocked(formType),
    formCount: countFormsOfType(formType.id),
    unfinishedFormCount: FORMS.filter((form) => form.formTypeId === formType.id && !isFinished(form.status)).length,
    versionsWithForms: versionsWithForms(formType.id),
    versions: formType.versions.map(toVersion).reverse(),
  };
}

/**
 * Mọi loại đơn cho bảng Quản lí loại đơn: mỗi loại một dòng theo phiên bản mới nhất, kèm các phiên bản cũ hơn.
 * @returns  các dòng của bảng
 */
export function getFormTypeSummaries(): FormTypeSummary[] {
  runDueFormTypeSchedules();
  return FORM_TYPES.map((formType) => {
    const [latest, ...olderVersions] = formType.versions.map(toVersion).reverse();
    const { version, status, name, description, updatedAt, updatedBy } = latest!;
    return {
      id: formType.id,
      prefix: formType.prefix,
      name,
      description,
      version,
      status,
      updatedAt,
      updatedBy,
      formCount: countFormsOfType(formType.id),
      olderVersions: olderVersions.map(({ sections: _sections, description: _description, ...summary }) => summary),
    };
  });
}

/**
 * Đếm đơn đã nộp theo một loại đơn (mọi phiên bản).
 * @param formTypeId  mã loại đơn
 * @returns           số đơn
 */
export function countFormsOfType(formTypeId: string): number {
  return FORMS.filter((form) => form.formTypeId === formTypeId).length;
}

/**
 * Các phiên bản của một loại đơn đã có đơn nộp theo.
 * @param formTypeId  mã loại đơn
 * @returns           số phiên bản, nhỏ trước
 */
function versionsWithForms(formTypeId: string): number[] {
  const versions = new Set(FORMS.filter((form) => form.formTypeId === formTypeId).map((form) => form.formTypeSnapshot.version));
  return [...versions].sort((a, b) => a - b);
}

/**
 * Mã đơn của các loại đơn khác, để báo trùng.
 * @param exceptFormTypeId  loại đơn đang lưu (không tính); tạo mới thì null
 * @returns                 các mã đơn
 */
export function otherFormTypePrefixes(exceptFormTypeId: string | null): string[] {
  return FORM_TYPES.filter((formType) => formType.id !== exceptFormTypeId).map((formType) => formType.prefix);
}

/**
 * Đặt trạng thái cho một phiên bản; mở thì phiên bản đang mở khác tự chuyển sang Đã đóng.
 * @param formType  loại đơn
 * @param target    phiên bản cần đặt
 * @param status    trạng thái mới
 */
function applyVersionStatus(formType: MockFormType, target: MockFormTypeVersion, status: FormTypeStatus): void {
  if (status === 'open') {
    formType.versions.forEach((version) => {
      if (version !== target && version.status === 'open') version.status = 'closed';
    });
  }
  target.status = status;
}

/**
 * Dựng một phiên bản từ bản soạn gửi lên.
 * @param version  số phiên bản
 * @param input    bản soạn (trạng thái chưa đặt, gọi applyVersionStatus sau)
 * @param staffId  cán bộ lưu
 * @returns        phiên bản ở trạng thái Nháp
 */
function versionFromInput(version: number, input: SaveFormTypeVersionRequest, staffId: string): MockFormTypeVersion {
  return {
    version,
    status: 'draft',
    name: input.name,
    description: input.description,
    sections: structuredClone(input.sections),
    updatedAt: vietnamNow(),
    updatedById: staffId,
  };
}

/**
 * Tạo loại đơn với phiên bản 1. Mã loại đơn lấy theo mã đơn viết thường (trùng thì thêm số).
 * Bản soạn đã được kiểm tra trước (validateFormTypeDraft).
 * @param input    bản soạn
 * @param staffId  cán bộ tạo
 * @returns        loại đơn vừa tạo kèm phiên bản
 */
export function createFormType(input: SaveFormTypeVersionRequest, staffId: string): ManagedFormType {
  const baseId = input.prefix.toLowerCase();
  let id = baseId;
  for (let n = 2; findFormType(id); n += 1) id = `${baseId}-${n}`;
  const formType: MockFormType = {
    id,
    prefix: input.prefix,
    maxProcessingDays: null,
    autoOpen: null,
    autoClose: null,
    versions: [versionFromInput(1, input, staffId)],
  };
  applyVersionStatus(formType, formType.versions[0]!, input.status);
  FORM_TYPES.push(formType);
  return getManagedFormType(id)!;
}

/** Kết quả một lệnh sửa loại đơn: thành công kèm loại đơn sau khi sửa, hoặc lỗi (mã HTTP + câu báo). */
export type FormTypeChange = { ok: true; formType: ManagedFormType } | { ok: false; status: number; message: string };

/**
 * Thêm phiên bản mới (Nháp hoặc mở luôn). Không được khi đang có phiên bản Nháp. Mã đơn đã khóa thì giữ nguyên.
 * @param formTypeId  mã loại đơn
 * @param input       bản soạn đã kiểm tra
 * @param staffId     cán bộ lưu
 * @returns           kết quả
 */
export function addFormTypeVersion(formTypeId: string, input: SaveFormTypeVersionRequest, staffId: string): FormTypeChange {
  const formType = findFormType(formTypeId);
  if (!formType) return { ok: false, status: 404, message: FORM_TYPE_MESSAGES.notFound };
  const draftVersion = formType.versions.find((version) => version.status === 'draft');
  if (draftVersion) return { ok: false, status: 409, message: FORM_TYPE_MESSAGES.draftExists(draftVersion.version) };
  if (input.prefix !== formType.prefix && isPrefixLocked(formType)) return { ok: false, status: 409, message: FORM_TYPE_MESSAGES.prefixLocked };

  const added = versionFromInput(latestVersion(formType).version + 1, input, staffId);
  formType.versions.push(added);
  applyVersionStatus(formType, added, input.status);
  formType.prefix = input.prefix;
  return { ok: true, formType: getManagedFormType(formTypeId)! };
}

/**
 * Lưu phiên bản Nháp (nội dung, và mở luôn nếu chọn Đang mở). Phiên bản đã khóa thì không sửa được.
 * @param formTypeId  mã loại đơn
 * @param version     số phiên bản
 * @param input       bản soạn đã kiểm tra
 * @param staffId     cán bộ lưu
 * @returns           kết quả
 */
export function saveFormTypeVersion(formTypeId: string, version: number, input: SaveFormTypeVersionRequest, staffId: string): FormTypeChange {
  const formType = findFormType(formTypeId);
  if (!formType) return { ok: false, status: 404, message: FORM_TYPE_MESSAGES.notFound };
  const index = formType.versions.findIndex((candidate) => candidate.version === version);
  if (index < 0) return { ok: false, status: 404, message: FORM_TYPE_MESSAGES.versionNotFound };
  if (formType.versions[index]!.status !== 'draft') return { ok: false, status: 409, message: FORM_TYPE_MESSAGES.versionLocked };
  if (input.prefix !== formType.prefix && isPrefixLocked(formType)) return { ok: false, status: 409, message: FORM_TYPE_MESSAGES.prefixLocked };

  const saved = versionFromInput(version, input, staffId);
  formType.versions[index] = saved;
  applyVersionStatus(formType, saved, input.status);
  formType.prefix = input.prefix;
  return { ok: true, formType: getManagedFormType(formTypeId)! };
}

/**
 * Mở / đóng phiên bản đã khóa, hoặc đưa về Nháp (lưu lại lúc đổi và người đổi).
 * @param formTypeId  mã loại đơn
 * @param version     số phiên bản
 * @param status      Đang mở, Đã đóng, hoặc Nháp (chỉ phiên bản mới nhất chưa có đơn nộp theo)
 * @param staffId     cán bộ đổi
 * @returns           kết quả
 */
export function setFormTypeVersionStatus(formTypeId: string, version: number, status: FormTypeStatus, staffId: string): FormTypeChange {
  const formType = findFormType(formTypeId);
  if (!formType) return { ok: false, status: 404, message: FORM_TYPE_MESSAGES.notFound };
  const target = formType.versions.find((candidate) => candidate.version === version);
  if (!target) return { ok: false, status: 404, message: FORM_TYPE_MESSAGES.versionNotFound };
  if (target.status === 'draft') return { ok: false, status: 409, message: FORM_TYPE_MESSAGES.draftNotLocked };

  // Đưa về Nháp: chỉ phiên bản mới nhất, chưa có đơn nộp theo
  const block = status === 'draft' ? revertToDraftBlock(formType.versions, version, versionsWithForms(formTypeId)) : null;
  if (block) return { ok: false, status: 409, message: REVERT_TO_DRAFT_BLOCK_MESSAGE[block] };

  applyVersionStatus(formType, target, status);
  target.updatedAt = vietnamNow();
  target.updatedById = staffId;
  return { ok: true, formType: getManagedFormType(formTypeId)! };
}

/**
 * Xóa phiên bản Nháp; nếu đó là phiên bản duy nhất thì xóa luôn loại đơn.
 * @param formTypeId  mã loại đơn
 * @param version     số phiên bản
 * @returns           kết quả; xóa luôn loại đơn thì formType = null
 */
export function deleteFormTypeVersion(
  formTypeId: string,
  version: number,
): { ok: true; formType: ManagedFormType | null } | { ok: false; status: number; message: string } {
  const formType = findFormType(formTypeId);
  if (!formType) return { ok: false, status: 404, message: FORM_TYPE_MESSAGES.notFound };
  const target = formType.versions.find((candidate) => candidate.version === version);
  if (!target) return { ok: false, status: 404, message: FORM_TYPE_MESSAGES.versionNotFound };
  if (target.status !== 'draft') return { ok: false, status: 409, message: FORM_TYPE_MESSAGES.onlyDraftDeletable };

  if (formType.versions.length === 1) {
    FORM_TYPES = FORM_TYPES.filter((candidate) => candidate !== formType);
    return { ok: true, formType: null };
  }
  formType.versions = formType.versions.filter((candidate) => candidate !== target);
  return { ok: true, formType: getManagedFormType(formTypeId) };
}

/**
 * Xóa loại đơn, mọi phiên bản, mẫu xuất và mọi đơn đã nộp theo loại đó; còn đơn chưa Duyệt / Từ chối thì không xóa.
 * @param formTypeId  mã loại đơn
 * @returns           kết quả; không xóa được thì kèm mã lỗi và câu báo
 */
export function deleteFormType(formTypeId: string): { ok: true } | { ok: false; status: number; message: string } {
  const formType = findFormType(formTypeId);
  if (!formType) return { ok: false, status: 404, message: FORM_TYPE_MESSAGES.notFound };
  const forms = FORMS.filter((form) => form.formTypeId === formTypeId);
  if (forms.some((form) => !isFinished(form.status))) return { ok: false, status: 409, message: FORM_TYPE_MESSAGES.hasUnfinishedForms };
  forms.forEach((form) => deleteForm(form.code));
  FORM_TYPES = FORM_TYPES.filter((candidate) => candidate !== formType);
  EXPORT_TEMPLATES.delete(formTypeId);
  return { ok: true };
}

/**
 * Các loại đơn đang nhận đơn (có phiên bản Đang mở), theo tên của phiên bản đang mở, kèm giờ tự đóng chưa chạy.
 * @returns  loại đơn, chưa có cấu trúc các phần; không có thì []
 */
export function getOpenFormTypes(): OpenFormTypeChoice[] {
  runDueFormTypeSchedules();
  return FORM_TYPES.flatMap((formType) => {
    const opened = openVersion(formType);
    if (!opened) return [];
    const acceptsUntil = pendingCloseAt(timeSettingsOf(formType));
    return [{ id: formType.id, name: opened.name, prefix: formType.prefix, description: opened.description, acceptsUntil }];
  });
}

/**
 * Phiên bản đang mở của một loại đơn, đủ cấu trúc các phần, câu hỏi (để nộp đơn).
 * @param formTypeId  mã loại đơn, vd 'xmr'
 * @returns           phiên bản đang mở; loại đơn không có, hoặc không có phiên bản nào đang mở, thì null
 */
export function getFormType(formTypeId: string): FormType | null {
  runDueFormTypeSchedules();
  const formType = findFormType(formTypeId);
  const opened = formType && openVersion(formType);
  if (!formType || !opened) return null;
  const { version, status, name, description, sections } = structuredClone(opened);
  return { id: formType.id, prefix: formType.prefix, name, description, version, status, maxProcessingDays: formType.maxProcessingDays, sections };
}

/* ---------- Cấu hình thời gian của loại đơn ----------
   API giả không có bộ hẹn giờ chạy nền như backend: mỗi lần đọc loại đơn thì chạy các giờ tự mở / tự đóng đã tới (runDueFormTypeSchedules). */

/**
 * Cấu hình thời gian của một loại đơn trong API giả.
 * @param formType  loại đơn
 * @returns         bản sao cấu hình
 */
function timeSettingsOf(formType: MockFormType): FormTypeTimeSettings {
  return structuredClone({ maxProcessingDays: formType.maxProcessingDays, autoOpen: formType.autoOpen, autoClose: formType.autoClose });
}

/**
 * Cấu hình thời gian của loại đơn (khung Cấu hình thời gian).
 * @param formTypeId  mã loại đơn
 * @returns           cấu hình; không có loại đơn thì null
 */
export function getFormTypeTimeSettings(formTypeId: string): FormTypeTimeSettings | null {
  runDueFormTypeSchedules();
  const formType = findFormType(formTypeId);
  return formType ? timeSettingsOf(formType) : null;
}

/** Kết quả lưu cấu hình thời gian: thành công kèm cấu hình sau khi lưu, hoặc lỗi (mã HTTP + câu báo). */
export type TimeSettingsChange = { ok: true; settings: FormTypeTimeSettings } | { ok: false; status: number; message: string };

/**
 * Lưu cấu hình thời gian như backend: kiểm tra (validateFormTypeTimeSettings), giờ không đổi thì giữ dấu đã chạy.
 * @param formTypeId  mã loại đơn
 * @param request     cấu hình gửi lên (đã đúng dạng)
 * @returns           kết quả
 */
export function saveFormTypeTimeSettings(formTypeId: string, request: SaveFormTypeTimeSettingsRequest): TimeSettingsChange {
  runDueFormTypeSchedules();
  const formType = findFormType(formTypeId);
  if (!formType) return { ok: false, status: 404, message: FORM_TYPE_MESSAGES.notFound };
  const previous = timeSettingsOf(formType);
  const versions = formType.versions.map((version) => version.version);
  const issues = validateFormTypeTimeSettings(request, versions, previous, vietnamNow());
  if (issues.length) return { ok: false, status: 422, message: issueMessages(issues).join(' ') };

  const saved = timeSettingsAfterSave(previous, request);
  Object.assign(formType, saved);
  return { ok: true, settings: timeSettingsOf(formType) };
}

/**
 * Chạy các giờ tự mở / tự đóng đã tới mà chưa chạy, như bộ hẹn giờ của backend: đổi trạng thái như bấm tay
 * (không ghi lần lưu của phiên bản), trạng thái đã đúng thì không đổi gì; bản Nháp chưa hợp lệ thì không mở. Chạy xong thì đánh dấu đã chạy.
 * @param now  lúc kiểm, giờ Việt Nam; mặc định bây giờ
 */
export function runDueFormTypeSchedules(now: string = vietnamNow()): void {
  for (const formType of FORM_TYPES) {
    let settings = timeSettingsOf(formType);
    const steps = dueScheduleSteps(settings, now);
    if (!steps.length) continue;

    // Từng việc theo thứ tự giờ (vừa mở xong thì việc đóng đóng đúng phiên bản đó)
    for (const step of steps) {
      const change = scheduledStatusChangeOf(step, formType.versions);
      const target = change && formType.versions.find((version) => version.version === change.version);
      if (change && target && canOpenBySchedule(formType, target, change.status)) applyVersionStatus(formType, target, change.status);
      settings = markScheduleStepDone(settings, step.kind);
    }
    Object.assign(formType, { autoOpen: settings.autoOpen, autoClose: settings.autoClose });
  }
}

/**
 * Hẹn giờ có được đổi phiên bản sang trạng thái này không: mở bản Nháp thì bản Nháp phải hợp lệ như khi bấm Lưu với Đang mở.
 * @param formType  loại đơn
 * @param target    phiên bản sẽ đổi
 * @param status    trạng thái mới
 * @returns         true nếu được
 */
function canOpenBySchedule(formType: MockFormType, target: MockFormTypeVersion, status: FormTypeStatus): boolean {
  if (status !== 'open' || target.status !== 'draft') return true;
  const draft = { name: target.name, prefix: formType.prefix, status: 'open' as const, sections: target.sections };
  return validateFormTypeDraft(draft, otherFormTypePrefixes(formType.id)).length === 0;
}

/* ---------- Lá đơn ---------- */



/* Mọi lá đơn, đơn mới nộp đứng đầu. */
let FORMS: MockForm[] = seedForms();


/**
 * Chỉ giữ phần trả về cho bảng đơn (bỏ id nội bộ, câu trả lời, bản chụp loại đơn).
 * @param form  lá đơn trong API giả
 * @returns     dòng tóm tắt theo FormSummarySchema
 */
function toSummary({ code, formTypeId, formTypeName, submittedAt, status }: MockForm): FormSummary {
  return { code, formTypeId, formTypeName, submittedAt, status };
}

/**
 * Tình trạng hạn xử lí của đơn (cột Tình trạng hạn), tính như ở chi tiết đơn.
 * @param form  lá đơn trong API giả
 * @param now   bây giờ, giờ Việt Nam 'YYYY-MM-DDTHH:mm'
 * @returns     tình trạng hạn ('none' nếu loại đơn lúc nộp không giới hạn)
 */
function deadlineStateOf(form: MockForm, now: string): DeadlineState {
  return formDeadline(form.formTypeSnapshot.maxProcessingDays, form.history, now, holidayDatesOf(holidays)).state;
}

/**
 * Tên, email hiện tại của một tài khoản (người nộp, người tiếp nhận, người xử lí của đơn; người lưu loại đơn).
 * Đơn chỉ lưu id, nên đổi họ tên tài khoản thì tên mới hiện ở mọi nơi.
 * @param userId  id tài khoản
 * @returns       id, họ tên, email; không có tài khoản thì họ tên là id, email rỗng
 */
function personRef(userId: string): ApplicantRef {
  const account = accounts[userId];
  return account ? { id: userId, name: account.name, email: account.email } : { id: userId, name: userId, email: '' };
}

/**
 * Tìm cán bộ theo id.
 * @param staffId  id tài khoản cán bộ; null = chưa có
 * @returns        cán bộ; null nếu chưa có
 */
function staffOf(staffId: string | null): StaffRef | null {
  return staffId ? personRef(staffId) : null;
}

/** Một người dùng trong API giả: họ tên, email, vai trò, SĐT và CCCD (null = chưa có), các MSSV. */
export interface MockPerson {
  name: string;
  email: string;
  role: RoleId;
  phone: string | null;
  cccd: string | null;
  students: StudentInfo[];
  mainStudentId: string | null;
}

/**
 * Tìm một người dùng theo id.
 * @param userId  id người dùng
 * @returns       thông tin người dùng; không có thì null
 */
export function findPerson(userId: string): MockPerson | null {
  const account = accounts[userId];
  if (!account) return null;
  const { name, email, role, phone, cccd, mainStudentId } = account;
  return { name, email, role, phone, cccd, students: getStudents(userId), mainStudentId };
}

/**
 * Lấy các đơn một tài khoản đã nộp.
 * @param userId  id tài khoản
 * @returns       các đơn; chưa nộp đơn nào thì []
 */
export function getFormsOf(userId: string): FormSummary[] {
  return FORMS.filter((form) => form.ownerId === userId).map(toSummary);
}

/**
 * Lấy các đơn một cán bộ đã tiếp nhận hoặc đang xử lí.
 * @param staffId  id tài khoản cán bộ
 * @returns        các đơn kèm tình trạng hạn, người tiếp nhận, người xử lí, số ghi chú; không có thì []
 */
export function getFormsHandledBy(staffId: string): HandledFormSummary[] {
  const now = vietnamNow();
  return FORMS.filter((form) => form.receiverId === staffId || form.handlerId === staffId).map((form) => ({
    ...toSummary(form),
    deadlineState: deadlineStateOf(form, now),
    receiver: staffOf(form.receiverId),
    handler: staffOf(form.handlerId),
    noteCount: countFormNotes(form.code),
  }));
}

/**
 * Lấy mọi đơn của mọi người nộp, cho bảng Quản lí đơn.
 * @returns  các đơn kèm tình trạng hạn, lúc tiếp nhận, số ghi chú, người xử lí và người nộp (SĐT, CCCD che; chưa có thì null)
 */
export function getAllForms(): ManagedFormSummary[] {
  const now = vietnamNow();
  return FORMS.map((form) => {
    const person = findPerson(form.ownerId);
    const applicant = personRef(form.ownerId);
    return {
      ...toSummary(form),
      deadlineState: deadlineStateOf(form, now),
      receivedAt: form.receivedAt,
      noteCount: countFormNotes(form.code),
      handler: staffOf(form.handlerId),
      applicant: { ...applicant, phone: person?.phone ?? null, maskedCccd: maskCccd(person?.cccd ?? null) },
    };
  });
}

/**
 * Đếm đơn theo trạng thái, theo loại đơn và theo tình trạng hạn (ba khung thống kê của Quản lí đơn), trên tất cả đơn.
 * @returns  tổng số đơn, số đơn mỗi trạng thái (đủ 6 trạng thái), số đơn mỗi loại đơn (nhiều nhất trước, bằng nhau thì theo tên),
 *           số đơn mỗi tình trạng hạn
 */
export function getFormStats(): FormStats {
  const byStatus = Object.fromEntries(FORM_STATUSES.map((status) => [status, 0])) as FormStats['byStatus'];
  const countByType = new Map<string, number>();
  for (const form of FORMS) {
    byStatus[form.status] += 1;
    countByType.set(form.formTypeId, (countByType.get(form.formTypeId) ?? 0) + 1);
  }
  // Tên theo phiên bản mới nhất; trạng thái: có phiên bản nào đang mở thì cả loại đơn là Đang mở
  const byType = FORM_TYPES.map((formType) => ({
    formTypeId: formType.id,
    formTypeName: latestVersion(formType).name,
    formTypeStatus: formTypeStatusOf(formType.versions.map((version) => version.status)),
    count: countByType.get(formType.id) ?? 0,
  })).sort((a, b) => b.count - a.count || a.formTypeName.localeCompare(b.formTypeName, 'vi'));
  const now = vietnamNow();
  return { total: FORMS.length, byStatus, byType, byDeadline: countDeadlineStates(FORMS.map((form) => deadlineStateOf(form, now))) };
}

/**
 * Lấy CCCD đầy đủ của những người đã nộp đơn (cho nút "Hiện CCCD").
 * @returns  CCCD theo id người nộp; người chưa có CCCD thì không có mặt
 */
export function getApplicantCccds(): Record<string, string> {
  const cccds: Record<string, string> = {};
  for (const form of FORMS) {
    const cccd = findPerson(form.ownerId)?.cccd;
    if (cccd) cccds[form.ownerId] = cccd;
  }
  return cccds;
}

/**
 * Một lá đơn đủ nội dung, nếu người hỏi được xem: là người nộp, hoặc được xem mọi đơn.
 * @param code        mã đơn
 * @param viewer      id và vai trò người đang đăng nhập
 * @returns           lá đơn theo FormDetailSchema; không có, hoặc không được xem, thì null
 */
export function getFormDetail(code: string, viewer: { id: string; role: RoleId }): FormDetail | null {
  const form = FORMS.find((candidate) => candidate.code === code);
  if (!form || (form.ownerId !== viewer.id && !can(viewer.role, 'viewAll'))) return null;
  return toDetail(form);
}

/**
 * Số chỗ các đơn cùng phiên bản loại đơn đã dùng của lựa chọn có giới hạn (trừ đơn Từ chối), như backend.
 * @param formTypeId   mã loại đơn
 * @param version      số phiên bản
 * @param sections     các phần của phiên bản đó
 * @param excludeCode  mã đơn không tính (đơn đang xem / sửa); nộp mới thì null
 * @returns            số chỗ đã dùng; loại đơn không có lựa chọn giới hạn thì {}
 */
export function getOptionUsage(formTypeId: string, version: number, sections: readonly FormSection[], excludeCode: string | null): OptionUsage {
  if (!hasOptionLimits(sections)) return {};
  const counted = FORMS.filter(
    (form) => form.formTypeId === formTypeId && form.formTypeSnapshot.version === version && takesOptionSlots(form.status) && form.code !== excludeCode,
  );
  return sumOptionUsage(counted.map((form) => countLimitedChoices(sections, form.answers)));
}

/**
 * Ghép thông tin người nộp, cán bộ và nội dung của một lá đơn (bản sao, sửa không ảnh hưởng dữ liệu giả).
 * @param form  lá đơn trong API giả
 * @returns     lá đơn theo FormDetailSchema
 */
function toDetail(form: MockForm): FormDetail {
  return {
    ...toSummary(form),
    updatedAt: form.updatedAt,
    note: form.note,
    applicant: personRef(form.ownerId),
    receiver: staffOf(form.receiverId),
    receivedAt: form.receivedAt,
    handler: staffOf(form.handlerId),
    handlerSince: form.handlerSince,
    decidedAt: form.decidedAt,
    deadline: formDeadline(form.formTypeSnapshot.maxProcessingDays, form.history, vietnamNow(), holidayDatesOf(holidays)),
    sections: structuredClone(form.formTypeSnapshot.sections),
    answers: structuredClone(form.answers),
    optionUsage: getOptionUsage(form.formTypeId, form.formTypeSnapshot.version, form.formTypeSnapshot.sections, form.code),
    history: form.history.map(({ action, at, actorId, status, note, toStaffId }) => ({
      action,
      at,
      actor: personRef(actorId),
      status,
      note,
      toStaff: staffOf(toStaffId),
    })),
  };
}

/**
 * Thời điểm hiện tại theo giờ Việt Nam (UTC+7), không phụ thuộc múi giờ của máy.
 * @returns  vd '2026-11-10T16:05'
 */
export function vietnamNow(): string {
  return new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 16);
}

/**
 * Lưu một lá đơn mới nộp cùng các tệp của nó, trong một bước: sinh mã đơn, trạng thái Đã nộp, chưa ai tiếp nhận, ghi lịch sử Nộp đơn.
 * Câu trả lời và tệp đã được kiểm tra trước (validateAnswers, validateFile); hàm này không trả lỗi giữa chừng.
 * @param submitterId    id người bấm nộp (khác ownerId khi nộp thay)
 * @param ownerId        id người nộp
 * @param formType       loại đơn lúc nộp (lưu bản chụp, để sửa loại đơn sau này không làm hỏng đơn cũ)
 * @param answers        câu trả lời theo id câu hỏi; tệp mang id tạm của trình duyệt
 * @param filesByTempId  nội dung tệp theo id tạm
 * @returns              dòng tóm tắt của đơn mới, có mã đơn
 */
export function addForm(submitterId: string, ownerId: string, formType: FormType, answers: FormAnswers, filesByTempId: ReadonlyMap<string, File>): FormSummary {
  const submittedAt = vietnamNow();
  const code = nextFormCode(formType.prefix, Number(submittedAt.slice(0, 4)), formType.version, FORMS.map((form) => form.code));
  const keptAnswers = storeAnswers(code, formType.sections, answers, filesByTempId, {});

  // Lưu đơn, đơn mới đứng đầu
  FORMS.unshift({
    ownerId,
    code,
    formTypeId: formType.id,
    formTypeName: formType.name,
    submittedAt,
    updatedAt: submittedAt,
    status: 'nop',
    note: '',
    receiverId: null,
    receivedAt: null,
    handlerId: null,
    handlerSince: null,
    decidedAt: null,
    answers: keptAnswers,
    formTypeSnapshot: structuredClone(formType),
    history: [{ action: 'submit', at: submittedAt, actorId: submitterId, status: 'nop', note: '', toStaffId: null }],
  });
  return toSummary(FORMS[0]!);
}

/**
 * Câu trả lời đem lưu: chỉ lấy câu trả lời của câu hỏi có trong loại đơn, đè lên câu trả lời cũ
 * (câu trả lời cũ của câu hỏi không còn trong loại đơn vẫn giữ). Tệp đã lưu giữ nguyên;
 * tệp mới được lưu với id mới, tên và dung lượng theo tệp thật.
 * @param code           mã đơn chứa tệp
 * @param sections       các phần của loại đơn lúc nộp
 * @param answers        câu trả lời đã kiểm tra; tệp mới mang id tạm
 * @param filesByTempId  nội dung tệp mới theo id tạm
 * @param oldAnswers     câu trả lời đang lưu ({} khi nộp đơn mới)
 * @returns              câu trả lời mới
 */
function storeAnswers(
  code: string,
  sections: readonly FormSection[],
  answers: FormAnswers,
  filesByTempId: ReadonlyMap<string, File>,
  oldAnswers: FormAnswers,
): FormAnswers {
  const savedFiles = new Map(fileRefsIn(sections, oldAnswers).map((file) => [file.id, file]));
  const storedAnswers: FormAnswers = { ...oldAnswers };
  sections.forEach((section) =>
    section.questions.filter(isAnswerable).forEach((question) => {
      const answer = answers[question.id];
      if (answer === undefined) return;
      storedAnswers[question.id] =
        question.type === 'file' && Array.isArray(answer)
          ? (answer as FileRef[]).map((file) => savedFiles.get(file.id) ?? saveFile(filesByTempId.get(file.id)!, code))
          : answer;
    }),
  );
  return storedAnswers;
}

/**
 * Mọi tệp trong câu trả lời của các câu hỏi tải tệp.
 * @param sections  các phần của loại đơn
 * @param answers   câu trả lời
 * @returns         các FileRef
 */
function fileRefsIn(sections: readonly FormSection[], answers: FormAnswers): FileRef[] {
  return sections
    .flatMap((section) => section.questions)
    .filter((question) => question.type === 'file')
    .flatMap((question) => (Array.isArray(answers[question.id]) ? (answers[question.id] as FileRef[]) : []));
}

/**
 * Id các tệp một lá đơn đang lưu, để biết tệp nào trong câu trả lời gửi lên là tệp giữ lại.
 * @param code  mã đơn
 * @returns     các id; không có đơn thì tập rỗng
 */
export function getSavedFileIds(code: string): Set<string> {
  const form = FORMS.find((candidate) => candidate.code === code);
  return new Set(form ? fileRefsIn(form.formTypeSnapshot.sections, form.answers).map((file) => file.id) : []);
}

/**
 * Lưu nội dung đã sửa của một lá đơn cùng các tệp mới, trong một bước, ghi lịch sử Sửa đơn / Bổ sung đơn. Đơn Cần bổ sung chuyển sang Đã bổ sung.
 * Tệp bị gỡ khỏi đơn thì xóa hẳn, sau khi đơn đã lưu.
 * Quyền sửa, câu trả lời và tệp đã được kiểm tra trước (canEditForm, validateAnswers, validateSentFiles).
 * @param editorId       id người bấm lưu
 * @param code           mã đơn
 * @param answers        câu trả lời mới theo id câu hỏi; tệp mới mang id tạm
 * @param filesByTempId  nội dung tệp mới theo id tạm
 * @returns              lá đơn sau khi lưu; không có đơn thì null
 */
export function updateForm(editorId: string, code: string, answers: FormAnswers, filesByTempId: ReadonlyMap<string, File>): FormDetail | null {
  const form = FORMS.find((candidate) => candidate.code === code);
  if (!form) return null;

  // Lưu câu trả lời, tệp mới; đơn Cần bổ sung thành Đã bổ sung; ghi lịch sử
  const oldFileIds = getSavedFileIds(code);
  const action = editEventAction(form.status);
  form.answers = storeAnswers(code, form.formTypeSnapshot.sections, answers, filesByTempId, form.answers);
  form.updatedAt = vietnamNow();
  if (form.status === 'bs') form.status = 'bsg';
  form.history.push({ action, at: form.updatedAt, actorId: editorId, status: form.status, note: '', toStaffId: null });

  // Đơn đã lưu xong: xóa hẳn các tệp bị gỡ
  const keptFileIds = getSavedFileIds(code);
  oldFileIds.forEach((fileId) => {
    if (!keptFileIds.has(fileId)) FILES.delete(fileId);
  });
  return toDetail(form);
}

/**
 * Tiếp nhận một lá đơn: chuyển sang Đang xét, cán bộ bấm thành người tiếp nhận và người xử lí,
 * xóa lí do của lần Yêu cầu bổ sung trước (bắt đầu lượt xét mới). Quyền và trạng thái đã được kiểm tra trước (canReceiveForm).
 * @param code     mã đơn
 * @param staffId  id cán bộ bấm Tiếp nhận
 * @returns        lá đơn sau khi tiếp nhận; không có đơn thì null
 */
export function receiveForm(code: string, staffId: string): FormDetail | null {
  const form = FORMS.find((candidate) => candidate.code === code);
  if (!form) return null;
  const receivedAt = vietnamNow();
  Object.assign(form, { status: 'xet', note: '', receiverId: staffId, receivedAt, handlerId: staffId, handlerSince: receivedAt });
  form.history.push({ action: 'receive', at: receivedAt, actorId: staffId, status: 'xet', note: '', toStaffId: null });
  return toDetail(form);
}

/**
 * Ra quyết định về một đơn Đang xét: chuyển sang Cần bổ sung, Đã duyệt hoặc Từ chối. Quyền và trạng thái đã được kiểm tra trước (canDecideOn).
 * Không đổi người xử lí và lần lưu gần nhất (updatedAt, là lần người nộp đơn lưu).
 * @param code      mã đơn
 * @param decision  quyết định: 'bs' · 'duyet' · 'tc' (cũng là trạng thái mới của đơn)
 * @param note      lí do (đã bỏ khoảng trắng đầu cuối, "" nếu không ghi); Duyệt thì bỏ qua lí do và xóa lí do cũ
 * @param staffId   id cán bộ ra quyết định (ghi lịch sử)
 * @returns         lá đơn sau khi ra quyết định; không có đơn thì null
 */
export function decideForm(code: string, decision: FormDecision, note: string, staffId: string): FormDetail | null {
  const form = FORMS.find((candidate) => candidate.code === code);
  if (!form) return null;
  const decidedAt = vietnamNow();
  const savedNote = decision === 'duyet' ? '' : note;
  Object.assign(form, { status: decision, note: savedNote, decidedAt });
  form.history.push({ action: DECISION_EVENT_ACTION[decision], at: decidedAt, actorId: staffId, status: decision, note: savedNote, toStaffId: null });
  return toDetail(form);
}

/**
 * Cán bộ có thể nhận một lá đơn khi Chuyển giao: mọi cán bộ trừ người đang xử lí đơn.
 * @param code  mã đơn
 * @returns     danh sách cán bộ; không có đơn thì null
 */
export function getTransferTargets(code: string): StaffRef[] | null {
  const form = FORMS.find((candidate) => candidate.code === code);
  if (!form) return null;
  return Object.entries(accounts)
    .filter(([id, account]) => id !== form.handlerId && can(account.role, 'decide'))
    .map(([id]) => personRef(id));
}

/**
 * Chuyển giao một lá đơn: cán bộ nhận thành người xử lí, mốc "Phụ trách từ" tính lại từ lúc này.
 * Người tiếp nhận, trạng thái, lí do không đổi. Quyền và trạng thái đã được kiểm tra trước (canTransferForm).
 * @param code       mã đơn
 * @param toStaffId  id cán bộ nhận
 * @param actorId    id cán bộ bấm Chuyển giao (ghi lịch sử)
 * @returns          lá đơn sau khi chuyển giao; không có đơn hoặc không có cán bộ đó thì null
 */
export function transferForm(code: string, toStaffId: string, actorId: string): FormDetail | null {
  const form = FORMS.find((candidate) => candidate.code === code);
  const toStaff = accounts[toStaffId];
  if (!form || !toStaff || !can(toStaff.role, 'decide')) return null;
  const handlerSince = vietnamNow();
  Object.assign(form, { handlerId: toStaffId, handlerSince });
  form.history.push({ action: 'transfer', at: handlerSince, actorId, status: form.status, note: '', toStaffId });
  return toDetail(form);
}

/* ---------- Tệp minh chứng ---------- */

/** Tệp đính kèm trong API giả: thông tin trả cho giao diện, nội dung, mã đơn chứa tệp. */
interface MockFile {
  ref: FileRef;
  content: File;
  formCode: string;
}

/** Các tệp đính kèm của mọi đơn, theo id. Giữ trong bộ nhớ, tải lại trang là mất. */
const FILES = new Map<string, MockFile>();

/**
 * Xóa một lá đơn kèm tệp và ghi chú nội bộ. Quyền và trạng thái đã được kiểm tra trước (canDeleteForm).
 * @param code  mã đơn
 */
export function deleteForm(code: string): void {
  FORMS = FORMS.filter((form) => form.code !== code);
  for (const [fileId, file] of FILES) if (file.formCode === code) FILES.delete(fileId);
  FORM_NOTES.delete(code);
}

/**
 * Lưu một tệp của một đơn.
 * @param content   nội dung tệp
 * @param formCode  mã đơn chứa tệp
 * @returns         FileRef có id ở máy chủ
 */
function saveFile(content: File, formCode: string): FileRef {
  const ref: FileRef = { id: `file-${crypto.randomUUID()}`, name: content.name, sizeBytes: content.size };
  FILES.set(ref.id, { ref, content, formCode });
  return ref;
}

/**
 * Các tệp đính kèm của một đơn đã lưu ở máy chủ (dùng trong test).
 * @param formCode  mã đơn
 * @returns         FileRef các tệp; không có thì []
 */
export function getFilesOfForm(formCode: string): FileRef[] {
  return [...FILES.values()].filter((file) => file.formCode === formCode).map((file) => file.ref);
}

/**
 * Nội dung một tệp, nếu người hỏi được xem: là người nộp đơn chứa tệp, hoặc được xem mọi đơn.
 * Tệp mẫu có sẵn (id 'seed-<mã đơn>' hoặc 'seed-<mã đơn>-<mã câu hỏi>') không có nội dung thật nên trả một PDF mẫu ghi tên tệp.
 * @param fileId  id tệp ở máy chủ
 * @param viewer  id và vai trò người đang đăng nhập
 * @returns       tệp; không có, hoặc không được xem, thì null
 */
export function getFileContent(fileId: string, viewer: { id: string; role: RoleId }): File | null {
  const stored = FILES.get(fileId);
  const seedCode = fileId.startsWith(SEED_FILE_ID_PREFIX) ? fileId.slice(SEED_FILE_ID_PREFIX.length) : null;
  const form = FORMS.find((candidate) => (stored ? candidate.code === stored.formCode : seedCode?.startsWith(candidate.code)));
  if (!form || (form.ownerId !== viewer.id && !can(viewer.role, 'viewAll'))) return null;
  if (stored) return stored.content;

  // Tệp mẫu: tìm tên tệp trong câu trả lời của đơn
  const sampleRef = fileRefsIn(form.formTypeSnapshot.sections, form.answers).find((file) => file.id === fileId);
  return sampleRef ? buildSamplePdf(sampleRef.name) : null;
}

/* ---------- Tệp tạm ---------- */

/** Tệp tạm trong API giả: người tải, nội dung. Chưa gắn vào đâu; tải lại trang là mất. */
interface MockTempUpload {
  userId: string;
  content: File;
}

/** Các tệp tạm, theo mã tệp tạm. */
const TEMP_UPLOADS = new Map<string, MockTempUpload>();

/**
 * Lưu một tệp tạm.
 * @param userId   người tải
 * @param content  nội dung tệp
 * @returns        tệp tạm (mã, tên, cỡ)
 */
export function saveTempUpload(userId: string, content: File): TempUpload {
  const id = crypto.randomUUID();
  TEMP_UPLOADS.set(id, { userId, content });
  return { id, name: content.name, size: content.size };
}

/**
 * Bỏ một tệp tạm của mình. Không có, của người khác: bỏ qua.
 * @param userId    người tải
 * @param uploadId  mã tệp tạm
 */
export function removeTempUpload(userId: string, uploadId: string): void {
  if (TEMP_UPLOADS.get(uploadId)?.userId === userId) TEMP_UPLOADS.delete(uploadId);
}

/**
 * Các tệp tạm của một người để gắn vào đơn (như TempUploadsService.take).
 * @param userId     người gửi form
 * @param uploadIds  mã tệp tạm theo id tạm của tệp trong câu trả lời
 * @returns          nội dung tệp theo id tạm; có mã trùng, không có, của người khác: null (422 UPLOAD_MESSAGES.gone)
 */
export function takeTempUploads(userId: string, uploadIds: Readonly<Record<string, string>>): Map<string, File> | null {
  const ids = Object.values(uploadIds);
  if (new Set(ids).size !== ids.length || ids.some((id) => TEMP_UPLOADS.get(id)?.userId !== userId)) return null;
  return new Map(Object.entries(uploadIds).map(([tempId, uploadId]) => [tempId, TEMP_UPLOADS.get(uploadId)!.content]));
}

/**
 * Gắn xong: tệp tạm thành tệp của đơn, bỏ khỏi chỗ tạm.
 * @param uploadIds  mã tệp tạm theo id tạm
 */
export function claimTempUploads(uploadIds: Readonly<Record<string, string>>): void {
  for (const uploadId of Object.values(uploadIds)) TEMP_UPLOADS.delete(uploadId);
}

/** Đưa tài khoản, lá đơn, tệp về ban đầu (dùng trong test). */
export function resetMockDb(): void {
  accounts = cloneSeed();
  FORMS = seedForms();
  FORM_TYPES = seedMockFormTypes();
  FILES.clear();
  TEMP_UPLOADS.clear();
  EXPORT_TEMPLATES = seedExportTemplates();
  FORM_NOTES.clear();
  resetBackups();
  holidays = [...HOLIDAYS_SEED];
  try {
    sessionStorage.removeItem(ACCOUNTS_KEY);
  } catch {
    // Không có sessionStorage (vd chạy test): bỏ qua
  }
}

/* ---------- Mẫu xuất file ---------- */

/** Mẫu xuất file trong API giả: thông tin trả cho giao diện và nội dung file .docx. */
interface MockExportTemplate {
  template: ExportTemplate;
  bytes: ArrayBuffer;
}

/**
 * Mẫu ban đầu: loại đơn chính của dữ liệu mẫu (SEED_EXPORT_TEMPLATE.formTypeId) có sẵn một mẫu.
 * @returns  mẫu theo mã loại đơn
 */
function seedExportTemplates(): Map<string, MockExportTemplate[]> {
  const binary = atob(SAMPLE_EXPORT_TEMPLATE_BASE64);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0)).buffer;
  const template: ExportTemplate = {
    id: SEED_EXPORT_TEMPLATE.id,
    purpose: 'form',
    name: SEED_EXPORT_TEMPLATE.name,
    fileName: SEED_EXPORT_TEMPLATE.fileName,
    sizeBytes: bytes.byteLength,
    uploadedAt: SEED_EXPORT_TEMPLATE.uploadedAt,
    uploadedBy: SEED_ACCOUNTS[SEED_EXPORT_TEMPLATE.uploadedById]!.name,
  };
  return new Map([[SEED_EXPORT_TEMPLATE.formTypeId, [{ template, bytes }]]]);
}

/** Mẫu xuất file theo mã loại đơn. Giữ trong bộ nhớ, tải lại trang là về ban đầu. */
let EXPORT_TEMPLATES = seedExportTemplates();

/**
 * Loại đơn có tồn tại không (để quản lí mẫu của nó).
 * @param formTypeId  mã loại đơn
 * @returns           true nếu có
 */
export function formTypeExists(formTypeId: string): boolean {
  return Boolean(findFormType(formTypeId));
}

/**
 * Các mẫu xuất file của một loại đơn, theo thứ tự tải lên.
 * @param formTypeId  mã loại đơn
 * @returns           thông tin các mẫu; không có thì []
 */
export function getExportTemplates(formTypeId: string): ExportTemplate[] {
  return (EXPORT_TEMPLATES.get(formTypeId) ?? []).map(({ template }) => ({ ...template }));
}

/**
 * Một mẫu xuất file kèm nội dung.
 * @param formTypeId  mã loại đơn
 * @param templateId  id mẫu
 * @returns           thông tin và nội dung; không có thì null
 */
export function findExportTemplate(formTypeId: string, templateId: string): { template: ExportTemplate; bytes: ArrayBuffer } | null {
  const stored = (EXPORT_TEMPLATES.get(formTypeId) ?? []).find(({ template }) => template.id === templateId);
  return stored ? { template: { ...stored.template }, bytes: stored.bytes } : null;
}

/**
 * Thêm mẫu xuất file (đã kiểm tra là .docx / .xlsx đọc được theo mục đích).
 * @param formTypeId  mã loại đơn
 * @param upload      mục đích, tên mẫu, tên file, nội dung file
 * @param staffId     cán bộ tải lên
 * @returns           thông tin mẫu mới
 */
export function addExportTemplate(
  formTypeId: string,
  upload: { purpose: ExportTemplate['purpose']; name: string; fileName: string; bytes: ArrayBuffer },
  staffId: string,
): ExportTemplate {
  const template: ExportTemplate = {
    id: `tpl-${crypto.randomUUID()}`,
    purpose: upload.purpose,
    name: upload.name,
    fileName: upload.fileName,
    sizeBytes: upload.bytes.byteLength,
    uploadedAt: vietnamNow(),
    uploadedBy: personRef(staffId).name,
  };
  EXPORT_TEMPLATES.set(formTypeId, [...(EXPORT_TEMPLATES.get(formTypeId) ?? []), { template, bytes: upload.bytes }]);
  return { ...template };
}

/**
 * Đổi tên một mẫu xuất file.
 * @param formTypeId  mã loại đơn
 * @param templateId  id mẫu
 * @param name        tên mới (đã bỏ khoảng trắng đầu cuối)
 * @returns           thông tin mẫu sau khi đổi; không có mẫu thì null
 */
export function renameExportTemplate(formTypeId: string, templateId: string, name: string): ExportTemplate | null {
  const stored = (EXPORT_TEMPLATES.get(formTypeId) ?? []).find(({ template }) => template.id === templateId);
  if (!stored) return null;
  stored.template = { ...stored.template, name };
  return { ...stored.template };
}

/**
 * Xóa một mẫu xuất file.
 * @param formTypeId  mã loại đơn
 * @param templateId  id mẫu
 * @returns           true nếu đã xóa; không có mẫu thì false
 */
export function deleteExportTemplate(formTypeId: string, templateId: string): boolean {
  const list = EXPORT_TEMPLATES.get(formTypeId) ?? [];
  const remaining = list.filter(({ template }) => template.id !== templateId);
  EXPORT_TEMPLATES.set(formTypeId, remaining);
  return remaining.length < list.length;
}

/**
 * Thông tin của một lá đơn để điền mẫu: người nộp đơn (CCCD đầy đủ, MSSV chính), cán bộ, câu trả lời.
 * @param code    mã đơn
 * @param viewer  người xuất file: phải là người nộp, hoặc được xem mọi đơn; bỏ trống = không kiểm tra (ví dụ cho Bảng mã của cán bộ)
 * @returns       source: thông tin để điền · formTypeId: loại đơn của đơn; không có đơn, hoặc không được xem, thì null
 */
export function getExportSource(code: string, viewer?: { id: string; role: RoleId }): { source: ExportSource; formTypeId: string } | null {
  const form = FORMS.find((candidate) => candidate.code === code);
  if (!form || (viewer && form.ownerId !== viewer.id && !can(viewer.role, 'viewAll'))) return null;
  return { source: toExportSource(form), formTypeId: form.formTypeId };
}

/**
 * Thông tin điền mẫu xuất danh sách đơn của một loại đơn: mọi lá đơn (cũ trước, kèm phiên bản lúc nộp), các phiên bản đã từng mở, tiền tố mã đơn.
 * @param formTypeId  mã loại đơn (đã biết là có)
 * @returns           forms: thông tin từng đơn + phiên bản · versions: số và tên các phiên bản không phải bản nháp, cũ trước · prefix: tiền tố mã đơn
 */
export function getFormListExportSources(formTypeId: string): {
  forms: Array<{ source: ExportSource; version: number }>;
  versions: Array<{ version: number; name: string }>;
  prefix: string;
} {
  const forms = FORMS.filter((form) => form.formTypeId === formTypeId).sort(
    (first, second) => first.submittedAt.localeCompare(second.submittedAt) || first.code.localeCompare(second.code),
  );
  const formType = findFormType(formTypeId);
  return {
    forms: forms.map((form) => ({ source: toExportSource(form), version: form.formTypeSnapshot.version })),
    versions: (formType?.versions ?? []).filter((version) => version.status !== 'draft').map(({ version, name }) => ({ version, name })),
    prefix: formType?.prefix ?? formTypeId,
  };
}

/**
 * Dữ liệu để thống kê câu trả lời của một loại đơn (thẻ Thống kê ở trình soạn).
 * @param formTypeId  mã loại đơn
 * @returns           các phiên bản đã từng mở kèm cấu trúc, mọi lá đơn của loại đơn; loại đơn không có thì null
 */
export function getFormTypeStatsSources(formTypeId: string): { versions: StatsVersionSource[]; forms: StatsFormSource[] } | null {
  const formType = findFormType(formTypeId);
  if (!formType) return null;
  return {
    versions: formType.versions.filter((version) => version.status !== 'draft').map(({ version, sections }) => ({ version, sections })),
    forms: FORMS.filter((form) => form.formTypeId === formTypeId).map((form) => ({
      code: form.code,
      version: form.formTypeSnapshot.version,
      status: form.status,
      submittedAt: form.submittedAt,
      answers: form.answers,
    })),
  };
}

/**
 * Dựng thông tin điền mẫu của một lá đơn.
 * @param form  lá đơn trong API giả
 * @returns     thông tin để điền
 */
function toExportSource(form: MockForm): ExportSource {
  const owner = getProfile(form.ownerId);
  const students = getStudents(form.ownerId);
  const mainStudent = students.find((student) => student.studentId === owner.mainStudentId) ?? students[0] ?? null;
  const decided = form.status === 'duyet' || form.status === 'tc';
  return {
    code: form.code,
    formTypeName: form.formTypeName,
    submittedAt: form.submittedAt,
    status: form.status,
    receiverName: staffOf(form.receiverId)?.name ?? null,
    handlerName: staffOf(form.handlerId)?.name ?? null,
    decidedAt: decided ? (form.decidedAt ?? form.updatedAt) : null,
    note: form.note,
    applicant: { name: owner.name, email: personRef(form.ownerId).email, phone: owner.phone, cccd: owner.cccd },
    mainStudent,
    sections: structuredClone(form.formTypeSnapshot.sections),
    answers: structuredClone(form.answers),
  };
}

/**
 * Ngày hôm nay theo giờ Việt Nam (mã {ngay_xuat}).
 * @returns  vd '2026-11-11'
 */
export function vietnamToday(): string {
  return vietnamNow().slice(0, 10);
}

/* ---------- Phiên đăng nhập ---------- */

/**
 * Dựng phiên đăng nhập của một tài khoản: người dùng (họ tên mới nhất) + vai trò hiện tại + đã bổ sung thông tin chưa.
 * @param userId  id tài khoản đang đăng nhập
 * @returns       phiên đăng nhập
 */
export function toSession(userId: string): Session {
  const account = getProfile(userId);
  return {
    user: { id: userId, email: account.email, name: account.name } satisfies SessionUser,
    role: account.role,
    profileCompleted: account.completed,
  };
}

/* JUST FOR DEMO: START · đăng nhập thử theo vai trò */
/**
 * Chọn tài khoản để đăng nhập thử một vai trò: tài khoản mẫu của vai trò đó; nếu Admin đã đổi vai trò của tài khoản mẫu
 * thì lấy tài khoản đầu tiên đang có vai trò này.
 * @param role  vai trò muốn đăng nhập
 * @returns     id tài khoản; không còn tài khoản nào có vai trò này thì null
 */
export function demoAccountFor(role: RoleId): string | null {
  if (accounts[DEMO_USER_IDS[role]]?.role === role) return DEMO_USER_IDS[role];
  return Object.entries(accounts).find(([, account]) => account.role === role)?.[0] ?? null;
}
/* JUST FOR DEMO: END */

/* Id tài khoản đang đăng nhập, lưu trong sessionStorage để tải lại trang không bị đăng xuất
   (giống cookie phiên của backend thật). Đóng tab là mất. */
const SESSION_KEY = 'mock-session-user';

/**
 * Đọc phiên đăng nhập hiện tại. Nhóm auth dùng API giả thì đọc phiên giả (vai trò lấy theo tài khoản, nên Admin đổi vai trò
 * thì phiên đổi theo); nhóm auth đã dùng API thật thì hỏi backend, không tự giữ phiên riêng.
 * @returns  Promise phiên (người dùng + vai trò); chưa đăng nhập thì null
 */
export async function readSession(): Promise<Session | null> {
  if (REAL_BACKEND_GROUPS.has('auth')) return readRealSession();

  // Đọc id đã lưu (trình duyệt chặn bộ nhớ thì coi như chưa đăng nhập)
  let userId: string | null = null;
  try {
    userId = sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }

  // Không còn tài khoản này thì coi như chưa đăng nhập
  if (!userId || !accounts[userId]) return null;
  return toSession(userId);
}

/**
 * Hỏi backend thật ai đang đăng nhập (GET /api/auth/me kèm cookie). Dùng bypass để MSW không chặn lại.
 * @returns  Promise phiên; chưa đăng nhập hoặc backend không trả lời thì null
 */
async function readRealSession(): Promise<Session | null> {
  try {
    const response = await fetch(bypass(`/api${ENDPOINTS.auth.me}`), { credentials: 'include' });
    return response.ok ? SessionSchema.parse(await response.json()) : null;
  } catch {
    return null;
  }
}

/**
 * Ghi hoặc xóa phiên đăng nhập giả.
 * @param userId  id tài khoản đăng nhập; null = đăng xuất
 */
export function writeSession(userId: string | null): void {
  try {
    if (userId) sessionStorage.setItem(SESSION_KEY, userId);
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Trình duyệt chặn bộ nhớ: phiên chỉ không giữ được khi tải lại trang
  }
}

/* ---------- Cấu hình email ---------- */


/** Cấu hình email đang dùng. */
let emailSettings: EmailSettings = structuredClone(EMAIL_SETTINGS_SEED);
/** Lần lưu cấu hình email gần nhất: lúc nào (giờ Việt Nam), cán bộ nào. */
let emailSettingsUpdate = { ...EMAIL_SETTINGS_SEED_UPDATE };

/**
 * Cấu hình email đang dùng.
 * @returns  bản sao (sửa bản sao không đổi dữ liệu giả)
 */
export function getEmailSettings(): EmailSettings {
  return structuredClone(emailSettings);
}

/**
 * Lần lưu cấu hình email gần nhất.
 * @returns  { updatedAt: giờ Việt Nam 'YYYY-MM-DDTHH:mm', updatedBy: cán bộ lưu }
 */
export function getEmailSettingsUpdate(): { updatedAt: string; updatedBy: StaffRef } {
  return { updatedAt: emailSettingsUpdate.updatedAt, updatedBy: staffOf(emailSettingsUpdate.updatedById)! };
}

/**
 * Lưu cả cấu hình email, ghi lại lúc lưu và người lưu.
 * @param settings  cấu hình mới (đã kiểm tra bằng EmailSettingsSchema)
 * @param staffId   cán bộ lưu
 * @returns         cấu hình sau khi lưu
 */
export function saveEmailSettings(settings: EmailSettings, staffId: string): EmailSettings {
  emailSettings = structuredClone(settings);
  emailSettingsUpdate = { updatedAt: vietnamNow(), updatedById: staffId };
  return getEmailSettings();
}

/* ---------- Sao lưu ---------- */

/** Nơi lưu trong API giả (không có backupCount, tính lúc trả về). */
type MockBackupTarget = Omit<BackupTarget, 'backupCount' | 'driveFolderUrl'>;

/** Lần sao lưu trong API giả: thêm id nơi lưu (null = tải về máy). */
type MockBackupRun = BackupRun & { targetId: string | null };

/** Bản sao lưu chạy xong sau chừng này mili giây (API giả không sao lưu thật). */
const MOCK_BACKUP_RUN_MS = 4000;

let backupTargets: MockBackupTarget[] = [];
/** Các lịch định kì, theo thứ tự thêm. */
let backupSchedules: BackupScheduleItem[] = structuredClone([...BACKUP_SCHEDULES_SEED]);
/** Lịch sử, mới nhất trước. */
let backupRuns: MockBackupRun[] = [];
/** Số tăng dần để sinh id nơi lưu, lần sao lưu. */
let backupSequence = 0;

/** Đưa sao lưu về ban đầu: nơi lưu, lịch mẫu, chưa có lần sao lưu nào. */
function resetBackups(): void {
  backupTargets = BACKUP_TARGETS_SEED.map((target) => ({ ...target, googleAccount: null, driveFolderId: null }));
  backupSchedules = structuredClone([...BACKUP_SCHEDULES_SEED]);
  backupRuns = [];
}
resetBackups();

/**
 * Giờ Việt Nam tới giây.
 * @returns  'YYYY-MM-DDTHH:mm:ss'
 */
function vietnamNowSeconds(): string {
  return new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 19);
}

/**
 * Tổng quan trang Sao lưu.
 * @returns  nơi lưu (kèm số bản đang có), lịch, lần tới, lần thành công gần nhất, đang chạy không, lịch sử
 */
export function getBackupsOverview(): BackupsResponse {
  const targets = backupTargets.map((target) => ({
    ...target,
    driveFolderUrl: null,
    backupCount: backupRuns.filter((run) => run.targetId === target.id && run.status === 'ok' && !run.pruned).length,
  }));
  return structuredClone({
    targets,
    schedules: backupSchedules,
    nextScheduledAt: nextScheduledAtOf(backupSchedules, vietnamNow()),
    lastSuccessAt: backupRuns.find((run) => run.status === 'ok')?.startedAt ?? null,
    running: backupRuns.some((run) => run.status === 'running'),
    googleDriveAvailable: true,
  });
}

/**
 * Mọi lần sao lưu (để handler tìm, lọc, sắp xếp, chia trang bằng applyListQuery).
 * @returns  lịch sử, mới nhất trước
 */
export function getBackupRuns(): BackupRun[] {
  return structuredClone(backupRuns.map(({ targetId: _targetId, ...run }) => run));
}

/** Các lần kết nối Google Drive chưa gắn vào nơi lưu (driveGrantId → người kết nối, email). */
const backupDriveGrants = new Map<string, { userId: string; email: string }>();

/**
 * Coi như đã kết nối một tài khoản Google Drive (API giả không gọi Google), chờ gắn vào nơi lưu khi bấm Lưu.
 * @param userId  người kết nối (chỉ người này dùng được)
 * @param email   tài khoản Google
 * @returns       driveGrantId
 */
export function createBackupDriveGrant(userId: string, email: string): string {
  const driveGrantId = `drive-grant-${++backupSequence}`;
  backupDriveGrants.set(driveGrantId, { userId, email });
  return driveGrantId;
}

/**
 * Lần kết nối Drive còn dùng được không (để mở Picker trước khi Lưu; không bỏ lần kết nối).
 * @param driveGrantId  id lần kết nối
 * @param userId        người đang chọn thư mục
 * @returns             true nếu có và của người này
 */
export function hasBackupDriveGrant(driveGrantId: string, userId: string): boolean {
  return backupDriveGrants.get(driveGrantId)?.userId === userId;
}

/**
 * Nơi lưu Drive đã kết nối tài khoản chưa (để mở Picker khi sửa).
 * @param targetId  id nơi lưu
 * @returns         'notFound' · 'notConnected' · 'connected'
 */
export function backupDriveTargetState(targetId: string): 'notFound' | 'notConnected' | 'connected' {
  const target = backupTargets.find((candidate) => candidate.id === targetId);
  if (!target) return 'notFound';
  return target.kind === 'googleDrive' && target.googleAccount ? 'connected' : 'notConnected';
}

/**
 * Thêm hoặc sửa một nơi lưu. Nơi lưu Google Drive phải có tài khoản (lần kết nối vừa làm, hoặc tài khoản cũ khi sửa nơi Drive đã kết nối)
 * và chỗ lưu (My Drive hoặc thư mục chọn bằng Picker; API giả không hỏi Drive, lấy tên giao diện gửi). Có tên thư mục mới thì coi như đã tạo
 * thư mục đó bên trong chỗ lưu.
 * @param input     thông tin nơi lưu (đã kiểm tra bằng BackupTargetInputSchema)
 * @param userId    người đang lưu
 * @param targetId  id nơi lưu cần sửa; không có = thêm mới
 * @returns         nơi lưu sau khi lưu; 'notFound' · 'duplicate' (trùng thư mục: máy chủ theo đường dẫn, Drive theo id) · 'connectFirst' (Drive chưa kết nối) · 'grantExpired'
 */
export function saveBackupTarget(
  input: BackupTargetInput,
  userId: string,
  targetId?: string,
): BackupTarget | 'notFound' | 'duplicate' | 'connectFirst' | 'grantExpired' {
  const { driveGrantId, driveFolderId: inputFolderId, newDriveFolderName, ...inputFields } = input;
  const existing = targetId ? backupTargets.find((target) => target.id === targetId) : undefined;
  if (targetId && !existing) return 'notFound';

  // Drive: thư mục mới (giả) bên trong chỗ lưu, hoặc chính chỗ lưu (My Drive mang tên cố định)
  const isDrive = inputFields.kind === 'googleDrive';
  const driveFolderId = !isDrive ? null : newDriveFolderName ? `demo-folder-${++backupSequence}` : (inputFolderId ?? null);
  const driveFolderName = newDriveFolderName || (inputFolderId === DRIVE_ROOT_FOLDER_ID ? DRIVE_ROOT_FOLDER_NAME : inputFields.folder);
  const fields = isDrive ? { ...inputFields, folder: driveFolderName } : inputFields;
  const isDuplicate = backupTargets.some(
    (target) =>
      target.id !== targetId &&
      target.kind === fields.kind &&
      (fields.kind === 'googleDrive' ? target.driveFolderId === driveFolderId : target.folder === fields.folder),
  );
  if (isDuplicate) return 'duplicate';

  // Tài khoản Google: kết nối mới, giữ tài khoản cũ, hoặc bỏ (kiểu thư mục máy chủ)
  let googleAccount: string | null = null;
  if (fields.kind === 'googleDrive') {
    const grant = driveGrantId ? backupDriveGrants.get(driveGrantId) : undefined;
    if (driveGrantId && (!grant || grant.userId !== userId)) return 'grantExpired';
    if (grant) backupDriveGrants.delete(driveGrantId!);
    googleAccount = grant?.email ?? (existing?.kind === 'googleDrive' ? existing.googleAccount : null);
    if (!googleAccount) return 'connectFirst';
  }

  const saved: MockBackupTarget = { ...fields, id: targetId ?? `backup-target-${++backupSequence}`, googleAccount, driveFolderId };
  backupTargets = existing ? backupTargets.map((target) => (target.id === targetId ? saved : target)) : [...backupTargets, saved];
  return getBackupsOverview().targets.find((target) => target.id === saved.id)!;
}

/**
 * Bỏ một nơi lưu; lịch không còn lưu vào đó (bản đã lưu và lịch sử giữ nguyên).
 * @param targetId  id nơi lưu
 * @returns         false khi không có nơi lưu đó
 */
export function removeBackupTarget(targetId: string): boolean {
  if (!backupTargets.some((target) => target.id === targetId)) return false;
  backupTargets = backupTargets.filter((target) => target.id !== targetId);
  backupSchedules = backupSchedules.map((schedule) => ({ ...schedule, targetIds: schedule.targetIds.filter((id) => id !== targetId) }));
  return true;
}

/**
 * Thêm hoặc sửa một lịch định kì.
 * @param schedule    lịch (đã kiểm tra bằng BackupScheduleSchema)
 * @param scheduleId  id lịch cần sửa; không có = thêm mới
 * @returns           tổng quan sau khi lưu; 'notFound' khi không có lịch đó; 'unknownTarget' khi lịch chọn nơi lưu không có
 */
export function saveBackupSchedule(schedule: BackupSchedule, scheduleId?: string): BackupsResponse | 'notFound' | 'unknownTarget' {
  if (scheduleId && !backupSchedules.some((existing) => existing.id === scheduleId)) return 'notFound';
  if (schedule.targetIds.some((id) => !backupTargets.some((target) => target.id === id))) return 'unknownTarget';
  const saved: BackupScheduleItem = { ...structuredClone(schedule), id: scheduleId ?? `backup-schedule-${++backupSequence}` };
  backupSchedules = scheduleId ? backupSchedules.map((existing) => (existing.id === scheduleId ? saved : existing)) : [...backupSchedules, saved];
  return getBackupsOverview();
}

/**
 * Bỏ một lịch định kì.
 * @param scheduleId  id lịch
 * @returns           tổng quan sau khi bỏ; 'notFound' khi không có lịch đó
 */
export function removeBackupSchedule(scheduleId: string): BackupsResponse | 'notFound' {
  if (!backupSchedules.some((schedule) => schedule.id === scheduleId)) return 'notFound';
  backupSchedules = backupSchedules.filter((schedule) => schedule.id !== scheduleId);
  return getBackupsOverview();
}

/**
 * Sao lưu ngay: một bản lưu vào các nơi đã chọn, mỗi nơi một dòng 'running'; vài giây sau thành công,
 * rồi xóa bớt bản cũ quá số bản giữ lại ở từng nơi.
 * @param targetIds  id các nơi lưu (đã kiểm tra: ít nhất một, không trùng)
 * @param staffId    người bấm
 * @returns          các lần sao lưu vừa bắt đầu; 'notFound' · 'busy' (đang có bản chạy) · 'driveNotConnected'
 */
export function startBackupRuns(targetIds: readonly string[], staffId: string): BackupRun[] | 'notFound' | 'busy' | 'driveNotConnected' {
  const targets = backupTargets.filter((candidate) => targetIds.includes(candidate.id));
  if (targets.length !== targetIds.length) return 'notFound';
  if (backupRuns.some((run) => run.status === 'running')) return 'busy';
  if (targets.some((target) => target.kind === 'googleDrive' && !target.googleAccount)) return 'driveNotConnected';

  // Các dòng đang chạy, cùng một tệp
  const startedAt = vietnamNowSeconds();
  const fileName = backupFileName(startedAt);
  const runs: MockBackupRun[] = targets.map((target) => ({
    id: `backup-run-${++backupSequence}`,
    startedAt,
    finishedAt: null,
    trigger: 'manual',
    startedBy: staffOf(staffId),
    targetId: target.id,
    targetName: target.name,
    targetKind: target.kind,
    fileName,
    sizeBytes: null,
    status: 'running',
    error: null,
    fileAvailable: false,
    driveFileUrl: null,
    pruned: false,
  }));
  backupRuns = [...runs, ...backupRuns];

  // Vài giây sau: xong, rồi xóa bớt bản cũ ở từng nơi
  const sizeBytes = 3_000_000 + Math.round(Math.random() * 2_000_000);
  setTimeout(() => {
    runs.forEach((run, index) => {
      const target = targets[index]!;
      Object.assign(run, {
        status: 'ok',
        finishedAt: vietnamNowSeconds(),
        sizeBytes,
        fileAvailable: target.kind === 'serverFolder',
        // Drive giả: đường dẫn tệp giả (mở ra Google báo không có tệp)
        driveFileUrl: target.kind === 'googleDrive' ? `https://drive.google.com/file/d/demo-${run.id}/view` : null,
      });
      backupRuns
        .filter((stored) => stored.targetId === target.id && stored.status === 'ok' && !stored.pruned)
        .slice(target.keepLatest)
        .forEach((stored) => Object.assign(stored, { pruned: true, fileAvailable: false, driveFileUrl: null }));
    });
  }, MOCK_BACKUP_RUN_MS);
  return structuredClone(runs.map(({ targetId: _targetId, ...run }) => run));
}

/**
 * Ghi một lần sao lưu tải về máy (xong ngay, không giữ tệp).
 * @param staffId  người bấm
 * @returns        tên tệp
 */
export function recordBackupDownload(staffId: string): string {
  const startedAt = vietnamNowSeconds();
  const fileName = backupFileName(startedAt);
  const run: MockBackupRun = {
    id: `backup-run-${++backupSequence}`,
    startedAt,
    finishedAt: startedAt,
    trigger: 'manual',
    startedBy: staffOf(staffId),
    targetId: null,
    targetName: 'Tải về máy',
    targetKind: 'download',
    fileName,
    sizeBytes: 4_200_000,
    status: 'ok',
    error: null,
    fileAvailable: false,
    driveFileUrl: null,
    pruned: false,
  };
  backupRuns = [run, ...backupRuns];
  return fileName;
}

/**
 * Tìm một lần sao lưu.
 * @param runId  id lần sao lưu
 * @returns      lần sao lưu; undefined khi không có
 */
export function findBackupRun(runId: string): BackupRun | undefined {
  return backupRuns.find((run) => run.id === runId);
}

/* ---------- Ghi chú nội bộ trên lá đơn ---------- */

/** Ghi chú theo mã đơn, cũ trước mới sau. Giữ trong bộ nhớ, tải lại trang là mất (chưa có ghi chú mẫu). */
const FORM_NOTES = new Map<string, FormNote[]>();

/** Số tăng dần để sinh id ghi chú. */
let nextFormNoteNumber = 1;

/**
 * Lá đơn có tồn tại không. Nhóm form đã dùng API thật thì hỏi backend (đơn nộp ở backend không có trong dữ liệu giả).
 * Gọi khi người hỏi đã là cán bộ (xem được mọi đơn), nên backend trả 200 nghĩa là có đơn.
 * @param code  mã đơn
 * @returns     Promise true nếu có đơn
 */
export async function formExists(code: string): Promise<boolean> {
  if (!REAL_BACKEND_GROUPS.has('form')) return FORMS.some((form) => form.code === code);
  try {
    const response = await fetch(bypass(`/api${formDetailPath(code)}`), { credentials: 'include' });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Các ghi chú của một lá đơn.
 * @param code  mã đơn
 * @returns     bản sao, cũ trước mới sau; chưa có thì []
 */
export function getFormNotes(code: string): FormNote[] {
  return structuredClone(FORM_NOTES.get(code) ?? []);
}

/**
 * Đếm ghi chú của một lá đơn (cột Ghi chú của bảng đơn).
 * @param code  mã đơn
 * @returns     số ghi chú; chưa có thì 0
 */
function countFormNotes(code: string): number {
  return FORM_NOTES.get(code)?.length ?? 0;
}

/**
 * Thêm một ghi chú vào cuối chuỗi.
 * @param code     mã đơn (đã biết là có)
 * @param content  nội dung (đã kiểm tra không trống)
 * @param author   cán bộ viết
 * @returns        ghi chú mới
 */
export function addFormNote(code: string, content: RichTextDoc, author: StaffRef): FormNote {
  const note: FormNote = { id: `note-${nextFormNoteNumber++}`, content: structuredClone(content), author, createdAt: vietnamNow(), editedAt: null };
  FORM_NOTES.set(code, [...(FORM_NOTES.get(code) ?? []), note]);
  return structuredClone(note);
}

/**
 * Tìm một ghi chú của lá đơn.
 * @param code    mã đơn
 * @param noteId  id ghi chú
 * @returns       bản sao ghi chú; không có thì null
 */
export function findFormNote(code: string, noteId: string): FormNote | null {
  const note = FORM_NOTES.get(code)?.find((candidate) => candidate.id === noteId);
  return note ? structuredClone(note) : null;
}

/**
 * Sửa nội dung một ghi chú, ghi lại lúc sửa.
 * @param code     mã đơn
 * @param noteId   id ghi chú (đã biết là có)
 * @param content  nội dung mới (đã kiểm tra không trống)
 * @returns        ghi chú sau khi sửa
 */
export function updateFormNote(code: string, noteId: string, content: RichTextDoc): FormNote {
  const notes = FORM_NOTES.get(code) ?? [];
  const updated = notes.map((note) => (note.id === noteId ? { ...note, content: structuredClone(content), editedAt: vietnamNow() } : note));
  FORM_NOTES.set(code, updated);
  return structuredClone(updated.find((note) => note.id === noteId)!);
}

/**
 * Xóa một ghi chú.
 * @param code    mã đơn
 * @param noteId  id ghi chú
 */
export function deleteFormNote(code: string, noteId: string): void {
  FORM_NOTES.set(code, (FORM_NOTES.get(code) ?? []).filter((note) => note.id !== noteId));
}

/* ---------- Ngày nghỉ ---------- */

/** Ngày nghỉ trong API giả: bắt đầu bằng ngày nghỉ mẫu 2026–2027. */
let holidays: Holiday[] = [...HOLIDAYS_SEED];

/** Số tăng dần để đặt id ngày nghỉ mới. */
let holidaySequence = 0;

/**
 * Mọi ngày nghỉ.
 * @returns  bản sao, sớm trước muộn sau
 */
export function getHolidays(): Holiday[] {
  return structuredClone(holidays).sort(compareHolidays);
}

/**
 * Thêm hoặc sửa một ngày nghỉ; không cho trùng ngày với ngày nghỉ khác.
 * @param input      ngày nghỉ (đã kiểm tra bằng HolidayInputSchema)
 * @param holidayId  id ngày nghỉ cần sửa; không có = thêm mới
 * @returns          ngày nghỉ sau khi lưu · 'notFound' · { overlaps: tên ngày nghỉ bị trùng }
 */
export function saveHoliday(input: HolidayInput, holidayId?: string): Holiday | 'notFound' | { overlaps: string } {
  if (holidayId && !holidays.some((holiday) => holiday.id === holidayId)) return 'notFound';
  const overlapping = findOverlappingHoliday(input, holidays, holidayId);
  if (overlapping) return { overlaps: overlapping.name };

  const saved: Holiday = { id: holidayId ?? `holiday-${++holidaySequence}`, ...input };
  holidays = holidayId ? holidays.map((holiday) => (holiday.id === holidayId ? saved : holiday)) : [...holidays, saved];
  return structuredClone(saved);
}

/**
 * Xóa một ngày nghỉ.
 * @param holidayId  id ngày nghỉ
 * @returns          ngày nghỉ vừa xóa; không có thì null
 */
export function deleteHoliday(holidayId: string): Holiday | null {
  const removed = holidays.find((holiday) => holiday.id === holidayId) ?? null;
  holidays = holidays.filter((holiday) => holiday.id !== holidayId);
  return removed;
}
