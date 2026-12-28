/* Loại đơn mẫu và các phiên bản của chúng. */
import type { FormType } from '../api-contract';
import { DEFAULT_IDENTITY_LABELS, type ColumnEvidence, type EvidenceSettings, type FormSection, type FormTypeStatus } from '../aux-schema';
import { FormTypeSchema } from '../api-contract';
import { cloneSeedValue } from './clone';
import { SCHOOL_FORM_TYPES_SEED } from './school-form-types';
import { addHours } from './time';

/** Thời gian xử lí tối đa của loại đơn ở dev (ngày làm việc), để thấy hạn xử lí đơn; loại đơn không có trong bảng thì DEV_DEFAULT_MAX_PROCESSING_DAYS.
    null = không có hạn, để thấy đơn không có hạn trông thế nào. Bản thật để trống, Phòng tự đặt. */
const DEV_MAX_PROCESSING_DAYS: Readonly<Record<string, number | null>> = { xmr: 10, dn: null };
const DEV_DEFAULT_MAX_PROCESSING_DAYS = 5;

/** Loại đơn có sẵn minh chứng đi theo câu trả lời ở dev, để thử trích và so khớp ngay. Bản thật để trống, người soạn loại đơn tự bật. */
const DEV_EVIDENCE_FORM_TYPE_ID = 'xmt';

/** Minh chứng của bảng học phần: bảng điểm, trích Họ tên và từng học phần (tên + điểm chung một khung).
    Không bật MSSV: sinh viên đã tốt nghiệp nên bảng điểm ghi MSSV khóa trước. */
const DEV_TABLE_EVIDENCE: EvidenceSettings = {
  required: true,
  hasKeys: true,
  identities: [{ kind: 'name', labels: [...DEFAULT_IDENTITY_LABELS.name] }],
  accept: ['pdf', 'jpg', 'png'],
  maxMB: 5,
};

/** Cột có key của bảng học phần, theo tên cột. */
const DEV_COLUMN_EVIDENCE: Readonly<Record<string, ColumnEvidence>> = {
  'Môn học, học phần': { labels: ['Môn học, học phần', 'Môn học', 'Học phần', 'Tên học phần', 'Tên môn học'], group: 1 },
  'Điểm học phần': { labels: ['Điểm học phần', 'Điểm', 'Điểm thi', 'Điểm hệ 10'], group: 1 },
};

/**
 * Bật minh chứng ở bảng học phần của loại đơn DEV_EVIDENCE_FORM_TYPE_ID, thay cho câu Tải tệp bảng điểm.
 * @param formTypeId  mã loại đơn
 * @param sections    các phần của loại đơn
 * @returns           các phần đã đổi, bỏ phần không còn câu hỏi; loại đơn khác: giữ nguyên
 */
function withDevEvidence(formTypeId: string, sections: readonly FormSection[]): FormSection[] {
  if (formTypeId !== DEV_EVIDENCE_FORM_TYPE_ID) return [...sections];
  return sections
    .map((section) => ({
      ...section,
      questions: section.questions
        .filter((question) => question.type !== 'file')
        .map((question) =>
          question.type === 'table'
            ? { ...question, evidence: DEV_TABLE_EVIDENCE, columns: question.columns.map((column) => (DEV_COLUMN_EVIDENCE[column.label] ? { ...column, evidence: DEV_COLUMN_EVIDENCE[column.label] } : column)) }
            : question,
        ),
    }))
    .filter((section) => section.questions.length);
}

/* Loại đơn ban đầu: các loại đơn thật theo mẫu Word (SCHOOL_FORM_TYPES_SEED), seed bản thật cũng dùng (trừ vài mã, xem production-form-types.ts).
   Ở dev mọi loại đơn đều Đang mở (bản thật để Nháp), để nộp thử được ngay, có hạn xử lí (bản thật để trống), một loại đơn có sẵn minh chứng đi theo câu trả lời. */
