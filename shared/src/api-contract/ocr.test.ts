import { describe, expect, it } from 'vitest';
import { OcrRegionRequestSchema, isPdfTextPage, needsOcr, ocrFileIssue, ocrNotice, type OcrCheckResult, type OcrPageResult } from './ocr';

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
});

describe('ocrNotice', () => {
  const image = (page: Partial<OcrPageResult>): OcrCheckResult => ({ pages: [{ ...goodPage(), kind: 'image', ...page }] });

  it('đạt hết, không cảnh báo: không báo gì', () => {
    expect(ocrNotice({ pages: [goodPage(1), goodPage(2)] })).toBeNull();
  });

  it('không nhận: ảnh nói cách chụp lại, PDF nói đúng trang bị lỗi', () => {
    expect(ocrNotice(image({ issues: ['tilted'] }))).toMatchObject({ tone: 'rejected', title: 'Ảnh chưa nhận được:', detail: 'ảnh bị nghiêng. Chụp lại thẳng tờ giấy rồi tải lên lại.', retakeLabel: 'Chụp lại' });
    const pdf = { pages: [{ ...goodPage(1), warnings: ['blurry' as const] }, { ...goodPage(2), issues: ['tilted' as const] }] };
    expect(ocrNotice(pdf)).toMatchObject({ tone: 'rejected', pageLines: [], detail: 'trang 2 bị nghiêng. Scan hoặc chụp lại trang này rồi tải tệp lên lại.', retakeLabel: 'Tải tệp khác' });
  });

  it('ảnh mờ, tối: cách chụp lại theo từng lỗi, dính cả hai thì gộp một câu', () => {
    expect(ocrNotice(image({ warnings: ['blurry'] }))).toMatchObject({ tone: 'warning', title: 'Ảnh đã nhận, nhưng hơi mờ.', detail: expect.stringContaining('hãy giữ chắc máy, chụp lại cho rõ hơn.') });
    expect(ocrNotice(image({ warnings: ['dark'] }))).toMatchObject({ title: 'Ảnh đã nhận, nhưng hơi tối.', detail: expect.stringContaining('hãy chụp lại ở chỗ đủ sáng.') });
    expect(ocrNotice(image({ warnings: ['blurry', 'dark'] }))).toMatchObject({ title: 'Ảnh đã nhận, nhưng hơi mờ và hơi tối.', detail: expect.stringContaining('hãy giữ chắc máy, chụp lại ở chỗ đủ sáng cho rõ hơn.') });
  });

  it('PDF có trang mờ, tối: liệt kê đủ các trang, bỏ trang rõ', () => {
    const pdf = { pages: [goodPage(1), { ...goodPage(3), warnings: ['blurry' as const] }, { ...goodPage(4), warnings: ['blurry' as const, 'dark' as const] }] };
    expect(ocrNotice(pdf)).toMatchObject({ tone: 'warning', pageLines: ['Trang 3: hơi mờ', 'Trang 4: hơi mờ và hơi tối'], keepLabel: 'Vẫn dùng tệp này' });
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
