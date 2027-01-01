/* Đọc một trang chữ của PDF: lấy chữ có sẵn, không gọi VietOCR, không đo cách chụp. Ra cùng dạng với trang đọc từ ảnh nên kéo khung, nhãn, nối bảng dùng chung.
   1 xoay cho chữ xuôi · 2 tìm đường kẻ trên hình của trang · 3 ghép từ thành ô · 4 gắn nhãn minh chứng (labels/). Thuật toán: cách edges, experiments/pdf-text/README.md. */
import { toPlane } from '../clean/to-plane';
import type { PageRead } from '../frame/cells-in-frame';
import { labelCells } from '../labels/label-cells';
import { rulesByEdges, splitHeaderRow } from './edge-rules';
import { POINTS_PER_INCH, letterSizeOf, textAngle, wordsOnImage, type PdfWord } from './pdf-words';
import { cellsFromWords } from './word-cells';

/**
 * Đọc một trang chữ.
 * @param pageImage  hình của trang (renderPdfPage)
 * @param dpi        độ phân giải của hình
 * @param pageWords  các từ trong lớp chữ của trang, ít nhất một từ (pdfTextPages)
 * @returns          kết quả đọc
 */
export async function readTextPage(pageImage: Buffer, dpi: number, pageWords: readonly PdfWord[]): Promise<PageRead> {
  const angle = textAngle(pageWords);
  const page = await toPlane(pageImage, angle);
  const size: [number, number] = [page.width, page.height];
  const words = wordsOnImage(pageWords, dpi / POINTS_PER_INCH, angle, size);
  const letterSize = letterSizeOf(words);

  const mask = rulesByEdges(page, letterSize);
  splitHeaderRow(mask, words, letterSize);
  const cells = cellsFromWords(words, mask, letterSize);
  const labels = labelCells(cells, mask, letterSize);
  return {
    // Xoay 90° theo chiều kim đồng hồ là xoay 180° rồi xoay trái 90° (PageCells)
    turned: angle === 90 || angle === 270,
    upsideDown: angle === 90 || angle === 180,
    size,
    letterSize,
    tables: labels.tables,
    cells: cells.map((cell, index) => ({ ...cell, ...labels.cells[index]! })),
  };
}
