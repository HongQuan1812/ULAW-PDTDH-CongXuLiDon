/* HỢP ĐỒNG nhóm API đọc chữ trong ảnh (OCR, Tesseract tiếng Việt chạy trên máy chủ). Ảnh chỉ đọc rồi bỏ, không lưu.
   Ô tải tệp của đơn gọi lúc vừa chọn ảnh: có số đo dưới ngưỡng (OCR_MIN) thì không nhận ảnh, yêu cầu tải lại.
   Frontend và backend cùng theo file này. */
import { z } from 'zod';
import type { QuestionOf } from '../aux-schema/form-types--question-types';
import { fileExtension } from '../validators/files';

/* ---------- Đường dẫn (phần sau /api) ---------- */

export const OCR_ENDPOINTS = {
  /** POST multipart (một ảnh JPG / PNG ở trường UPLOAD_FORM_PARTS.file) → OcrResult */
  read: '/ocr',
} as const;

/* ---------- Schema ---------- */

/** Ngưỡng thấp nhất (0–100) để nhận ảnh, phải đạt cả ba. Đặt theo lần đo trên ảnh giấy tờ giả; chỉnh lại khi có ảnh thật. */
export const OCR_MIN = { confidence: 80, realWords: 85, coverage: 85 } as const;

/** Một số đo: 0–100, làm tròn xuống. */
const ScoreSchema = z.number().int().min(0).max(100);

/** Một trường dữ liệu trên giấy, vd key 'Ngày sinh', value '06/05/1993'. */
export const PaperFieldSchema = z.object({
  /** Nhãn như in trên giấy; hai trường giấy không ghi nhãn thì máy tự đặt (PAPER_KEYS) */
  key: z.string(),
  /** Giá trị; giấy để trống hoặc đọc sót: '' */
  value: z.string(),
  /** Độ tự tin của phần chữ đó; dưới OCR_MIN.confidence thì cần xem lại */
  confidence: ScoreSchema,
});
export type PaperField = z.infer<typeof PaperFieldSchema>;

/** Dữ liệu tách ra từ chữ trên giấy, dùng cho mọi loại giấy tờ. */
export const PaperDataSchema = z.object({
  fields: z.array(PaperFieldSchema),
  /** Mỗi bảng là các hàng, mỗi hàng là các ô trái sang phải; ô trống bị bỏ nên các hàng có thể lệch cột */
  tables: z.array(z.array(z.array(z.string()))),
  /** Các dòng không thuộc trường hay bảng nào */
  others: z.array(z.string()),
});
export type PaperData = z.infer<typeof PaperDataSchema>;

/** Tên hai trường máy tự đặt, vì giấy không ghi nhãn. */
export const PAPER_KEYS = { title: 'Loại giấy tờ', issuer: 'Nơi cấp' } as const;

/** Trả về từ POST /ocr. */
export const OcrResultSchema = z.object({
  /** Chữ đọc được, giữ xuống dòng; ảnh không có chữ: '' */
  text: z.string(),
  /** Độ tự tin của Tesseract, trung bình các từ, từ dài nặng hơn; không đọc được chữ nào: 0 */
  confidence: ScoreSchema,
  /** Phần từ đọc ra là từ có thật (âm tiết tiếng Việt, từ tiếng Anh); không tính số, mã, viết tắt. Thấp: chữ nát */
  realWords: ScoreSchema,
  /** Phần nét chữ trên ảnh đã được đọc ra. Thấp: bỏ sót chữ */
  coverage: ScoreSchema,
  /** Trường dữ liệu, bảng tách từ chữ đọc được */
  data: PaperDataSchema,
});
export type OcrResult = z.infer<typeof OcrResultSchema>;

/* ---------- Luật ---------- */

/** Đuôi tệp ảnh đọc được. */
const OCR_EXTENSIONS = ['jpg', 'jpeg', 'png'];

