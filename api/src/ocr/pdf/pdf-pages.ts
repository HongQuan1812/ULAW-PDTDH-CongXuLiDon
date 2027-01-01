/* Đọc tệp PDF bằng poppler (pdftotext, pdfimages, pdftoppm; cài trong image, xem api/Dockerfile): các từ của trang chữ, trang nào là trang scan, đổi một trang thành ảnh.
   Luôn lấy phần trang người xem thấy (-cropbox, như pdf.js) để khung kéo trên trình xem khớp với ô máy đọc.
   poppler cần tệp trên ổ đĩa: ghi tạm vào thư mục tạm của hệ thống, xong thì xóa. */
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCommand } from '../run-command';
import { isTextPage } from './page-kind';
import { parsePdfWords, type PdfWord } from './pdf-words';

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
 * Diện tích các ảnh đặt trên từng trang.
 * @param listing  bảng pdfimages -list in ra
 * @returns        trang (đếm từ 1) → tổng diện tích các ảnh, inch vuông; trang không có ảnh thì không có trong bảng
 */
export function imageAreas(listing: string): Map<number, number> {
  const areas = new Map<number, number>();
  // Hai dòng đầu là tên cột. Cột: trang, số, loại, rộng, cao (px), màu, kênh, bit, nén, làm mịn, object, ID, x-ppi, y-ppi
  for (const line of listing.split('\n').slice(2)) {
    const columns = line.trim().split(/\s+/);
    const [page, width, height, xPpi, yPpi] = [0, 3, 4, 12, 13].map((column) => Number(columns[column]));
    // Lớp trong suốt (smask) nằm chung chỗ với ảnh của nó, không tính hai lần
    if (!['image', 'stencil'].includes(columns[2] ?? '') || !xPpi || !yPpi) continue;
    areas.set(page!, (areas.get(page!) ?? 0) + (width! / xPpi) * (height! / yPpi));
  }
  return areas;
}

/**
 * Các từ của trang chữ, theo thứ tự trang.
 * @param pdfPath  đường dẫn tệp PDF (withPdfFile)
 * @returns        mỗi trang một phần tử: các từ (PdfWord, đơn vị điểm); trang scan: null
 * @throws         như pdfPageTexts
 */
export async function pdfTextPages(pdfPath: string): Promise<(PdfWord[] | null)[]> {
  const [html, listing] = await Promise.all([runCommand('pdftotext', ['-q', '-enc', 'UTF-8', '-cropbox', '-bbox', pdfPath, '-']), runCommand('pdfimages', ['-list', pdfPath])]);
  const areas = imageAreas(listing.toString('utf8'));
  return parsePdfWords(html.toString('utf8')).map(({ area, words }, index) => (isTextPage(words.map(({ text }) => text), (areas.get(index + 1) ?? 0) / area) ? words : null));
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
  return runCommand('pdftoppm', ['-q', '-f', String(page), '-l', String(page), '-r', String(dpi), '-png', '-singlefile', '-cropbox', pdfPath]);
}