export const FORM_TYPE_SEED: readonly FormType[] = SCHOOL_FORM_TYPES_SEED.map((formType) =>
  FormTypeSchema.parse({ ...formType, sections: withDevEvidence(formType.id, formType.sections), status: 'open', maxProcessingDays: formType.id in DEV_MAX_PROCESSING_DAYS ? DEV_MAX_PROCESSING_DAYS[formType.id] : DEV_DEFAULT_MAX_PROCESSING_DAYS }),
);

/** Loại đơn chính của dữ liệu mẫu: có nhiều đơn nhất (đủ trang, đủ trạng thái), có sẵn mẫu xuất Word. */
export const MAIN_SEED_FORM_TYPE_ID = 'xmr';

/** Loại đơn có thêm phiên bản 1 cũ (Đã đóng), để thấy cách hiện nhiều phiên bản; phiên bản đang mở là 2. */
export const MULTI_VERSION_SEED_FORM_TYPE_ID = 'th';

/** Một phiên bản loại đơn mẫu: nội dung, trạng thái, lần lưu gần nhất (id cán bộ). */
export interface SeedFormTypeVersion {
  version: number;
  status: FormTypeStatus;
  name: string;
  description: string | null;
  sections: FormSection[];
  updatedAt: string;
  updatedById: string;
}

/** Một loại đơn mẫu: mã loại đơn, mã đơn, thời gian xử lí tối đa, các phiên bản (cũ trước, mới sau). */
export interface SeedFormType {
  id: string;
  prefix: string;
  /** Thời gian xử lí tối đa của loại đơn (mọi phiên bản), ngày làm việc; null = không có hạn */
  maxProcessingDays: number | null;
  versions: SeedFormTypeVersion[];
}

/**
 * Lần lưu gần nhất của loại đơn mẫu thứ i:
 * loại đơn đầu tiên lưu ngày 01/09/2026; các loại khác lùi dần mỗi loại 6 ngày, giờ lưu trong giờ hành chính, lần lượt 3 cán bộ mẫu.
 * @param i  vị trí trong FORM_TYPE_SEED
 * @returns  lúc lưu, id cán bộ lưu
 */
function seedUpdate(i: number): { updatedAt: string; updatedById: string } {
  if (i === 0) return { updatedAt: '2026-09-01T08:00', updatedById: 'cb-1' };
  return {
    updatedAt: `${addHours('2026-11-05T00:00', -(i - 1) * 144).slice(0, 10)}T${String(8 + ((i * 3) % 9)).padStart(2, '0')}:${String((i * 17) % 60).padStart(2, '0')}`,
    updatedById: `cb-${((i - 1) % 3) + 1}`,
  };
}

/**
 * Dựng các loại đơn ban đầu, mỗi loại một phiên bản (phiên bản 1) theo FORM_TYPE_SEED.
 * Riêng MULTI_VERSION_SEED_FORM_TYPE_ID có thêm phiên bản 1 cũ (Đã đóng, chỉ có phần đầu), để thấy cách hiện nhiều phiên bản.
 * @returns  các loại đơn
 */
export function seedFormTypes(): SeedFormType[] {
  return FORM_TYPE_SEED.map((formType, i) => {
    const { id, prefix, name, description, status, maxProcessingDays, sections } = cloneSeedValue(formType);
    const latest: SeedFormTypeVersion = { version: 1, status, name, description, sections, ...seedUpdate(i) };
    if (id !== MULTI_VERSION_SEED_FORM_TYPE_ID) return { id, prefix, maxProcessingDays, versions: [latest] };
    const firstVersion: SeedFormTypeVersion = {
      ...cloneSeedValue(latest),
      status: 'closed',
      sections: cloneSeedValue(sections.slice(0, 1)),
      updatedAt: '2026-08-14T09:30',
      updatedById: 'cb-2',
    };
    return { id, prefix, maxProcessingDays, versions: [firstVersion, { ...latest, version: 2 }] };
  });
}