/**
 * Tệp có phải đọc chữ khi tải lên không. Câu hỏi chỉ nhận ảnh (vd Ảnh màu 2x3) là ảnh chân dung, không có chữ, nên không đọc.
 * @param question  câu hỏi tải tệp
 * @param fileName  tên tệp
 * @returns         true: ảnh ở câu hỏi nhận giấy tờ (có nhận thêm đuôi khác ảnh, vd PDF)
 */
export function needsOcr(question: Pick<QuestionOf<'file'>, 'accept'>, fileName: string): boolean {
  const acceptsDocuments = question.accept.some((extension) => !OCR_EXTENSIONS.includes(extension.toLowerCase()));
  return acceptsDocuments && OCR_EXTENSIONS.includes(fileExtension(fileName));
}

/** Vì sao ảnh không đạt: không có chữ · bỏ sót chữ · chữ nát, không chắc. */
export type OcrIssue = 'noText' | 'missingText' | 'unclear';

/**
 * Ảnh có đủ đọc được không.
 * @param result  kết quả đọc
 * @returns       lí do không nhận; đạt cả ba ngưỡng: null
 */
export function ocrIssue(result: OcrResult): OcrIssue | null {
  if (!result.text) return 'noText';
  if (result.confidence < OCR_MIN.confidence || result.realWords < OCR_MIN.realWords) return 'unclear';
  return result.coverage < OCR_MIN.coverage ? 'missingText' : null;
}

/* ---------- Câu thông báo ---------- */

/** Câu báo theo lí do không nhận ảnh. */
const OCR_ISSUE_TEXT: Record<OcrIssue, string> = {
  noText: 'không thấy chữ nào trong ảnh. Chụp lại giấy tờ rồi tải lên lại.',
  missingText: 'có phần chữ không đọc được. Chụp lại đủ sáng, thấy hết tờ giấy rồi tải lên lại.',
  unclear: 'chữ trong ảnh chưa đủ rõ. Chụp lại rõ nét, thẳng tờ giấy rồi tải lên lại.',
};

export const OCR_MESSAGES = {
  401: 'Bạn chưa đăng nhập.',
  /** Không có tệp, hoặc nội dung không phải JPG / PNG, ảnh hỏng (422) */
  422: 'Không đọc được ảnh. Hãy dùng ảnh JPG hoặc PNG khác.',
  /** Máy chủ chưa cài Tesseract, hoặc đọc quá lâu (503) */
  503: 'Chưa đọc được chữ trong ảnh. Thử tải lại sau ít phút.',
  /** Ảnh dưới ngưỡng, không nhận */
  rejected: (fileName: string, issue: OcrIssue) => `${fileName}: ${OCR_ISSUE_TEXT[issue]}`,
  /** Đọc lỗi, không nhận */
  failed: (fileName: string, reason: string) => `${fileName}: ${reason}`,
  /** Dòng ảnh đang đọc */
  reading: (fileName: string) => `Đang đọc chữ trong ${fileName}…`,
  /** Bấm gửi khi còn ảnh đang đọc */
  stillReading: 'Đang đọc chữ trong ảnh vừa chọn. Đợi xong rồi gửi.',
  /** Tiêu đề khối chữ đọc được */
  resultTitle: (fileName: string) => `Chữ đọc được trong ${fileName}`,
  /** Các số đo dưới tiêu đề */
  scores: (result: OcrResult) => `Độ tự tin ${result.confidence}% · Từ đúng cấu tạo ${result.realWords}% · Độ phủ chữ ${result.coverage}%`,
  noText: 'Không thấy chữ nào.',
  /** Tiêu đề phần trường dữ liệu tách được */
  fieldsTitle: 'Trường dữ liệu',
  /** Giá trị trống */
  emptyValue: '(trống)',
  /** Đánh dấu trường có độ tự tin thấp */
  checkAgain: 'cần xem lại',
  /** Số bảng tách được */
  tables: (tables: PaperData['tables']) => `Bảng: ${tables.length} · ${tables.reduce((sum, rows) => sum + rows.length, 0)} hàng`,
} as const;
