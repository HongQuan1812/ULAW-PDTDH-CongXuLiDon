/* Test nối tệp đã nộp vào sau tờ đơn: cần poppler (cài trong image), máy không có thì bỏ qua. */
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { attachFiles, imagePage, type AttachedFile } from '../src/exports/attach-files';
import { pdfPageTexts, renderPdfPage, withPdfFile } from '../src/ocr/pdf/pdf-pages';

const HAS_POPPLER = spawnSync('pdfunite', ['-v']).status === 0;

/** Ảnh một màu. */
const picture = (width: number, height: number, background: string) => sharp({ create: { width, height, channels: 3, background } }).jpeg().toBuffer();
const fileOf = (name: string, content: Buffer | null): AttachedFile => ({ name, read: async () => content });
/** Số trang, và khổ cùng màu giữa của một trang. */
const pageCount = (pdf: Buffer) => withPdfFile(pdf, async (pdfPath) => (await pdfPageTexts(pdfPath)).length);
async function lookOf(pdf: Buffer, page: number) {
  const image = sharp(await withPdfFile(pdf, (pdfPath) => renderPdfPage(pdfPath, page, 36)));
  const { data, info } = await image.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const middle = (Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2)) * info.channels;
  return { isWide: info.width > info.height, color: [...data.subarray(middle, middle + 3)].map((level) => (level > 128 ? 1 : 0)).join('') };
}

describe.skipIf(!HAS_POPPLER)('attachFiles', () => {
  it('mỗi ảnh một trang riêng đúng thứ tự, ảnh ngang thì trang ngang; PDF giữ đủ trang; không có tệp thì giữ nguyên tờ đơn', async () => {
    const formPdf = await attachFiles(await onePage('#fff'), []);
    expect(await pageCount(formPdf)).toBe(1);

    const twoPages = await attachFiles(await onePage('#00f'), [fileOf('x.png', await sharp({ create: { width: 80, height: 100, channels: 4, background: '#00f' } }).png().toBuffer())]);
    const pdf = await attachFiles(formPdf, [fileOf('doc.jpg', await picture(300, 400, '#f00')), fileOf('ngang.JPG', await picture(400, 300, '#0f0')), fileOf('hai-trang.PDF', twoPages)]);
    expect(await pageCount(pdf)).toBe(5);
    expect(await lookOf(pdf, 2)).toEqual({ isWide: false, color: '100' });
    expect(await lookOf(pdf, 3)).toEqual({ isWide: true, color: '010' });
    expect(await lookOf(pdf, 5)).toEqual({ isWide: false, color: '001' });
  });

  it('tệp hỏng, tệp mất nội dung: vẫn xuất được, chỗ đó là một trang báo', async () => {
    const pdf = await attachFiles(await onePage('#fff'), [fileOf('hong.jpg', Buffer.from('hỏng')), fileOf('hong.pdf', Buffer.from('hỏng')), fileOf('mat.pdf', null)]);
    expect(await pageCount(pdf)).toBe(4);
  });
});

/** PDF một trang có một ảnh màu, làm tờ đơn. */
async function onePage(background: string): Promise<Buffer> {
  return imagePage(sharp(await picture(300, 400, background)));
}
