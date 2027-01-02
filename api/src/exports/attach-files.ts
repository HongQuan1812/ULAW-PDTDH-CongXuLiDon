/* Nối các tệp người nộp đã tải lên vào sau tờ đơn PDF: mỗi ảnh một trang A4, tệp PDF giữ nguyên các trang của nó.
   Dùng poppler (pdfunite, pdftoppm; cài trong image, xem api/Dockerfile) và sharp. */
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Logger } from '@nestjs/common';
import sharp, { type Sharp } from 'sharp';
import { pdfPageTexts, renderPdfPage } from '../ocr/pdf/pdf-pages';
import { runCommand } from '../ocr/run-command';

/** Một tệp cần nối. */
export interface AttachedFile {
  name: string;
  /** Đọc nội dung tệp; null: không còn nội dung trên ổ đĩa */
  read: () => Promise<Buffer | null>;
}

/** Khổ A4 dọc và lề của trang ảnh, đơn vị point (1/72 inch). */
const A4_SHORT = 595;
const A4_LONG = 842;
const MARGIN = 24;

/** Cạnh dài tối đa của ảnh đặt vào trang (px), khoảng 200 dpi trên A4: in ra vẫn rõ mà file không quá nặng. */
const MAX_IMAGE_SIDE = 2200;
const JPEG_QUALITY = 82;

/** Độ phân giải khi phải đổi trang PDF thành ảnh (tệp PDF không nối thẳng được, vd có khóa chỉnh sửa). */
const RENDER_DPI = 200;

const logger = new Logger('AttachFiles');

/**
 * Dựng file PDF một trang chứa một ảnh, canh giữa; ảnh ngang thì trang A4 ngang.
 * @param image  ảnh (sharp), còn hướng chụp ghi trong tệp
 * @returns      nội dung file PDF
 * @throws       Error không đọc được ảnh
 */
export async function imagePage(image: Sharp): Promise<Buffer> {
  // Xoay theo hướng chụp, nền trong suốt thành trắng, thu nhỏ rồi nén JPEG (PDF nhận thẳng dữ liệu JPEG)
  const { data: jpeg, info } = await image
    .autoOrient()
    .flatten({ background: '#fff' })
    .resize({ width: MAX_IMAGE_SIDE, height: MAX_IMAGE_SIDE, fit: 'inside', withoutEnlargement: true })
    .toColourspace('srgb')
    .jpeg({ quality: JPEG_QUALITY })
    .toBuffer({ resolveWithObject: true });

  // Khổ trang theo chiều ảnh; ảnh vừa khít phần trong lề
  const [pageWidth, pageHeight] = info.width > info.height ? [A4_LONG, A4_SHORT] : [A4_SHORT, A4_LONG];
  const scale = Math.min((pageWidth - 2 * MARGIN) / info.width, (pageHeight - 2 * MARGIN) / info.height);
  const [width, height] = [info.width * scale, info.height * scale];
  const placement = `q ${width.toFixed(2)} 0 0 ${height.toFixed(2)} ${((pageWidth - width) / 2).toFixed(2)} ${((pageHeight - height) / 2).toFixed(2)} cm /Anh Do Q`;

  // Các đối tượng của file PDF, rồi bảng vị trí (xref) của chúng
  const colorSpace = info.channels === 1 ? '/DeviceGray' : '/DeviceRGB';
  const objects: Buffer[] = [
    Buffer.from('<< /Type /Catalog /Pages 2 0 R >>'),
    Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
    Buffer.from(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Anh 5 0 R >> >> /Contents 4 0 R >>`),
    Buffer.from(`<< /Length ${placement.length} >>\nstream\n${placement}\nendstream`),
    Buffer.concat([
      Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${info.width} /Height ${info.height} /ColorSpace ${colorSpace} /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`),
      jpeg,
      Buffer.from('\nendstream'),
    ]),
  ];
  const parts: Buffer[] = [Buffer.from('%PDF-1.4\n')];
  const offsets: number[] = [];
  let size = parts[0]!.length;
  objects.forEach((content, index) => {
    const object = Buffer.concat([Buffer.from(`${index + 1} 0 obj\n`), content, Buffer.from('\nendobj\n')]);
    offsets.push(size);
    size += object.length;
    parts.push(object);
  });
  const entries = offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  parts.push(Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${entries}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${size}\n%%EOF\n`));
  return Buffer.concat(parts);
}

/**
 * Trang ghi một câu báo, thay cho tệp không mở được, để người đọc biết là thiếu chứ không tưởng đơn không có tệp.
 * @param text  câu báo
 * @returns     nội dung file PDF một trang
 */
function notePage(text: string): Promise<Buffer> {
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return imagePage(sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1190" height="1684"><rect width="100%" height="100%" fill="#fff"/><text x="595" y="800" font-size="34" font-family="Liberation Serif, serif" text-anchor="middle">${escaped}</text></svg>`)));
}

/**
 * Ghi một tệp thành các file PDF sẵn sàng để nối.
 * @param file     tệp đã nộp
 * @param workDir  thư mục tạm
 * @param index    số thứ tự tệp, để đặt tên
 * @returns        đường dẫn các file PDF, theo thứ tự trang
 */
async function pdfPartsOf(file: AttachedFile, workDir: string, index: number): Promise<string[]> {
  const partPath = (part: number | string) => path.join(workDir, `tep-${index}-${part}.pdf`);
  const savePart = async (content: Buffer, part: number) => {
    await writeFile(partPath(part), content);
    return partPath(part);
  };
  try {
    const content = await file.read();
    if (!content) return [await savePart(await notePage('Không tìm thấy nội dung tệp đã nộp.'), 1)];
    if (!/\.pdf$/i.test(file.name)) return [await savePart(await imagePage(sharp(content)), 1)];

    // PDF: thử nối riêng nó trước; không được (có khóa) thì đổi từng trang thành ảnh
    const sourcePath = await savePart(content, 0);
    try {
      await runCommand('pdfunite', [sourcePath, partPath('thu')]);
      return [sourcePath];
    } catch {
      const pageCount = (await pdfPageTexts(sourcePath)).length;
      const pagePaths: string[] = [];
      for (let page = 1; page <= pageCount; page++) pagePaths.push(await savePart(await imagePage(sharp(await renderPdfPage(sourcePath, page, RENDER_DPI))), page));
      return pagePaths;
    }
  } catch (error) {
    logger.warn(`Không nối được một tệp vào đơn: ${String(error)}`);
    return [await savePart(await notePage('Không mở được tệp đã nộp.'), 1)];
  }
}

/**
 * Nối các tệp đã nộp vào sau tờ đơn, mỗi tệp bắt đầu ở một trang mới.
 * @param formPdf  tờ đơn đã đổi sang PDF
 * @param files    các tệp, theo thứ tự trên đơn
 * @returns        nội dung file PDF; không có tệp nào: chính tờ đơn
 * @throws         ApiException 503 chưa cài poppler · 422 poppler không nối được
 */
export async function attachFiles(formPdf: Buffer, files: readonly AttachedFile[]): Promise<Buffer> {
  if (!files.length) return formPdf;
  const workDir = await mkdtemp(path.join(tmpdir(), 'don-tep-'));
  try {
    // Lần lượt từng tệp cho nhẹ RAM
    const paths = [path.join(workDir, 'don.pdf')];
    await writeFile(paths[0]!, formPdf);
    for (const [index, file] of files.entries()) paths.push(...(await pdfPartsOf(file, workDir, index)));

    const outputPath = path.join(workDir, 'ket-qua.pdf');
    await runCommand('pdfunite', [...paths, outputPath]);
    return await readFile(outputPath);
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}
