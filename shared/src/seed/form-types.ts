/* Loại đơn mẫu và các phiên bản của chúng. */
import type { FormType } from '../api-contract';
import { DEFAULT_IDENTITY_LABELS, type EvidenceSettings, type FormSection, type FormTypeStatus, type Question } from '../aux-schema';
import { evidenceTag } from '../business-rules/exports--tags';
import { BUILT_IN_LABELS } from '../business-rules/form-types--built-in-labels';
import { FormTypeSchema } from '../api-contract';
import { cloneSeedValue } from './clone';
import { SCHOOL_FORM_TYPES_SEED } from './school-form-types';
import { addHours } from './time';

/** Thời gian xử lí tối đa của loại đơn ở dev (ngày làm việc), để thấy hạn xử lí đơn; loại đơn không có trong bảng thì DEV_DEFAULT_MAX_PROCESSING_DAYS.
    null = không có hạn, để thấy đơn không có hạn trông thế nào. Bản thật để trống, Phòng tự đặt. */
const DEV_MAX_PROCESSING_DAYS: Readonly<Record<string, number | null>> = { xmr: 10, dn: null };
const DEV_DEFAULT_MAX_PROCESSING_DAYS = 5;

/**
 * Cả nhóm nhãn có sẵn (BUILT_IN_LABELS) chứa một nhãn.
 * @param label  một nhãn trong nhóm
 * @returns      các nhãn của nhóm
 * @throws       lỗi nếu không nhóm nào có nhãn này
 */
function labelsLike(label: string): string[] {
  const group = BUILT_IN_LABELS.find((labels) => labels.includes(label));
  if (!group) throw new Error(`Không có nhóm nhãn nào chứa "${label}"`);
  return [...group];
}

/** Cài đặt minh chứng của một loại đơn ở dev. */
interface DevEvidence {
  /** Câu bật minh chứng, theo id: key thêm, và key của câu trả lời (câu thường) hoặc của từng cột theo tên cột (câu Bảng; cùng một khung) */
  questions: Record<string, { extraKeys?: EvidenceSettings['extraKeys']; answerLabels?: string[]; columnLabels?: Record<string, string[]> }>;
  /** true: bỏ câu Tải tệp riêng, vì tệp đã nộp ở minh chứng của câu trên */
  replacesFileQuestion?: true;
}

/** Chỉ bật trích ở câu mà giấy tờ nộp kèm cũng ghi đúng thứ người nộp trả lời, để có cái mà so. Đơn khác chỉ tải tệp lên, cán bộ tự xem.
    Dev bật sẵn để thử trích và so khớp ngay. Bản thật để trống, người soạn loại đơn tự bật. */
const DEV_EVIDENCE: Readonly<Record<string, DevEvidence>> = {
  // Quyết định cho nghỉ học: so số quyết định
  tth: { questions: { 'so-quyet-dinh': { answerLabels: ['Số', 'Số quyết định', 'Quyết định số'] } } },
  // Biên lai: so ngày đóng. Không lấy nhãn Thời gian, Ngày giao dịch: chỗ đó ghi kèm giờ nên so sẽ ra Lệch, chặn oan
  dtm: { replacesFileQuestion: true, questions: { 'ngay-dong': { answerLabels: ['Ngày đóng học phí', 'Ngày đóng', 'Ngày nộp', 'Ngày thu', 'Ngày'] } } },
  // Bảng điểm: trích Họ tên và từng học phần (tên + điểm). Không bật MSSV: sinh viên đã tốt nghiệp nên bảng điểm ghi MSSV khóa trước
  xmt: {
    replacesFileQuestion: true,
    questions: {
      'hoc-phan': {
        extraKeys: [{ kind: 'name', labels: [...DEFAULT_IDENTITY_LABELS.name] }],
        columnLabels: { 'Môn học, học phần': ['Môn học, học phần', ...labelsLike('Môn học')], 'Điểm học phần': labelsLike('Điểm') },
      },
    },
  },
  // Hai đơn này không so họ tên với hồ sơ, để thử được bằng bảng điểm của bất kì ai
  xmr: {
    replacesFileQuestion: true,
    questions: { 'hoc-phan': { columnLabels: { 'Học phần đã hoàn thành': labelsLike('Môn học'), 'Điểm học phần': labelsLike('Điểm') } } },
  },
  cdct: {
    replacesFileQuestion: true,
    questions: { 'hoc-phan': { columnLabels: { 'Môn học, học phần': ['Môn học, học phần', ...labelsLike('Môn học')], 'Số tín chỉ': labelsLike('Số tín chỉ'), 'Điểm học phần': labelsLike('Điểm') } } },
  },
};

/** Mã phải đổi trong mẫu xuất đơn của dev, theo mã loại đơn: câu Tải tệp đã thành minh chứng của câu khác (DEV_EVIDENCE).
    Mẫu của XMT, XMR, CDCT không nhắc tới tệp nên không phải đổi. */
export const DEV_EXPORT_TAG_CHANGES: Readonly<Record<string, { from: string; to: string }>> = {
  dtm: { from: 'bien_lai_minh_chung_dong_hoc_phi', to: evidenceTag('ngay_dong_hoc_phi') },
};

/**
 * Bật minh chứng cho một loại đơn theo DEV_EVIDENCE.
 * @param formTypeId  mã loại đơn
 * @param sections    các phần của loại đơn
 * @returns           các phần đã đổi, bỏ phần không còn câu hỏi; loại đơn không có trong DEV_EVIDENCE: giữ nguyên
 */
function withDevEvidence(formTypeId: string, sections: readonly FormSection[]): FormSection[] {
  const setup = DEV_EVIDENCE[formTypeId];
  if (!setup) return [...sections];

  const withEvidence = (question: Question): Question => {
    if (question.type === 'info' || question.type === 'file') return question;
    const keys = setup.questions[question.id];
    if (!keys) return question;
    const evidence: EvidenceSettings = {
      hasKeys: true,
      ...(keys.answerLabels && { answerKey: { labels: keys.answerLabels } }),
      ...(keys.extraKeys && { extraKeys: keys.extraKeys }),
      accept: ['pdf', 'jpg', 'png'],
      maxMB: 5,
    };
    if (question.type !== 'table') return { ...question, evidence };
    const columns = question.columns.map((column) => {
      const labels = keys.columnLabels?.[column.label];
      return labels ? { ...column, evidence: { labels, group: 1 } } : column;
    });
    return { ...question, evidence, columns };
  };

  return sections
    .map((section) => ({ ...section, questions: section.questions.filter((question) => !(setup.replacesFileQuestion && question.type === 'file')).map(withEvidence) }))
    .filter((section) => section.questions.length);
}

/* Loại đơn ban đầu: các loại đơn thật theo mẫu Word (SCHOOL_FORM_TYPES_SEED), seed bản thật cũng dùng (trừ vài mã, xem production-form-types.ts).
   Ở dev mọi loại đơn đều Đang mở (bản thật để Nháp), để nộp thử được ngay, có hạn xử lí (bản thật để trống), vài loại đơn bật sẵn trích minh chứng (DEV_EVIDENCE). */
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
