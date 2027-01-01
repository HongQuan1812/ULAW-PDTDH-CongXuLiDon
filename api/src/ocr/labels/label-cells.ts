/* Gắn nhãn minh chứng cho từng ô chữ, chỉ dựa vào tờ giấy (docs/business-rules.md, mục Nhãn minh chứng): chữ in cho biết giá trị trong ô là gì.
   1 tìm bảng có kẻ (find-tables) · 2 chữ còn lại: tìm bảng không kẻ từ chữ thẳng hàng (find-text-tables) · 3 tìm header theo bố cục hàng (header-by-layout)
   · 4 trong bảng: leo lên header lấy tên cột; ngoài bảng: cắt ở dấu ":", không cắt được thì lấy ô bên trái và ô bên trên · 5 loại từng ô (cell-kinds).
   Nối bảng bị cắt qua trang thì làm lúc kéo khung, khi đã có đủ các trang (join-tables.ts). Không chắc thì để trống nhãn, không đoán. */
import type { Plane } from '../clean/erase-table-lines/pixel-ops';
import type { ReadCell } from '../frame/cells-in-frame';
import { cellKinds, type CellKind } from './cell-kinds';
import { findTextTables } from './find-text-tables';
import { SAME_LINE, SHRINK, findTables, middle, type PlacedCell, type Table } from './find-tables';
import { markHeadersByLayout } from './header-by-layout';

/** Giá trị và nhãn minh chứng của một ô chữ. */
interface ValueLabels {
  /** Chữ của ô; ô kiểu 'Họ tên: Nguyễn Văn A' thì chỉ phần sau dấu ":" */
  value: string;
  /** Các nhãn. Trong bảng: từng mảnh chữ của tên cột, theo thứ tự đọc, để rời, vd ['ĐIỂM', 'LT']; lúc so khớp mới ghép. Không tìm được, không chắc: [] */
  labels: string[];
  /** Ô nằm trong bảng: lúc so khớp được ghép các nhãn */
  inTable: boolean;
}

/** Giá trị, nhãn, chỗ nằm của một ô chữ. */
export interface CellLabels extends ValueLabels {
  /** Chỉ ô 'value' mới có nhãn để so khớp (machineCells) */
  kind: CellKind;
  /** Bảng chứa ô: thứ tự trong PageLabels.tables; ngoài bảng: null */
  table: number | null;
  /** Tâm ô, theo toạ độ đã xoay của bảng */
  u: number;
  v: number;
}

/** Nhãn của cả trang. */
export interface PageLabels {
  /** Các bảng, giữ lại để nối với bảng ở trang khác */
  tables: Table[];
  /** Từng ô, cùng thứ tự các ô đã đọc */
  cells: CellLabels[];
}

/** Khoảng ngang của một cột: [từ, tới] theo u. */
type Column = readonly [number, number];

/** Một ô chữ đã biết nằm ở đâu, cột nào. */
interface ColumnCell extends PlacedCell {
  /** Bề ngang cột chứa ô; ngoài bảng, không rõ: null */
  column: Column | null;
}

/** Ô trên phải chồng lên hơn chừng này bề ngang mới coi là cùng cột. */
const SAME_COLUMN = 0.6;
/** Ô header rộng hơn chừng này bề ngang bảng là tên bảng, không phải tên cột. */
const TABLE_TITLE_WIDTH = 0.9;
/** Ngoài bảng, nhãn bên trên cách không quá chừng này lần chiều cao ô. */
const MAX_ABOVE = 2;

/**
 * Bề ngang cột chứa một điểm: ô kín thì lấy ô đó, ô hở thì dò đường kẻ gần nhất hai bên.
 * @param table      bảng chứa điểm
 * @param point      điểm, cả hai hệ toạ độ
 * @param smallMask  mặt nạ đã thu nhỏ (findTables)
 * @returns          bề ngang cột; một bên không có đường kẻ: null
 */
function columnAt(table: Table, { x, y, u, v }: Record<'x' | 'y' | 'u' | 'v', number>, smallMask: Plane): Column | null {
  const closedCell = table.cells.find((cell) => u > cell.u0 && u < cell.u1 && v > cell.v0 && v < cell.v1);
  if (closedCell) return [closedCell.u0, closedCell.u1];
  const findRule = (step: 1 | -1) => {
    for (let column = Math.floor(x / SHRINK); column >= 0 && column < smallMask.width; column += step) {
      const row = Math.round((y + (column * SHRINK - x) * table.slope) / SHRINK);
      if (row < 0 || row >= smallMask.height) return null;
      if (smallMask.pixels[row * smallMask.width + column]) return column * SHRINK + table.slope * y;
    }
    return null;
  };
  const [left, right] = [findRule(-1), findRule(1)];
  return left !== null && right !== null ? [left, right] : null;
}

