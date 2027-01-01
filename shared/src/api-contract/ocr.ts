/* HỢP ĐỒNG nhóm API đọc chữ trong tệp (OCR trên máy chủ: VietOCR đọc lúc tải lên, đo chất lượng từ chính chữ đó) cho đoạn trích minh chứng.
   Trình duyệt chỉ gửi mã tệp (tệp tạm đã tải lên, hoặc tệp của đơn đang sửa), không gửi lại nội dung tệp. Máy chủ đọc cả trang một lần lúc tải lên rồi lưu kết quả theo tệp.
   Chỉ dùng cho nơi phải trích (needsOcr): câu tải tệp có thông tin cần xác minh, minh chứng có key; còn lại không đọc.
   - Lúc chọn tệp: đo cách chụp, đọc chữ cả trang rồi đo chất lượng từng trang (ảnh: 1 trang), có trang không đạt thì không nhận tệp, yêu cầu tải lại; trang mờ, tối thì nhận kèm cảnh báo.
   - Lúc kéo khung: tra chữ (kèm nhãn minh chứng của từng ô) trong khung từ kết quả đã lưu, điền sẵn cho người nộp.
   Frontend và backend cùng theo file này. */
import { z } from 'zod';
import { CiteBoxSchema, CiteTurnSchema, MachineCellSchema } from '../aux-schema/forms--answers';
import { fileExtension } from '../validators/files';

/** Đuôi tệp cần đo chất lượng: ảnh, PDF. */
const OCR_EXTENSIONS = ['jpg', 'jpeg', 'png', 'pdf'];

/* ---------- Đường dẫn (phần sau /api) ---------- */

export const OCR_ENDPOINTS = {
  /** POST OcrCheckRequest (tệp tạm là ảnh JPG / PNG hoặc PDF) → OcrCheckResult. Có trang không đạt thì máy chủ xóa luôn tệp tạm */
  check: '/ocr',
  /** POST OcrRegionRequest (mã tệp, vị trí khung) → OcrRegionResult */
  region: '/ocr/region',
} as const;

/* ---------- Schema ---------- */

/** Loại trang: ảnh (tệp ảnh) · trang chữ (PDF có lớp chữ, đạt sẵn) · trang scan (PDF chỉ có hình, đo như ảnh). */
export const OCR_PAGE_KINDS = ['image', 'text', 'scan'] as const;
export type OcrPageKind = (typeof OCR_PAGE_KINDS)[number];

/** Vì sao trang không được nhận: tờ giấy nghiêng · chữ quá nhỏ · các dòng chữ dính nhau · không có chữ · bỏ sót chữ · chữ nát, không chắc. */
export const OCR_ISSUES = ['tilted', 'tinyText', 'mergedLines', 'noText', 'missingText', 'unclear'] as const;
export type OcrIssue = (typeof OCR_ISSUES)[number];

/** Trang vẫn nhận nhưng máy có thể đọc sai: chữ mờ · ảnh tối. */
export const OCR_WARNINGS = ['blurry', 'dark'] as const;
export type OcrWarning = (typeof OCR_WARNINGS)[number];

/** Kết quả kiểm một trang. */
export const OcrPageResultSchema = z.object({
  /** Trang, đếm từ 1; ảnh: 1 */
  page: z.number().int().min(1),
  kind: z.enum(OCR_PAGE_KINDS),
  /** Lí do không nhận; đạt: [] */
  issues: z.array(z.enum(OCR_ISSUES)),
  /** Cảnh báo, chỉ có ở trang đạt */
  warnings: z.array(z.enum(OCR_WARNINGS)),
});
export type OcrPageResult = z.infer<typeof OcrPageResultSchema>;

/** POST /ocr: tệp tạm cần đo. */
export const OcrCheckRequestSchema = z.object({
  /** mã tệp tạm (POST /uploads) của chính người gọi */
  uploadId: z.string().min(1),
});
export type OcrCheckRequest = z.infer<typeof OcrCheckRequestSchema>;

