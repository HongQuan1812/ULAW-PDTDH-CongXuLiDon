/* Câu trả lời của lá đơn: hình dạng dữ liệu (theo id câu hỏi) và vài hàm nhỏ đi kèm.
   Kiểm tra câu trả lời có đúng với câu hỏi không: xem validators/forms--answers.ts. */
import { z } from 'zod';
import type { AnswerableQuestion, Question } from './form-types--question-types';
import { EMPTY_RICH_TEXT_DOC, RichTextDocSchema } from './rich-text';

/* ---------- Câu trả lời ---------- */

/** Một ô của bảng nhiều dòng: chữ (cột chữ) hoặc số (cột số); null = ô số còn trống. */
export const TableCellSchema = z.union([z.string(), z.number(), z.null()]);
export type TableCell = z.infer<typeof TableCellSchema>;

/** Phần trăm của khung trên ảnh / trang. */
const PercentSchema = z.number().min(0).max(100);

/** Khung [x, y, rộng, cao] theo % của ảnh gốc / trang PDF (chưa xoay), nằm trong ảnh. */
export const CiteBoxSchema = z
  .tuple([PercentSchema, PercentSchema, PercentSchema, PercentSchema])
  .refine(([x, y, width, height]) => width > 0 && height > 0 && x + width <= 100.001 && y + height <= 100.001, { message: 'Khung phải nằm trong ảnh.' });
export type CiteBox = z.infer<typeof CiteBoxSchema>;

/** Góc người nộp đã xoay ảnh / trang (theo chiều kim đồng hồ) lúc trích; máy xoay vùng cắt theo góc này rồi mới đọc chữ. */
export const CiteTurnSchema = z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]);
export type CiteTurn = z.infer<typeof CiteTurnSchema>;

/** Chữ máy lấy được ở chỗ trích; máy chủ lấy lại từ tệp thật lúc gửi / sửa đơn, không tin chữ trình duyệt gửi. */
const MachineTextSchema = z.string().max(2000);

/** Một box chữ máy đọc trong khung, kèm nhãn minh chứng (chữ in trên giấy cho biết giá trị này là gì). */
export const MachineCellSchema = z.object({
  /** Hàng chữ chứa box, đếm từ trên xuống trong khung */
  row: z.number().int().nonnegative(),
  /** Giá trị, vd '8.4' */
  value: z.string(),
  /** Chữ cả box để hiện cho người xem, vd 'Họ tên: Nguyễn Văn A' khi value là 'Nguyễn Văn A'; bỏ trống = giống value */
  text: z.string().optional(),
  /** Nhãn minh chứng, vd ['ĐIỂM', 'LT']; trong bảng là từng mảnh của tên cột, theo thứ tự đọc; máy không tìm được hoặc không chắc thì [] */
  labels: z.array(z.string()),
  /** Box nằm trong bảng: so khớp được ghép các mảnh tên cột (business-rules/forms--evidence-match.ts) */
  inTable: z.boolean(),
  /** Box là tiêu đề của giấy, vd 'BẢNG ĐIỂM': so được với key có nhãn '#tiêu đề' (TITLE_LABEL); không phải thì bỏ trống */
  isTitle: z.literal(true).optional(),
  /** Cụm các box nằm sát nhau, cùng cột, có thể là một ô trên giấy bị xuống dòng: số thứ tự cụm, thứ tự đọc trong cụm. Box đứng một mình: bỏ trống */
  block: z.object({ id: z.number().int().nonnegative(), at: z.number().int().nonnegative() }).optional(),
});
export type MachineCell = z.infer<typeof MachineCellSchema>;

/** Phần máy lấy được ở chỗ trích, chung cho câu tải tệp và minh chứng. */
const machineBase = {
  machineText: MachineTextSchema,
  /** Các box trong khung; máy chủ ghi, không tin bản trình duyệt gửi. Bôi đen chữ thì chưa có: bỏ trống */
  cells: z.array(MachineCellSchema).optional(),
};

/** Phần chung của mọi đoạn trích trên câu tải tệp. */
const citeBase = {
  ...machineBase,
  /** Id thông tin cần xác minh (FileCheck) */
  checkId: z.string().min(1),
  /** Chữ người nộp ghi (điền sẵn bằng chữ máy lấy được, sửa được) */
  typedText: z.string().max(2000),
};

/** Chỗ trích kiểu kéo khung. */
const boxPlace = {
  kind: z.literal('box'),
  /** Trang của PDF, đếm từ 1; ảnh: 1 */
  page: z.number().int().min(1).max(10_000),
  box: CiteBoxSchema,
  turn: CiteTurnSchema,
};

/** Chỗ trích kiểu bôi đen chữ: chỉ còn ở đơn cũ (tệp Word, PDF), đơn mới chỉ kéo khung. */
const textPlace = {
  kind: z.literal('text'),
  /** Trang của PDF, đếm từ 1; Word không chia trang chắc chắn: 1 */
  page: z.number().int().min(1).max(10_000),
  /** Đoạn chữ bôi đen, như trong tệp */
  quote: z.string().min(1).max(2000),
  /** Đoạn này là lần xuất hiện thứ mấy (từ 0) của quote trong trang (PDF) / cả tệp (Word), để tô đúng chỗ khi chữ lặp lại */
  occurrence: z.number().int().min(0),
};

