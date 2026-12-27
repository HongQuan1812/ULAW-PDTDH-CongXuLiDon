/* Đọc tệp PDF bằng poppler (pdftotext, pdftoppm; cài trong image, xem api/Dockerfile): chữ từng trang để phân loại trang chữ / trang scan, đổi một trang thành ảnh để đo, đọc chữ như ảnh.
   poppler cần tệp trên ổ đĩa: ghi tạm vào thư mục tạm của hệ thống, xong thì xóa. */
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCommand } from '../run-command';

/** Dấu ngắt trang pdftotext in ra cuối mỗi trang. */
const PAGE_BREAK = '\f';

/**
 * Ghi PDF ra thư mục tạm, làm việc với tệp đó rồi xóa.
 * @param content  nội dung PDF
 * @param task     việc cần làm, nhận đường dẫn tệp
 * @returns        kết quả của task
 */
export async function withPdfFile<T>(content: Buffer, task: (pdfPath: string) => Promise<T>): Promise<T> {
  const folder = await mkdtemp(join(tmpdir(), 'ocr-pdf-'));
  try {
    const pdfPath = join(folder, 'file.pdf');
    await writeFile(pdfPath, content);
    return await task(pdfPath);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/**
 * Tách kết quả của pdftotext thành từng trang.
 * @param output  chữ pdftotext in ra, mỗi trang kết thúc bằng dấu ngắt trang
 * @returns       chữ từng trang, theo thứ tự trang; trang không có lớp chữ: ''
 */
export function splitPdfPages(output: string): string[] {
  const pages = output.split(PAGE_BREAK);
  // Sau dấu ngắt của trang cuối không còn trang nào
  if (pages.length > 1 && !pages.at(-1)!.trim()) pages.pop();
  return pages;
}

/**
 * Chữ trong lớp chữ của từng trang.
 * @param pdfPath  đường dẫn tệp PDF (withPdfFile)
 * @returns        chữ từng trang, theo thứ tự trang
 * @throws         ApiException 422 tệp hỏng · 503 chưa cài poppler, đọc quá lâu
 */
export async function pdfPageTexts(pdfPath: string): Promise<string[]> {
  const output = await runCommand('pdftotext', ['-q', '-enc', 'UTF-8', pdfPath, '-']);
  return splitPdfPages(output.toString('utf8'));
}

/**
 * Đổi một trang thành ảnh PNG.
 * @param pdfPath  đường dẫn tệp PDF (withPdfFile)
 * @param page     trang, đếm từ 1
 * @param dpi      độ phân giải
 * @returns        ảnh PNG của trang, chưa xoay
 * @throws         như pdfPageTexts; trang không có: 422
 */
export function renderPdfPage(pdfPath: string, page: number, dpi: number): Promise<Buffer> {
  return runCommand('pdftoppm', ['-q', '-f', String(page), '-l', String(page), '-r', String(dpi), '-png', '-singlefile', pdfPath]);
}
