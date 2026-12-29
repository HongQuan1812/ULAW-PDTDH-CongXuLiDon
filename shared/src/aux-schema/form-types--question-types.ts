/* Các loại câu hỏi của loại đơn và thuộc tính của từng loại.
   Trình soạn loại đơn tạo câu hỏi theo các schema này; trang nộp đơn vẽ ô trả lời theo đó.
   Thêm loại câu hỏi mới: thêm vào QUESTION_TYPES, QUESTION_TYPE_LABEL, một schema bên dưới và QuestionSchema,
   rồi thêm cách kiểm tra câu trả lời trong validators/forms--answers.ts và giao diện trong web/src/features/form-renderer/. */
import { z } from 'zod';
import { RichTextDocSchema } from './rich-text';

export const QUESTION_TYPES = ['text', 'para', 'number', 'date', 'radio', 'check', 'select', 'file', 'table', 'info'] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

/** Tên hiện trong trình soạn loại đơn. */
export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  text: 'Trả lời ngắn',
  para: 'Đoạn văn',
  number: 'Số',
  date: 'Ngày',
  radio: 'Chọn một',
  check: 'Chọn nhiều',
  select: 'Danh sách thả xuống',
  file: 'Tải tệp',
  table: 'Bảng nhiều dòng',
  info: 'Khối thông báo (không cần trả lời)',
};

/** Mã dùng trong file Word, vd {mon}: chữ thường không dấu, số, gạch dưới. */
const TagSchema = z.string().regex(/^[a-z0-9_]+$/, 'Mã chỉ gồm chữ thường không dấu, số và dấu gạch dưới.');

/** Số lượng tối đa của từng lựa chọn, theo chữ của lựa chọn, vd { 'Lớp A': 50 }.
    Lựa chọn không có trong bảng này thì không giới hạn. Đếm theo phiên bản loại đơn (luật ở business-rules/forms--option-limits.ts). */
export const OptionLimitsSchema = z.record(z.string(), z.number().int().positive());
export type OptionLimits = z.infer<typeof OptionLimitsSchema>;

/* ---------- Phần chung của mọi câu hỏi ---------- */

const questionBase = {
  /** Định danh câu hỏi, không đổi khi sửa loại đơn; câu trả lời lưu theo id này */
  id: z.string().min(1),
  /** Nội dung câu hỏi */
  label: z.string(),
  /** Mô tả, gợi ý cho người nộp đơn */
  help: z.string().optional(),
  /** Bắt buộc trả lời */
  required: z.boolean().default(false),
  /** Mã dùng trong file Word; bỏ trống thì tự lấy theo nội dung câu hỏi */
  tag: TagSchema.optional(),
};

/* ---------- Minh chứng đi theo câu trả lời ---------- */

/** Tùy chọn của một key cần khớp, mọi key dùng chung: key của câu trả lời, của cột trong bảng, key thêm. */
export const EvidenceKeySchema = z.object({
  /** Nhãn câu hỏi: chữ in trên giấy trùng một nhãn trong list là đúng thông tin này, vd ['Điểm', 'Điểm thi', 'Mark'].
      Key tự đặt của minh chứng không có giá trị để so: trong khung có một trong các nhãn là khớp, vd ['Bảng điểm', 'Phiếu điểm'] */
  labels: z.array(z.string()),
  /** Các key cùng số thì phải trích chung một khung; bỏ trống = trích riêng */
  group: z.number().int().positive().optional(),
});
export type EvidenceKey = z.infer<typeof EvidenceKeySchema>;

/** Key người soạn tự thêm (key tự đặt), câu Tải tệp và minh chứng dùng chung. */
const AddedKeySchema = EvidenceKeySchema.extend({
  /** Định danh, không đổi khi sửa tên; đoạn trích ghi theo id này */
  id: z.string().min(1),
  /** Tên key, vd "Số CCCD", "Loại giấy tờ" */
  label: z.string(),
  /** Người soạn đang bỏ tick: giữ tên, nhãn trong trình soạn, người nộp không phải trích; bỏ trống = đang dùng */
  unused: z.literal(true).optional(),
});

/** Định danh trên giấy minh chứng, máy so với hồ sơ của đơn. */
export const EVIDENCE_IDENTITY_KINDS = ['name', 'studentId'] as const;
export type EvidenceIdentityKind = (typeof EVIDENCE_IDENTITY_KINDS)[number];

/** Tên định danh hiện cho người dùng. */
export const EVIDENCE_IDENTITY_LABEL: Record<EvidenceIdentityKind, string> = {
  name: 'Họ tên',
  studentId: 'MSSV',
};

/** Nhãn câu hỏi điền sẵn của từng định danh; người soạn thêm, xóa được. */
export const DEFAULT_IDENTITY_LABELS: Record<EvidenceIdentityKind, readonly string[]> = {
  name: ['Họ tên', 'Họ và tên'],
  studentId: ['MSSV', 'Mã số sinh viên', 'Mã sinh viên'],
};

