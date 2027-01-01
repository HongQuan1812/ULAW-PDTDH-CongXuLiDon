/* Chọn các ô (đã đọc sẵn lúc tải lên) nằm trong khung người nộp kéo, rồi ghép chữ theo hàng.
   Mỗi ô kèm giá trị và nhãn minh chứng (labels/label-cells.ts) để so với câu trả lời.
   Luật (docs/business-rules.md, mục Đoạn trích minh chứng): khung phủ hơn nửa ô thì lấy trọn chữ của ô; ô dài hơn khung thì bề ngang tính theo khung, để khoanh riêng tên trong 'Họ tên: Nguyễn Văn A' vẫn lấy được ô.
   Trang dọc (đã xoay lúc tách) thì xét theo hướng chữ. */
import type { CiteBox, MachineCell } from '@ulaw/shared';
import { boxToPixels } from '../clean/clean-page';
import type { CellLabels, PageLabels } from '../labels/label-cells';
import { cellBlocks } from './cell-blocks';

/** Một ô: [x0, y0, x1, y1] (px, x1, y1 không tính). */
export type CellBox = [number, number, number, number];

/** Các ô của một trang, chưa đọc. Toạ độ theo hướng đọc: trang đã xoay thì theo trang đã xoay. */
export interface PageCells {
  /** Trang nằm dọc nên đã xoay trái 90° trước khi tách */
  turned: boolean;
  /** Trang ngược đầu nên đã xoay 180° trước khi tách (và trước khi xoay trái, nếu có) */
  upsideDown: boolean;
  /** [rộng, cao] theo hướng đọc */
  size: [number, number];
  /** Cỡ chữ của trang (px) */
  letterSize: number;
  /** Các ô, row: hàng (đếm từ trên xuống, trên cả trang) */
  cells: { row: number; box: CellBox }[];
}

/** Chữ đọc được của một ô. */
export interface CellText {
  text: string;
  /** Độ tự tin 0–1 */
  prob: number;
}

/** Một ô đã đọc. */
export type ReadCell = PageCells['cells'][number] & CellText;

/** Một ô đã đọc, đã gắn nhãn minh chứng. */
export type LabelledCell = ReadCell & CellLabels;

/** Kết quả đọc cả trang, lưu theo tệp (PageReadsService). */
export interface PageRead extends PageCells, Pick<PageLabels, 'tables'> {
  cells: LabelledCell[];
}

/** Phần chung của ô và khung phải hơn chừng này thì lấy ô. */
const MIN_INSIDE = 0.5;

/**
 * Đổi khung trên trang (hướng gốc, theo %) sang px theo hướng đọc của các ô.
 * @param box   [x, y, rộng, cao] theo % của trang
 * @param page  cỡ trang theo hướng đọc, trang có xoay trước khi tách không
 * @returns     khung [x0, y0, x1, y1] theo hướng đọc
 */
export function frameInReading(box: CiteBox, { size: [readWidth, readHeight], turned, upsideDown }: Pick<PageCells, 'size' | 'turned' | 'upsideDown'>): CellBox {
  // Trang đã xoay thì bề ngang gốc là bề cao lúc đọc
  const [pageWidth, pageHeight] = turned ? [readHeight, readWidth] : [readWidth, readHeight];
  const { width, height, ...place } = boxToPixels(box, pageWidth, pageHeight);
  // Trang đã xoay 180°: khung cũng quay theo
  const [left, top] = upsideDown ? [pageWidth - place.left - width, pageHeight - place.top - height] : [place.left, place.top];
  // Xoay trái 90°: điểm (x, y) của trang gốc thành (y, rộng − x) trên trang xoay
  return turned ? [top, pageWidth - left - width, top + height, pageWidth - left] : [left, top, left + width, top + height];
}

/**
 * Các ô lấy được theo khung: phần chung hơn nửa ô. Ô dài hơn khung thì bề ngang tính theo khung, vì một ô có thể dài hơn chỗ người nộp cần.
 * Bề cao luôn tính theo ô: tính theo khung thì khoanh một dòng dính cả ô rác đứng dọc (chữ kí, con dấu).
 * @param cells  các ô của trang (PageRead.cells)
 * @param frame  khung theo hướng đọc (frameInReading)
 * @returns      các ô lấy được, thứ tự như cells
 */
export function cellsInFrame<T extends Pick<ReadCell, 'box'>>(cells: readonly T[], [left, top, right, bottom]: CellBox): T[] {
  return cells.filter(({ box: [x0, y0, x1, y1] }) => {
    const insideWidth = Math.max(0, Math.min(x1, right) - Math.max(x0, left));
    const insideHeight = Math.max(0, Math.min(y1, bottom) - Math.max(y0, top));
    return insideWidth * insideHeight > MIN_INSIDE * Math.min(x1 - x0, right - left) * (y1 - y0);
  });
}

/** Dấu ngăn các ô trong cùng hàng, để người nộp thấy ô nào ra ô nấy; so khớp bỏ dấu này (không phải chữ, số). */
export const CELL_SEPARATOR = ' ___ ';

/**
 * Ghép chữ các ô thành đoạn: mỗi hàng một dòng, trong hàng từ trái sang phải, các ô cách nhau bằng CELL_SEPARATOR.
 * @param cells  các ô đã chọn (cellsInFrame)
 * @returns      đoạn chữ; không ô nào có chữ: ''
 */
export function joinRows(cells: readonly ReadCell[]): string {
  const rows = new Map<number, { left: number; text: string }[]>();
  for (const { row, box, text } of cells) {
    if (text.trim()) rows.set(row, [...(rows.get(row) ?? []), { left: box[0], text: text.trim() }]);
  }
  return [...rows.entries()]
    .sort(([rowA], [rowB]) => rowA - rowB)
    .map(([, parts]) => parts.sort((a, b) => a.left - b.left).map((part) => part.text).join(CELL_SEPARATOR))
    .join('\n');
}

/**
 * Các ô đã chọn, dạng lưu trong đoạn trích. Chỉ ô giá trị mới mang nhãn: tên cột, nhãn, tiêu đề mà mang nhãn thì sẽ giành chỗ của giá trị lúc so khớp.
 * Gồm giá trị, chữ cả ô (khi khác giá trị), nhãn minh chứng, trong hay ngoài bảng, có phải tiêu đề của giấy không, hàng đếm lại từ 0 trong khung, chỗ trong cụm các ô sát nhau (cell-blocks.ts).
 * @param cells  các ô đã chọn (cellsInFrame)
 * @param page   các bảng, cỡ chữ của trang
 * @returns      các ô có chữ, thứ tự như cells
 */
export function machineCells(cells: readonly LabelledCell[], { tables, letterSize }: Pick<PageRead, 'tables' | 'letterSize'>): MachineCell[] {
  const written = cells.filter(({ text }) => text.trim());
  const rows = [...new Set(written.map(({ row }) => row))].sort((a, b) => a - b);
  const blocks = cellBlocks(written, tables, letterSize);
  return written.map(({ row, text, value, labels, inTable, kind }, index) => ({ row: rows.indexOf(row), value: value.trim(), ...(text.trim() !== value.trim() && { text: text.trim() }), labels: kind === 'value' ? labels : [], inTable, ...(kind === 'title' && { isTitle: true as const }), ...(blocks[index] && { block: blocks[index] }) }));
}
