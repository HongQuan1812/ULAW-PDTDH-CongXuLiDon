/* HỢP ĐỒNG nhóm API đọc chữ trong tệp (OCR trên máy chủ: VietOCR đọc lúc tải lên, đo chất lượng từ chính chữ đó) cho đoạn trích minh chứng.
   Trình duyệt chỉ gửi mã tệp (tệp tạm đã tải lên, hoặc tệp của đơn đang sửa), không gửi lại nội dung tệp. Máy chủ đọc cả trang một lần lúc tải lên rồi lưu kết quả theo tệp.
   Chỉ dùng cho câu tải tệp có thông tin cần xác minh (needsOcr); câu không có thì như cũ, không đọc.
   - Lúc chọn tệp: đọc chữ cả trang rồi đo chất lượng từng trang (ảnh: 1 trang), trang nào dưới ngưỡng (OCR_MIN) thì không nhận tệp, yêu cầu tải lại.
   - Lúc kéo khung: tra chữ (kèm nhãn minh chứng của từng ô) trong khung từ kết quả đã lưu, điền sẵn cho người nộp.
   Frontend và backend cùng theo file này. */
import { z } from 'zod';
import type { QuestionOf } from '../aux-schema/form-types--question-types';
import { CiteBoxSchema, CiteTurnSchema, MachineCellSchema } from '../aux-schema/forms--answers';
import { fileExtension } from '../validators/files';

/** Đuôi tệp cần đo chất lượng: ảnh, PDF. */
const OCR_EXTENSIONS = ['jpg', 'jpeg', 'png', 'pdf'];

/* ---------- Đường dẫn (phần sau /api) ---------- */

export const OCR_ENDPOINTS = {
  /** POST OcrCheckRequest (tệp tạm là ảnh JPG / PNG hoặc PDF) → OcrCheckResult. Dưới ngưỡng thì máy chủ xóa luôn tệp tạm */
  check: '/ocr',
  /** POST OcrRegionRequest (mã tệp, vị trí khung) → OcrRegionResult */
  region: '/ocr/region',
} as const;

/* ---------- Schema ---------- */

/** Ngưỡng thấp nhất (0–100) để nhận một trang, phải đạt cả ba. */
export const OCR_MIN = { confidence: 79, realWords: 80, coverage: 85 } as const;

/** Một số đo: 0–100, làm tròn xuống. */
const ScoreSchema = z.number().int().min(0).max(100);

/** Loại trang: ảnh (tệp ảnh) · trang chữ (PDF có lớp chữ, đạt sẵn) · trang scan (PDF chỉ có hình, đo như ảnh). */
export const OCR_PAGE_KINDS = ['image', 'text', 'scan'] as const;
export type OcrPageKind = (typeof OCR_PAGE_KINDS)[number];

/** Số đo một trang. */
export const OcrPageScoresSchema = z.object({
  /** Trang, đếm từ 1; ảnh: 1 */
  page: z.number().int().min(1),
  kind: z.enum(OCR_PAGE_KINDS),
  /** Có chữ không; trang chữ: true */
  hasText: z.boolean(),
  /** Độ tự tin của VietOCR, trung bình các từ, từ dài nặng hơn; trang chữ: 100 */
  confidence: ScoreSchema,
  /** Phần từ đọc ra là từ có thật (âm tiết tiếng Việt, từ tiếng Anh); không tính số, mã, viết tắt. Thấp: chữ nát; trang chữ: 100 */
  realWords: ScoreSchema,
  /** Phần nét chữ trên ảnh đã được đọc ra. Thấp: bỏ sót chữ; trang chữ: 100 */
  coverage: ScoreSchema,
});
export type OcrPageScores = z.infer<typeof OcrPageScoresSchema>;

/** POST /ocr: tệp tạm cần đo. */
export const OcrCheckRequestSchema = z.object({
  /** mã tệp tạm (POST /uploads) của chính người gọi */
  uploadId: z.string().min(1),
});
export type OcrCheckRequest = z.infer<typeof OcrCheckRequestSchema>;

/** Trả về từ POST /ocr. */
export const OcrCheckResultSchema = z.object({
  pages: z.array(OcrPageScoresSchema).min(1),
});
export type OcrCheckResult = z.infer<typeof OcrCheckResultSchema>;

/** Vị trí khung cần đọc chữ. */
export const OcrRegionSchema = z.object({
  /** Trang của PDF, đếm từ 1; ảnh: 1 */
  page: z.number().int().min(1).max(10_000),
  box: CiteBoxSchema,
  /** Góc người nộp đã xoay ảnh / trang lúc kéo khung */
  turn: CiteTurnSchema,
});
export type OcrRegion = z.infer<typeof OcrRegionSchema>;

/** Tệp chứa khung: tệp tạm của chính người gọi, hoặc tệp của đơn mà người gọi sửa được. */
export const OcrFileSourceSchema = z.union([z.object({ uploadId: z.string().min(1) }), z.object({ fileId: z.string().min(1) })]);
export type OcrFileSource = z.infer<typeof OcrFileSourceSchema>;

/** POST /ocr/region: tệp và vị trí khung. */
export const OcrRegionRequestSchema = OcrRegionSchema.extend({ source: OcrFileSourceSchema });
export type OcrRegionRequest = z.infer<typeof OcrRegionRequestSchema>;