/** Key thêm: thông tin trên giấy nằm ngoài câu trả lời. Định danh thì so với hồ sơ; key tự đặt thì tìm các nhãn của nó. */
export const EvidenceExtraKeySchema = z.discriminatedUnion('kind', [
  EvidenceKeySchema.extend({ kind: z.enum(EVIDENCE_IDENTITY_KINDS) }),
  AddedKeySchema.extend({ kind: z.literal('custom') }),
]);
export type EvidenceExtraKey = z.infer<typeof EvidenceExtraKeySchema>;

/** Tùy chọn minh chứng của một câu hỏi, mọi loại câu dùng chung. Câu không có trường này: không cần minh chứng. */
export const EvidenceSettingsSchema = z.object({
  /** Bắt buộc nộp minh chứng khi đã trả lời câu hỏi */
  required: z.boolean(),
  /** Cần khớp với câu trả lời: người nộp trích từng mục, máy so. false: chỉ tải tệp, cán bộ tự xem */
  hasKeys: z.boolean(),
  /** Key của câu trả lời; bỏ trống = không cần khớp. Câu Bảng thì mỗi cột một key (TableColumn.evidence) */
  answerKey: EvidenceKeySchema.optional(),
  /** Key thêm; bỏ trống = không có */
  extraKeys: z.array(EvidenceExtraKeySchema).optional(),
  /** Đuôi tệp được nhận, chữ thường, như câu Tải tệp */
  accept: z.array(z.string().regex(/^[a-z0-9]+$/)).min(1),
  /** Dung lượng tối đa mỗi tệp (MB) */
  maxMB: z.number().positive(),
});
export type EvidenceSettings = z.infer<typeof EvidenceSettingsSchema>;

/** Phần thêm của các loại câu bật được minh chứng (mọi loại trừ Tải tệp, Khối thông báo). */
const evidenceBase = { evidence: EvidenceSettingsSchema.optional() };

/* ---------- Từng loại câu hỏi ---------- */

/** Loại câu hỏi có chữ gợi ý trong ô (giống cột Chữ, cột Số của bảng). */
export const PLACEHOLDER_QUESTION_TYPES = ['text', 'para', 'number'] as const;

/** Trả lời ngắn, đoạn văn, số, ngày: phần chung, thêm chữ gợi ý trong ô (trừ câu Ngày, ô ngày đã ghi sẵn dd/mm/yyyy). */
const SimpleQuestionSchema = z.object({
  ...questionBase,
  ...evidenceBase,
  type: z.enum(['text', 'para', 'number', 'date']),
  /** Chữ mờ gợi ý trong ô, vd "VD: 2026 - 2027"; chỉ câu Trả lời ngắn, Đoạn văn, Số */
  placeholder: z.string().optional(),
});

/** Chọn một (radio), chọn nhiều (check), danh sách thả xuống (select). */
const ChoiceQuestionSchema = z.object({
  ...questionBase,
  ...evidenceBase,
  type: z.enum(['radio', 'check', 'select']),
  /** Các lựa chọn, theo thứ tự hiện */
  options: z.array(z.string().min(1)).min(1, 'Cần ít nhất một lựa chọn.'),
  /** Số lượng tối đa của từng lựa chọn; bỏ trống = mọi lựa chọn không giới hạn */
  optionLimits: OptionLimitsSchema.optional(),
});

/** Kiểu giá trị của một key: quyết định cách so chữ máy đọc với giá trị phải có (business-rules/forms--evidence-match.ts). */
export const CHECK_KINDS = ['text', 'number', 'date'] as const;
export type CheckKind = (typeof CHECK_KINDS)[number];

/** Đuôi tệp trích được đoạn trích: ảnh, PDF (kéo khung / bôi đen theo trang), Word .docx (bôi đen). Tệp đuôi khác (vd .doc cũ, trình xem không mở được) vẫn tải lên được nhưng không trích được. */
export const CITE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'pdf', 'docx'] as const;

/** Một key của câu Tải tệp, vd Họ tên, Số CCCD. Người nộp trích đúng một đoạn cho mỗi key; key cùng nhóm thì chung một khung.
    Loại đơn cũ chưa có list nhãn (labels) thì tên key là nhãn. */
export const FileCheckSchema = AddedKeySchema.partial({ labels: true });
export type FileCheck = z.infer<typeof FileCheckSchema>;

/** Tải tệp. */
const FileQuestionSchema = z.object({
  ...questionBase,
  type: z.literal('file'),
  /** Đuôi tệp được nhận, chữ thường, vd ['pdf', 'jpg', 'png'] */
  accept: z.array(z.string().regex(/^[a-z0-9]+$/)).min(1),
  /** Dung lượng tối đa mỗi tệp (MB) */
  maxMB: z.number().positive(),
  /** Các key phải trích trên tệp; bỏ trống = không cần trích đoạn nào */
  checks: z.array(FileCheckSchema).optional(),
});

