import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { pdfPageTexts, withPdfFile } from '../ocr/pdf/pdf-pages';
import { docxToPdf } from './docx-to-pdf';

/** Máy chạy test có LibreOffice không; không có thì bỏ qua. */
const HAS_LIBREOFFICE = spawnSync('soffice', ['--version']).status === 0;

const TEMPLATE = new Uint8Array(readFileSync(new URL('../../../shared/src/seed/export-templates/xmr.docx', import.meta.url)));

/** Các thư mục tạm của việc đổi PDF còn sót lại. */
const leftovers = () => readdirSync(tmpdir()).filter((name) => name.startsWith('don-pdf-'));

describe.skipIf(!HAS_LIBREOFFICE)('docxToPdf', () => {
  it('ba file cùng lúc (hơn số được chạy cùng lúc): file nào cũng ra PDF có chữ tiếng Việt đủ dấu, không sót thư mục tạm', async () => {
    const before = leftovers();
    const pdfs = await Promise.all([TEMPLATE, TEMPLATE, TEMPLATE].map(docxToPdf));
    for (const pdf of pdfs) {
      const [firstPage] = await withPdfFile(pdf, pdfPageTexts);
      expect(firstPage!.normalize('NFC')).toContain('CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM');
    }
    expect(leftovers()).toEqual(before);
  }, 60_000);
});