/** Trả về từ POST /ocr/region (chỉ khung trên ảnh / trang scan; trang chữ thì bôi đen, không gọi). */
export const OcrRegionResultSchema = z.object({
  /** Chữ đọc được trong khung, mỗi hàng trên ảnh một dòng; không đọc được chữ nào: '' */
  text: z.string(),
  /** Các ô chữ trong khung kèm nhãn minh chứng; không có ô nào: [] */
  cells: z.array(MachineCellSchema),
});
export type OcrRegionResult = z.infer<typeof OcrRegionResultSchema>;

/* ---------- Luật ---------- */

/**
 * Tệp có phải đo chất lượng không: chỉ câu có thông tin cần xác minh, chỉ ảnh và PDF (Word có sẵn chữ, không cần đo).
 * Câu không có thông tin cần xác minh thì như cũ, không đọc tệp nào.
 * @param question  câu hỏi tải tệp
 * @param fileName  tên tệp
 * @returns         true: tệp ảnh / PDF ở câu có thông tin cần xác minh
 */
export function needsOcr(question: Pick<QuestionOf<'file'>, 'checks'>, fileName: string): boolean {
  return Boolean(question.checks?.length) && OCR_EXTENSIONS.includes(fileExtension(fileName));
}

/** Trang PDF có từ chừng này chữ cái / chữ số trong lớp chữ trở lên là trang chữ; ít hơn (trang scan, hoặc chỉ có số trang) là trang scan. */
const PDF_TEXT_PAGE_MIN_CHARS = 10;

/**
 * Phân loại một trang PDF theo lớp chữ. Máy chủ (pdftotext) và trình xem (pdf.js) cùng theo, để trang nào bôi đen, trang nào kéo khung khớp nhau.
 * @param pageText  chữ trong lớp chữ của trang
 * @returns         true: trang chữ (bôi đen, không cần đo) · false: trang scan (kéo khung, đo như ảnh)
 */
export function isPdfTextPage(pageText: string): boolean {
  return (pageText.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= PDF_TEXT_PAGE_MIN_CHARS;
}

/** Vì sao trang không đạt: không có chữ · bỏ sót chữ · chữ nát, không chắc. */
export type OcrIssue = 'noText' | 'missingText' | 'unclear';

/**
 * Một trang có đủ đọc được không.
 * @param scores  số đo trang
 * @returns       lí do không nhận; đạt cả ba ngưỡng: null
 */
export function ocrIssue(scores: OcrPageScores): OcrIssue | null {
  if (!scores.hasText) return 'noText';
  if (scores.confidence < OCR_MIN.confidence || scores.realWords < OCR_MIN.realWords) return 'unclear';
  return scores.coverage < OCR_MIN.coverage ? 'missingText' : null;
}

/** Trang đầu tiên không đạt của một tệp. */
export interface OcrFileIssue {
  page: number;
  kind: OcrPageKind;
  issue: OcrIssue;
}

/**
 * Tệp có nhận được không: mọi trang phải đạt.
 * @param result  số đo các trang
 * @returns       trang đầu tiên không đạt; mọi trang đạt: null
 */
export function ocrFileIssue(result: OcrCheckResult): OcrFileIssue | null {
  for (const scores of result.pages) {
    const issue = ocrIssue(scores);
    if (issue) return { page: scores.page, kind: scores.kind, issue };
  }
  return null;
}

/* ---------- Câu thông báo ---------- */

/** Câu báo theo lí do không nhận. */
const OCR_ISSUE_TEXT: Record<OcrIssue, string> = {
  noText: 'không thấy chữ nào. Chụp lại giấy tờ rồi tải lên lại.',
  missingText: 'có phần chữ không đọc được. Chụp lại đủ sáng, thấy hết tờ giấy rồi tải lên lại.',
  unclear: 'chữ chưa đủ rõ. Chụp lại rõ nét, thẳng tờ giấy rồi tải lên lại.',
};

export const OCR_MESSAGES = {
  401: 'Bạn chưa đăng nhập.',
  /** Nội dung không phải JPG / PNG / PDF, tệp hỏng, vị trí khung sai (422). Tệp tạm hết hạn: UPLOAD_MESSAGES.gone (422) · tệp của đơn không có, không sửa được: FILE_MESSAGES.notFound (404) */
  422: 'Không đọc được tệp. Hãy dùng ảnh JPG, PNG hoặc tệp PDF khác.',
  /** ai-vietocr chưa bật, tắt hoặc lỗi, máy chủ chưa cài poppler, đọc quá lâu (503) */
  503: 'Chưa đọc được chữ trong tệp. Thử tải lại sau ít phút.',
  /** Tệp dưới ngưỡng, không nhận; PDF ghi số trang, vd "a.pdf, trang 2: chữ chưa đủ rõ…" */
  rejected: (fileName: string, fileIssue: OcrFileIssue) =>
    `${fileName}${fileIssue.kind === 'image' ? '' : `, trang ${fileIssue.page}`}: ${OCR_ISSUE_TEXT[fileIssue.issue]}`,
  /** Đọc lỗi, không nhận */
  failed: (fileName: string, reason: string) => `${fileName}: ${reason}`,
  /** Dòng tệp đã tải lên, đang đo */
  reading: 'Đang kiểm tra chữ…',
  /** Bấm gửi khi còn tệp đang đo */
  stillReading: 'Đang kiểm tra chữ trong tệp vừa chọn. Đợi xong rồi gửi.',
} as const;