/** Kiểu ô của một cột bảng: chữ, số, ngày, chọn. */
export const TABLE_COLUMN_TYPES = ['text', 'number', 'date', 'select'] as const;
export type TableColumnType = (typeof TABLE_COLUMN_TYPES)[number];

/** Tên kiểu cột hiện trong trình soạn loại đơn. */
export const TABLE_COLUMN_TYPE_LABEL: Record<TableColumnType, string> = {
  text: 'Chữ',
  number: 'Số',
  date: 'Ngày',
  select: 'Chọn',
};

/** Một cột của bảng nhiều dòng. */
export const TableColumnSchema = z.object({
  /** Tên cột */
  label: z.string().min(1),
  /** Mô tả nhỏ dưới tên cột */
  sub: z.string().optional(),
  /** Kiểu ô: chữ, số, ngày ('YYYY-MM-DD'), hoặc chọn một giá trị trong danh sách người soạn đặt sẵn */
  type: z.enum(TABLE_COLUMN_TYPES),
  /** Cột Chọn: các giá trị cho người nộp đơn chọn, theo thứ tự hiện (cột khác không có) */
  options: z.array(z.string().min(1)).min(1, 'Cột chọn cần ít nhất một lựa chọn.').optional(),
  /** Cột Chọn: số lượng tối đa của từng lựa chọn, mỗi dòng chọn giá trị đó tính một chỗ; bỏ trống = không giới hạn */
  optionLimits: OptionLimitsSchema.optional(),
  /** Cột Chọn có giới hạn: số tối đa tính riêng theo từng bộ giá trị của các cột này (thứ tự cột, kiểu nào cũng được),
      vd cột Lớp tính riêng theo cột Loại thì mỗi cặp Lớp – Loại tối đa N; bỏ trống = tính chung */
  limitGroupColumns: z.array(z.number().int().nonnegative()).optional(),
  /** Chữ mờ gợi ý trong ô */
  placeholder: z.string().optional(),
  /** Cột số: tính tổng ở chân bảng */
  sum: z.boolean().optional(),
  /** Đơn vị khi ghi tổng, vd "tín chỉ" → "tổng 6 tín chỉ" */
  sumLabel: z.string().optional(),
  /** Mã của cột trong file Word; bỏ trống thì lấy theo mã bảng + tên cột (columnTag) */
  tag: TagSchema.optional(),
  /** Key của cột khi bảng bật minh chứng cần khớp; bỏ trống = không cần trích cột này */
  evidence: EvidenceKeySchema.optional(),
});
export type TableColumn = z.infer<typeof TableColumnSchema>;

/** Bảng nhiều dòng: mỗi dòng một bộ giá trị theo các cột. */
const TableQuestionSchema = z.object({
  ...questionBase,
  ...evidenceBase,
  type: z.literal('table'),
  columns: z.array(TableColumnSchema).min(1, 'Bảng cần ít nhất một cột.'),
  /** Tên một dòng, vd "môn" → "+ Thêm môn", "3 môn" */
  rowName: z.string().min(1),
});

/** Màu nền của khối thông báo (bộ màu có sẵn, đã chỉnh cho cả nền sáng và nền tối). Không chọn = 'gray'. */
export const INFO_BLOCK_COLORS = ['gray', 'blue', 'green', 'yellow', 'red'] as const;
export type InfoBlockColor = (typeof INFO_BLOCK_COLORS)[number];

/** Tên màu hiện trong trình soạn loại đơn. */
export const INFO_BLOCK_COLOR_LABEL: Record<InfoBlockColor, string> = {
  gray: 'Xám',
  blue: 'Xanh dương',
  green: 'Xanh lá',
  yellow: 'Vàng',
  red: 'Đỏ',
};

/** Khối thông báo: chỉ có nội dung (văn bản có định dạng, tiêu đề nếu cần thì gõ "# " ngay trong nội dung), không cần trả lời. */
const InfoBlockSchema = z.object({
  id: z.string().min(1),
  type: z.literal('info'),
  /** Nội dung thông báo */
  content: RichTextDocSchema,
  /** Màu nền; bỏ trống = xám */
  color: z.enum(INFO_BLOCK_COLORS).optional(),
});

/** Một câu hỏi của loại đơn; trường `type` quyết định có thêm thuộc tính nào. */
export const QuestionSchema = z.discriminatedUnion('type', [
  SimpleQuestionSchema,
  ChoiceQuestionSchema,
  FileQuestionSchema,
  TableQuestionSchema,
  InfoBlockSchema,
]);
export type Question = z.infer<typeof QuestionSchema>;

/** Câu hỏi theo loại, vd QuestionOf<'table'> có columns, rowName. */
export type QuestionOf<Type extends QuestionType> = Question & { type: Type };

/** Câu hỏi cần trả lời (mọi loại trừ khối thông báo). */
export type AnswerableQuestion = Exclude<Question, { type: 'info' }>;

/** Câu hỏi bật được minh chứng (mọi loại trừ Tải tệp, Khối thông báo). */
export type EvidenceQuestion = Exclude<AnswerableQuestion, { type: 'file' }>;