/** Đoạn trích kéo khung, trên ảnh, PDF: máy chủ tra chữ trong khung từ kết quả đọc cả trang. */
export const BoxCiteSchema = z.object({ ...citeBase, ...boxPlace });

/** Đoạn trích bôi đen chữ trên Word, PDF của đơn cũ: chữ máy lấy được chính là đoạn bôi đen. */
export const TextCiteSchema = z.object({ ...citeBase, ...textPlace });

/** Đoạn trích trên tệp cho một thông tin cần xác minh của câu tải tệp: kéo khung hoặc bôi đen chữ. */
export const FileCiteSchema = z.discriminatedUnion('kind', [BoxCiteSchema, TextCiteSchema]);
export type FileCite = z.infer<typeof FileCiteSchema>;
export type BoxCite = z.infer<typeof BoxCiteSchema>;
export type TextCite = z.infer<typeof TextCiteSchema>;

/** Phần chung của mọi tệp đã tải lên. */
const fileBase = {
  /** Định danh tệp ở máy chủ */
  id: z.string().min(1),
  /** Tên tệp lúc tải lên, vd 'bang-diem.pdf' */
  name: z.string().min(1),
  /** Dung lượng (byte) */
  sizeBytes: z.number().int().nonnegative(),
};

/** Một tệp đã tải lên, là câu trả lời của câu hỏi tải tệp. */
export const FileRefSchema = z.object({
  ...fileBase,
  /** Đoạn trích trên tệp này (câu có thông tin cần xác minh); không có: bỏ trống */
  cites: z.array(FileCiteSchema).optional(),
});
export type FileRef = z.infer<typeof FileRefSchema>;

/* ---------- Minh chứng đi theo câu trả lời ---------- */

/** Phần chung của đoạn trích minh chứng. */
const evidenceCiteBase = {
  ...machineBase,
  /** Các key của mục trích: một ô thì một key, nhóm cột đi đôi thì key của mọi cột trong nhóm (business-rules/forms--evidence-items.ts) */
  keys: z.array(z.string().min(1)).min(1),
  /** Key người soạn thêm → chữ người nộp nhập lúc trích, như typedText của câu Tải tệp; mục không có key đó: bỏ trống */
  typedTexts: z.record(z.string(), z.string().max(2000)).optional(),
};

/** Đoạn trích trên tệp minh chứng cho một mục trích: kéo khung hoặc bôi đen chữ. */
export const EvidenceCiteSchema = z.discriminatedUnion('kind', [
  z.object({ ...evidenceCiteBase, ...boxPlace }),
  z.object({ ...evidenceCiteBase, ...textPlace }),
]);
export type EvidenceCite = z.infer<typeof EvidenceCiteSchema>;

/** Một tệp minh chứng của một câu hỏi. */
export const EvidenceFileSchema = z.object({
  ...fileBase,
  /** Đoạn trích trên tệp này; không có: bỏ trống */
  cites: z.array(EvidenceCiteSchema).optional(),
});
export type EvidenceFile = z.infer<typeof EvidenceFileSchema>;

/** Minh chứng của lá đơn: id câu hỏi → các tệp. Tách khỏi câu trả lời nên hình dạng câu trả lời không đổi. */
export const FormEvidenceSchema = z.record(z.string(), z.array(EvidenceFileSchema));
export type FormEvidence = z.infer<typeof FormEvidenceSchema>;

/**
 * Câu trả lời của một câu hỏi, theo loại câu hỏi:
 * đoạn văn → văn bản có định dạng (RichTextDoc; đơn cũ có thể còn là chuỗi)
 * trả lời ngắn / ngày ('YYYY-MM-DD') / chọn một / danh sách → chuỗi ("" = chưa trả lời)
 * số → số (null = chưa trả lời) · chọn nhiều → các lựa chọn · tải tệp → các tệp đã tải lên (FileRef)
 * bảng nhiều dòng → các dòng, mỗi dòng một ô theo thứ tự cột
 */
export const AnswerValueSchema = z.union([
  z.string(),
  z.number(),
  z.null(),
  z.array(z.string()),
  z.array(FileRefSchema),
  z.array(z.array(TableCellSchema)),
  RichTextDocSchema,
]);
export type AnswerValue = z.infer<typeof AnswerValueSchema>;

/** Mọi câu trả lời của lá đơn, theo id câu hỏi. */
export const FormAnswersSchema = z.record(z.string(), AnswerValueSchema);
export type FormAnswers = z.infer<typeof FormAnswersSchema>;

/**
 * Câu trả lời trống của một câu hỏi (đơn mới).
 * @param question  câu hỏi cần trả lời
 * @returns         "" · null (số) · [] (chọn nhiều, tải tệp, bảng) · văn bản trống (đoạn văn)
 */
export function emptyAnswer(question: AnswerableQuestion): AnswerValue {
  if (question.type === 'number') return null;
  if (question.type === 'check' || question.type === 'file' || question.type === 'table') return [];
  if (question.type === 'para') return EMPTY_RICH_TEXT_DOC;
  return '';
}

/**
 * Câu hỏi có cần trả lời không (khối thông báo thì không).
 * @param question  câu hỏi
 * @returns         true nếu là câu hỏi cần trả lời
 */
export function isAnswerable(question: Question): question is AnswerableQuestion {
  return question.type !== 'info';
}