/**
 * Xem một ô chữ nằm ở đâu: ngoài bảng, trong header hay dưới header.
 * @param cell       ô chữ
 * @param tables     các bảng của trang
 * @param smallMask  mặt nạ đã thu nhỏ (findTables)
 * @returns          ô kèm chỗ nằm
 */
function placeCell({ text, box }: Pick<ReadCell, 'text' | 'box'>, tables: readonly Table[], smallMask: Plane): ColumnCell {
  const [x, y] = [middle(box[0], box[2]), middle(box[1], box[3])];
  // Bảng lồng nhau thì lấy bảng ít ô hơn
  const [found] = tables
    .map((table) => ({ table, u: x + table.slope * y, v: y - table.slope * x }))
    .filter(({ table, u, v }) => u > table.u0 && u < table.u1 && v > table.v0 && v < table.v1)
    .sort((a, b) => a.table.cells.length - b.table.cells.length);
  if (!found) return { text, box, table: null, isHeader: false, u: x, v: y, column: null };
  const { table, u, v } = found;
  return { text, box, table, isHeader: y - table.headSlope * x < table.headerBottom, u, v, column: columnAt(table, { x, y, u, v }, smallMask) };
}

/**
 * Leo từng ô một từ cột đang đứng lên tới header, theo ô ngay trên có bề ngang gần bằng: trang cong, chụp xéo vẫn đúng cột.
 * Hàng gộp (vd 'Học kỳ 2') thì bước qua.
 * @param table   bảng
 * @param column  bề ngang cột chỗ xuất phát
 * @param v       chỗ xuất phát
 * @param near    lệch không quá chừng này px thì coi là cùng một đường
 * @returns       bề ngang cột ở ô cao nhất leo tới
 */
function climbToHeader(table: Table, column: Column, v: number, near: number): Column {
  let [from, to] = column;
  let top = v;
  for (;;) {
    const [next] = table.cells
      .filter((cell) => {
        const overlap = Math.min(to, cell.u1) - Math.max(from, cell.u0);
        return cell.v1 <= top + near && middle(cell.v0, cell.v1) < top && overlap > SAME_COLUMN * Math.max(to - from, cell.u1 - cell.u0);
      })
      .sort((a, b) => b.v1 - a.v1);
    if (!next) return [from, to];
    [from, to, top] = [next.u0, next.u1, next.v0];
  }
}

/**
 * Nhãn của ô dưới header: chữ trong header nằm trên cột của ô, mỗi mảnh chữ một nhãn, tầng trên trước.
 * @param cell        ô chữ dưới header
 * @param placed      mọi ô chữ của trang
 * @param letterSize  cỡ chữ (px)
 * @returns           các nhãn; không rõ cột, ô nằm dưới nhiều cột, header không có chữ: []
 */
function labelsFromHeader(cell: ColumnCell & { table: Table }, placed: readonly ColumnCell[], letterSize: number): string[] {
  const { table, column, v } = cell;
  if (!column) return [];
  const [from, to] = climbToHeader(table, column, v, SAME_LINE * letterSize);
  const center = middle(from, to);
  const isOnColumn = (header: ColumnCell) => header.u > from && header.u < to;
  const spanning = placed.filter((header) => {
    if (header.table !== table || !header.isHeader || !header.text.trim()) return false;
    const isTitle = header.column && header.column[1] - header.column[0] > TABLE_TITLE_WIDTH * (table.u1 - table.u0);
    const coversCenter = header.column && center > header.column[0] && center < header.column[1];
    return !isTitle && (coversCenter || isOnColumn(header));
  });

  // Header sót vạch dọc nên một ô chứa hai tên cột cạnh nhau: chỉ lấy chữ nằm ngay trên cột mình
  const isSameCell = (a: ColumnCell, b: ColumnCell) =>
    a.column && b.column && Math.abs(a.column[0] - b.column[0]) < letterSize && Math.abs(a.column[1] - b.column[1]) < letterSize;
  const above = spanning.filter(
    (header) => isOnColumn(header) || !spanning.some((twin) => isSameCell(header, twin) && isOnColumn(twin) && Math.abs(twin.v - header.v) < letterSize),
  );
  // Ô nằm dưới hai cột rời nhau: không chắc thuộc cột nào
  if (above.some((a) => above.some((b) => a.column && b.column && a.column[1] <= b.column[0] + letterSize))) return [];

  // Xếp theo thứ tự đọc: hết ô header trên mới tới ô dưới. Không nối, vì có thể lẫn chữ rác hoặc tên cột bên cạnh
  const tiers = new Map<Table['cells'][number] | undefined, ColumnCell[]>();
  for (const header of [...above].sort((a, b) => a.v - b.v)) {
    const headerCell = table.cells.find((c) => header.u > c.u0 && header.u < c.u1 && header.v > c.v0 && header.v < c.v1);
    tiers.set(headerCell, [...(tiers.get(headerCell) ?? []), header]);
  }
  const inReadingOrder = (a: ColumnCell, b: ColumnCell) => (Math.abs(a.v - b.v) > letterSize / 2 ? a.v - b.v : a.u - b.u);
  return [...tiers.values()].flatMap((parts) => parts.sort(inReadingOrder).map((part) => part.text.trim()));
}

