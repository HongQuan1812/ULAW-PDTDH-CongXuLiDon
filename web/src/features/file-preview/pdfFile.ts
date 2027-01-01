/* Mở PDF bằng pdf.js (chỉ tải thư viện khi cần), dùng chung cho trình xem (PdfView) và hình thu nhỏ trong hộp chọn tệp. */
import type { PDFDocumentLoadingTask } from 'pdfjs-dist';

/** Bề ngang hình thu nhỏ (px), gấp đôi ô hiện ra để nét trên màn hình điện thoại. */
const THUMB_WIDTH = 360;

/**
 * Mở một tệp PDF.
 * @param blob  nội dung PDF
 * @returns     thư viện và lần mở: promise = tài liệu (hỏng, có mật khẩu thì lỗi), destroy() = đóng, trả bộ nhớ
 */
export async function openPdf(blob: Blob): Promise<{ pdfjs: typeof import('pdfjs-dist'); opening: PDFDocumentLoadingTask }> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  return { pdfjs, opening: pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }) };
}

/**
 * Vẽ phần đầu trang 1 thành ảnh nhỏ (cao tối đa bằng bề ngang, phần dưới không vẽ).
 * @param blob  nội dung PDF
 * @returns     ảnh PNG; không mở, không vẽ được: null
 */
export async function pdfThumb(blob: Blob): Promise<Blob | null> {
  let opening: PDFDocumentLoadingTask | undefined;
  try {
    opening = (await openPdf(blob)).opening;
    const page = await (await opening.promise).getPage(1);
    const viewport = page.getViewport({ scale: THUMB_WIDTH / page.getViewport({ scale: 1 }).width });
    const canvas = document.createElement('canvas');
    canvas.width = THUMB_WIDTH;
    canvas.height = Math.min(Math.ceil(viewport.height), THUMB_WIDTH);
    await page.render({ canvas, viewport }).promise;
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  } catch {
    return null;
  } finally {
    void opening?.destroy();
  }
}
