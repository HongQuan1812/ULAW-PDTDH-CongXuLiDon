import { describe, expect, it } from 'vitest';
import { OCR_MESSAGES, OcrRegionRequestSchema, isPdfTextPage, needsOcr, ocrFileIssue, type OcrCheckResult, type OcrPageResult } from './ocr';

/** Kết quả kiểm một trang đạt. */
const goodPage = (page = 1): OcrPageResult => ({ page, kind: 'scan', issues: [], warnings: [] });

describe('needsOcr', () => {
  it('chỉ đo ảnh, PDF ở nơi phải trích; Word có sẵn chữ, không đo', () => {
    expect(needsOcr(true, 'cccd.JPG')).toBe(true);
    expect(needsOcr(true, 'bang-diem.pdf')).toBe(true);
    expect(needsOcr(true, 'don.docx')).toBe(false);
  });

  it('nơi không phải trích thì không đọc', () => {
    expect(needsOcr(false, 'cccd.jpg')).toBe(false);
  });
});

describe('ocrFileIssue', () => {
  it('tệp nhiều trang: báo trang đầu tiên không đạt', () => {
    const result: OcrCheckResult = { pages: [goodPage(1), { ...goodPage(2), issues: ['unclear'] }, { ...goodPage(3), issues: ['noText'] }] };
    expect(ocrFileIssue(result)).toEqual({ page: 2, kind: 'scan', issue: 'unclear' });
    expect(ocrFileIssue({ pages: [goodPage(1)] })).toBeNull();
  });

  it('trang chỉ bị cảnh báo thì vẫn nhận', () => {
    expect(ocrFileIssue({ pages: [{ ...goodPage(), warnings: ['blurry', 'dark'] }] })).toBeNull();
  });

  it('câu báo ghi số trang với PDF, không ghi với ảnh', () => {
    expect(OCR_MESSAGES.rejected('a.pdf', { page: 2, kind: 'scan', issue: 'unclear' })).toMatch(/^a\.pdf, trang 2: /);
    expect(OCR_MESSAGES.rejected('a.jpg', { page: 1, kind: 'image', issue: 'unclear' })).toMatch(/^a\.jpg: /);
  });
});

describe('OcrRegionRequestSchema', () => {
  it('khung phải nằm trong ảnh, góc xoay chỉ 0 / 90 / 180 / 270', () => {
    expect(OcrRegionRequestSchema.safeParse({ source: { uploadId: 'tam-1' }, page: 1, box: [10, 10, 30, 5], turn: 90 }).success).toBe(true);
    expect(OcrRegionRequestSchema.safeParse({ source: { fileId: 'file-1' }, page: 1, box: [10, 10, 30, 5], turn: 0 }).success).toBe(true);
    expect(OcrRegionRequestSchema.safeParse({ source: {}, page: 1, box: [10, 10, 30, 5], turn: 0 }).success).toBe(false);
    expect(OcrRegionRequestSchema.safeParse({ source: { uploadId: 'tam-1' }, page: 1, box: [80, 10, 30, 5], turn: 0 }).success).toBe(false);
    expect(OcrRegionRequestSchema.safeParse({ source: { uploadId: 'tam-1' }, page: 1, box: [10, 10, 0, 5], turn: 0 }).success).toBe(false);
    expect(OcrRegionRequestSchema.safeParse({ source: { uploadId: 'tam-1' }, page: 1, box: [10, 10, 30, 5], turn: 45 }).success).toBe(false);
  });
});

describe('isPdfTextPage', () => {
  it('lớp chữ có từ 10 chữ cái / chữ số là trang chữ; chỉ có số trang, kí hiệu là trang scan', () => {
    expect(isPdfTextPage('Họ và tên: Nguyễn A')).toBe(true);
    expect(isPdfTextPage('  12  \n')).toBe(false);
    expect(isPdfTextPage('-- . -- / --')).toBe(false);
    expect(isPdfTextPage('')).toBe(false);
  });
});