/**
 * Giá trị và nhãn của ô ngoài bảng.
 * @param cell        ô chữ ngoài bảng
 * @param placed      mọi ô chữ của trang
 * @param letterSize  cỡ chữ (px)
 * @returns           có ':' và chữ hai bên: trước là nhãn, sau là giá trị · còn lại: cả ô là giá trị, nhãn là ô gần nhất bên trái, bên trên
 */
function labelsAround(cell: ColumnCell, placed: readonly ColumnCell[], letterSize: number): ValueLabels {
  const [, before = '', after = ''] = /^([^:]*):(.*)$/s.exec(cell.text) ?? [];
  if (before.trim() && after.trim()) return { value: after.trim(), labels: [before.trim()], inTable: false };

  const [x0, y0, x1, y1] = cell.box;
  const height = y1 - y0;
  const others = placed.filter((other) => other !== cell && !other.table && other.text.trim());
  const [left] = others
    .filter(({ box }) => box[2] <= x0 + letterSize / 2 && Math.min(box[3], y1) - Math.max(box[1], y0) > 0.5 * Math.min(box[3] - box[1], height))
    .sort((a, b) => b.box[2] - a.box[2]);
  const overlap = ({ box }: ColumnCell) => Math.min(box[2], x1) - Math.max(box[0], x0);
  const [top] = others
    .filter((other) => other.box[3] <= y0 + height / 2 && y0 - other.box[3] < MAX_ABOVE * height && overlap(other) > 0)
    .sort((a, b) => (Math.abs(a.box[3] - b.box[3]) > letterSize / 2 ? b.box[3] - a.box[3] : overlap(b) - overlap(a)));
  return { value: cell.text, labels: [left, top].flatMap((other) => (other ? [other.text.trim()] : [])), inTable: false };
}

/**
 * Gắn nhãn minh chứng cho mọi ô chữ của trang.
 * @param cells       các ô đã đọc, theo hướng đọc
 * @param grid        mặt nạ đường kẻ theo hướng đọc, trên 127 là kẻ
 * @param letterSize  cỡ chữ của trang (px)
 * @returns           các bảng; giá trị, nhãn, loại, chỗ nằm của từng ô
 */
export function labelCells(cells: readonly Pick<ReadCell, 'text' | 'box' | 'prob'>[], grid: Plane, letterSize: number): PageLabels {
  // Bảng có kẻ trước, chữ còn lại mới tìm bảng không kẻ
  const { tables: ruledTables, smallMask } = findTables(grid, letterSize);
  const byRules = cells.map((cell) => placeCell(cell, ruledTables, smallMask));
  const textTables = findTextTables(byRules.filter((cell) => !cell.table), letterSize);
  const tables = [...ruledTables, ...textTables];
  const inTables = byRules.map((cell) => (cell.table ? cell : placeCell(cell, textTables, smallMask)));
  const placed = markHeadersByLayout(inTables, tables, letterSize);

  const labelled = placed.map((cell, index) => {
    const { table, text, isHeader } = cell;
    // Ô header là tên cột, không phải giá trị: mang nhãn là chính nó thì khoanh dính header, nó sẽ được chọn thay cho ô giá trị
    const found: ValueLabels = table ? { value: text, labels: isHeader ? [] : labelsFromHeader({ ...cell, table }, placed, letterSize), inTable: true } : labelsAround(cell, placed, letterSize);
    return { ...cell, ...found, prob: cells[index]!.prob };
  });
  const kinds = cellKinds(labelled, letterSize);
  return {
    tables,
    cells: labelled.map(({ value, labels, inTable, table, u, v }, index) => ({ value, labels, inTable, kind: kinds[index]!, table: table && tables.indexOf(table), u, v })),
  };
}