/** Trả về từ POST /ocr. */
export const OcrCheckResultSchema = z.object({
  /** Các trang đã kiểm; gặp trang không đạt thì dừng nên trang đó đứng cuối */
  pages: z.array(OcrPageResultSchema).min(1),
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

/** Số tệp nộp cùng chỗ gửi kèm nhiều nhất. */
export const OCR_MAX_BESIDE = 20;

/** POST /ocr/region: tệp và vị trí khung. */
export const OcrRegionRequestSchema = OcrRegionSchema.extend({
  source: OcrFileSourceSchema,
  /** Các tệp khác nộp cùng câu: bảng điểm chụp nhiều ảnh, ảnh không có header mượn tên cột ở ảnh có. Tệp nào không dùng được thì máy chủ bỏ qua */
  beside: z.array(OcrFileSourceSchema).max(OCR_MAX_BESIDE).optional(),
});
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
 * Tệp có phải đo chất lượng không: chỉ nơi phải trích, chỉ ảnh và PDF (Word có sẵn chữ, không cần đo).
 * @param needsCites  phải trích trên tệp: câu Tải tệp có thông tin cần xác minh, hoặc minh chứng có key
 * @param fileName    tên tệp
 * @returns           true: tệp ảnh / PDF ở nơi phải trích
 */
export function needsOcr(needsCites: boolean, fileName: string): boolean {
  return needsCites && OCR_EXTENSIONS.includes(fileExtension(fileName));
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

/** Trang đầu tiên không đạt của một tệp. */
export interface OcrFileIssue {
  page: number;
  kind: OcrPageKind;
  issue: OcrIssue;
}

/**
 * Tệp có nhận được không: mọi trang phải đạt.
 * @param result  kết quả kiểm các trang
 * @returns       trang đầu tiên không đạt; mọi trang đạt: null
 */
export function ocrFileIssue(result: OcrCheckResult): OcrFileIssue | null {
  for (const { page, kind, issues } of result.pages) {
    if (issues[0]) return { page, kind, issue: issues[0] };
  }
  return null;
}

/* ---------- Câu thông báo ---------- */

/** Câu báo theo lí do không nhận một ảnh. */
const OCR_ISSUE_TEXT: Record<OcrIssue, string> = {
  tilted: 'ảnh bị nghiêng. Chụp lại thẳng tờ giấy rồi tải lên lại.',
  tinyText: 'chữ quá nhỏ. Chụp gần hơn rồi tải lên lại.',
  mergedLines: 'các dòng chữ bị nghiêng hoặc cong nên dính vào nhau. Để tờ giấy phẳng, chụp thẳng rồi tải lên lại.',
  noText: 'không thấy chữ nào. Chụp lại giấy tờ rồi tải lên lại.',
  missingText: 'có phần chữ không đọc được. Chụp lại đủ sáng, thấy hết tờ giấy rồi tải lên lại.',
  unclear: 'chữ chưa đủ rõ. Chụp lại rõ nét, thẳng tờ giấy rồi tải lên lại.',
};

/** Trang PDF bị gì, ghi sau số trang. */
const PAGE_ISSUE_TEXT: Record<OcrIssue, string> = {
  tilted: 'bị nghiêng',
  tinyText: 'có chữ quá nhỏ',
  mergedLines: 'có các dòng chữ bị nghiêng hoặc cong nên dính vào nhau',
  noText: 'không thấy chữ nào',
  missingText: 'có phần chữ không đọc được',
  unclear: 'có chữ chưa đủ rõ',
};

/** Ảnh, trang bị cảnh báo gì. */
const OCR_WARNING_TEXT: Record<OcrWarning, string> = { blurry: 'hơi mờ', dark: 'hơi tối' };

/** Khung báo sau khi kiểm một tệp. */
export interface OcrNotice {
  /** 'rejected' tệp không được nhận · 'warning' đã nhận nhưng máy có thể đọc sai */
  tone: 'rejected' | 'warning';
  /** Câu in đậm đứng đầu */
  title: string;
  /** Các trang chưa rõ của PDF, vd 'Trang 3: hơi mờ'; ảnh, tệp không nhận: [] */
  pageLines: string[];
  /** Bị gì, phải làm gì */
  detail: string;
  /** Chữ của hai nút; nút giữ tệp chỉ dùng khi 'warning' */
  keepLabel: string;
  retakeLabel: string;
}

/**
 * Khung báo cho người nộp theo kết quả kiểm tệp. PDF ghi số trang.
 * @param result  kết quả kiểm các trang
 * @returns       khung báo; mọi trang đạt, không cảnh báo: null
 */
export function ocrNotice(result: OcrCheckResult): OcrNotice | null {
  const isImage = result.pages[0]?.kind === 'image';
  const labels = isImage ? { keepLabel: 'Vẫn dùng ảnh này', retakeLabel: 'Chụp lại' } : { keepLabel: 'Vẫn dùng tệp này', retakeLabel: 'Tải tệp khác' };

  // Có trang không đạt: chỉ báo trang đó
  const fileIssue = ocrFileIssue(result);
  if (fileIssue) {
    const { page, issue } = fileIssue;
    return {
      tone: 'rejected',
      title: isImage ? 'Ảnh chưa nhận được:' : 'Tệp chưa nhận được:',
      pageLines: [],
      detail: isImage ? OCR_ISSUE_TEXT[issue] : `trang ${page} ${PAGE_ISSUE_TEXT[issue]}. Scan hoặc chụp lại trang này rồi tải tệp lên lại.`,
      ...labels,
    };
  }

  // Đạt hết mà có trang mờ, tối: liệt kê đủ các trang đó
  const warnedPages = result.pages.filter(({ warnings }) => warnings.length > 0);
  if (!warnedPages.length) return null;
  const describe = (warnings: OcrWarning[]) => warnings.map((warning) => OCR_WARNING_TEXT[warning]).join(' và ');
  if (!isImage) {
    return {
      tone: 'warning',
      title: 'Tệp đã nhận, nhưng có trang chưa rõ:',
      pageLines: warnedPages.map(({ page, warnings }) => `Trang ${page}: ${describe(warnings)}`),
      detail: 'Bạn vẫn nộp được, nhưng máy có thể đọc sai một số chỗ ở các trang này. Nếu được, hãy scan hoặc chụp lại cho rõ hơn.',
      ...labels,
    };
  }
  const { warnings } = warnedPages[0]!;
  const retakeTip = [warnings.includes('blurry') ? 'giữ chắc máy, ' : '', 'chụp lại', warnings.includes('dark') ? ' ở chỗ đủ sáng' : '', warnings.includes('blurry') ? ' cho rõ hơn' : ''].join('');
  return {
    tone: 'warning',
    title: `Ảnh đã nhận, nhưng ${describe(warnings)}.`,
    pageLines: [],
    detail: `Bạn vẫn nộp được, nhưng máy có thể đọc sai một số chỗ. Nếu được, hãy ${retakeTip}.`,
    ...labels,
  };
}

export const OCR_MESSAGES = {
  401: 'Bạn chưa đăng nhập.',
  /** Nội dung không phải JPG / PNG / PDF, tệp hỏng, vị trí khung sai (422). Tệp tạm hết hạn: UPLOAD_MESSAGES.gone (422) · tệp của đơn không có, không sửa được: FILE_MESSAGES.notFound (404) */
  422: 'Không đọc được tệp. Hãy dùng ảnh JPG, PNG hoặc tệp PDF khác.',
  /** ai-vietocr chưa bật, tắt hoặc lỗi, máy chủ chưa cài poppler, đọc quá lâu (503) */
  503: 'Chưa đọc được chữ trong tệp. Thử tải lại sau ít phút.',
  /** Đọc lỗi, không nhận */
  failed: (fileName: string, reason: string) => `${fileName}: ${reason}`,
  /** Dòng tệp đã tải lên, đang đo */
  reading: 'Đang kiểm tra chữ…',
  /** Bấm gửi khi còn tệp đang đo */
  stillReading: 'Đang kiểm tra chữ trong tệp vừa chọn. Đợi xong rồi gửi.',
} as const;
