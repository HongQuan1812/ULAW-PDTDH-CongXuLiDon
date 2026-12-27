/* Chọn các ô (đã tách sẵn lúc tải lên) nằm trong khung người nộp kéo, rồi ghép chữ đọc được theo hàng.
   Luật (plan.md, mục Đưa VietOCR vào app): dọc: ô nằm trong khung từ nửa chiều cao trở lên thì lấy, ít hơn thì bỏ ·
   ngang: ô lòi ra ngoài khung thì cắt bớt phần lòi ra. Trang dọc (đã xoay lúc tách) thì xét theo hướng chữ. */
import type { PixelArea } from '../clean/clean-page';

/** Một ô: [x0, y0, x1, y1] (px, x1, y1 không tính). */
export type CellBox = [number, number, number, number];

/** Các ô của một trang, tách lúc tải lên, lưu cạnh ảnh sạch. Toạ độ theo hướng đọc: trang đã xoay thì theo trang đã xoay. */
export interface PageCells {
  /** Trang nằm dọc nên đã xoay trái 90° trước khi tách */
  turned: boolean;
  /** [rộng, cao] theo hướng đọc */
  size: [number, number];
  /** Các ô, row: hàng (đếm từ trên xuống, trên cả trang) */
  cells: { row: number; box: CellBox }[];
}

/** Chữ đọc được của một ô. */
export interface ReadCell {
  box: CellBox;
  text: string;
  /** Độ tự tin 0–1 */
  prob: number;
}

/** Ô nằm trong khung ít nhất chừng này chiều cao của nó thì lấy. */
const MIN_INSIDE_HEIGHT = 0.5;
/** Phần ô còn lại sau khi cắt theo khung hẹp hơn chừng này (px) thì bỏ: không còn đủ chữ để đọc. */
const MIN_CELL_WIDTH = 4;

/**
 * Đổi khung trên ảnh sạch (hướng gốc) sang hướng đọc của các ô.
 * @param area       khung px trên ảnh sạch
 * @param pageWidth  bề ngang ảnh sạch (px)
 * @param turned     trang đã xoay trái 90° lúc tách
 * @returns          khung [x0, y0, x1, y1] theo hướng đọc
 */
export function frameInReading(area: PixelArea, pageWidth: number, turned: boolean): CellBox {
  const [x0, y0, x1, y1] = [area.left, area.top, area.left + area.width, area.top + area.height];
  // Xoay trái 90°: điểm (x, y) của trang gốc thành (y, rộng − x) trên trang xoay
  return turned ? [y0, pageWidth - x1, y1, pageWidth - x0] : [x0, y0, x1, y1];
}

/**
 * Các ô lấy được theo khung: dọc nằm trong khung từ nửa chiều cao, ngang cắt bớt phần lòi ra ngoài khung.
 * @param cells  các ô của trang (PageCells.cells)
 * @param frame  khung theo hướng đọc (frameInReading)
 * @returns      các ô đã cắt theo khung, giữ hàng; thứ tự như cells
 */
export function cellsInFrame(cells: PageCells['cells'], frame: CellBox): PageCells['cells'] {
  const [left, top, right, bottom] = frame;
  const picked: PageCells['cells'] = [];
  for (const { row, box } of cells) {
    const [x0, y0, x1, y1] = box;
    const insideHeight = Math.min(y1, bottom) - Math.max(y0, top);
    if (insideHeight < MIN_INSIDE_HEIGHT * (y1 - y0)) continue;
    const [clippedLeft, clippedRight] = [Math.max(x0, left), Math.min(x1, right)];
    if (clippedRight - clippedLeft < MIN_CELL_WIDTH) continue;
    picked.push({ row, box: [clippedLeft, y0, clippedRight, y1] });
  }
  return picked;
}

/** Dấu ngăn các ô trong cùng hàng, để người nộp thấy ô nào ra ô nấy; so khớp bỏ dấu này (không phải chữ, số). */
export const CELL_SEPARATOR = ' ___ ';

/**
 * Ghép chữ các ô thành đoạn: mỗi hàng một dòng, trong hàng từ trái sang phải, các ô cách nhau bằng CELL_SEPARATOR.
 * @param cells  các ô đã chọn (cellsInFrame), kèm chữ đọc được cùng thứ tự
 * @param texts  chữ từng ô
 * @returns      đoạn chữ; không ô nào có chữ: ''
 */
export function joinRows(cells: PageCells['cells'], texts: readonly string[]): string {
  const rows = new Map<number, { left: number; text: string }[]>();
  cells.forEach(({ row, box }, index) => {
    const text = texts[index]?.trim();
    if (!text) return;
    rows.set(row, [...(rows.get(row) ?? []), { left: box[0], text }]);
  });
  return [...rows.entries()]
    .sort(([rowA], [rowB]) => rowA - rowB)
    .map(([, parts]) => parts.sort((a, b) => a.left - b.left).map((part) => part.text).join(CELL_SEPARATOR))
    .join('\n');
}
