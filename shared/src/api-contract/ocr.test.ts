import { describe, expect, it } from 'vitest';
import { OCR_MESSAGES, OcrRegionRequestSchema, isPdfTextPage, needsOcr, ocrFileIssue, ocrIssue, type OcrPageScores } from './ocr';

/** Số đo một trang đạt cả ba ngưỡng. */
const goodPage = (page = 1): OcrPageScores => ({ page, kind: 'scan', hasText: true, confidence: 75, realWords: 80, coverage: 80 });

describe('needsOcr', () => {
  const checks = [{ id: 'ten', label: 'Họ tên', kind: 'text' as const }];

  it('chỉ đo ảnh, PDF ở câu có thông tin cần xác minh; Word có sẵn chữ, không đo', () => {
    expect(needsOcr({ checks }, 'cccd.JPG')).toBe(true);
    expect(needsOcr({ checks }, 'bang-diem.pdf')).toBe(true);
    expect(needsOcr({ checks }, 'don.docx')).toBe(false);
  });

  it('câu không có thông tin cần xác minh thì như cũ, không đọc', () => {
    expect(needsOcr({}, 'cccd.jpg')).toBe(false);
    expect(needsOcr({ checks: [] }, 'cccd.jpg')).toBe(false);
  });
});

describe('ocrIssue, ocrFileIssue', () => {
  it('ngưỡng 75 / 80 / 80, đúng ngưỡng là đạt', () => {
    expect(ocrIssue(goodPage())).toBeNull();
    expect(ocrIssue({ ...goodPage(), confidence: 74 })).toBe('unclear');
    expect(ocrIssue({ ...goodPage(), realWords: 79 })).toBe('unclear');
    expect(ocrIssue({ ...goodPage(), coverage: 79 })).toBe('missingText');
    expect(ocrIssue({ ...goodPage(), hasText: false })).toBe('noText');
  });

  it('tệp nhiều trang: báo trang đầu tiên không đạt', () => {
    const result = { pages: [goodPage(1), { ...goodPage(2), confidence: 50 }, { ...goodPage(3), hasText: false }] };
    expect(ocrFileIssue(result)).toEqual({ page: 2, kind: 'scan', issue: 'unclear' });
    expect(ocrFileIssue({ pages: [goodPage(1)] })).toBeNull();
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
