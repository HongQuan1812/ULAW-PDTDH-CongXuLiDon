/* Tìm header theo bố cục hàng: trong một bảng, các hàng có vạch dọc trùng nhau là hàng dữ liệu, phần nằm trên hàng dữ liệu đầu tiên là header.
   Header một tầng có bố cục giống hệt hàng dữ liệu nên phải nhìn thêm chữ: cột nào bên dưới toàn số mà hàng đầu là chữ thì hàng đầu là header; hàng đầu cũng là số thì bảng không có header.
   Không có hai hàng nào cùng bố cục (bảng một dòng, sót kẻ) thì dùng cách tìm theo chữ (header-by-text.ts). */
import { SCALE, looksLikeValue, repeatedInColumn } from './cell-text';
import { middle, type PlacedCell, type Range, type Table } from './find-tables';
import { markHeaders } from './header-by-text';

/** Một hàng: các ô kín cạnh nhau, cùng mép trên và mép dưới, trái sang phải. */
export type Row = Range[];

/** Hai hàng cùng bố cục: trùng từ chừng này số vạch dọc. */
const SAME_LAYOUT = 0.75;
/** So một hàng với chừng này hàng kế dưới, để bước qua hàng chia ("Học kỳ 2"). */
const LOOK_BELOW = 4;
/** Cột có từ chừng này phần ô là số, mã, điểm thì là cột giá trị. */
const VALUE_COLUMN = 0.6;
/** Hàng có dưới chừng này phần ô (ở cột giá trị) là giá trị thì là header. */
const HEADER_VALUES = 0.35;
/** Hai ô cạnh nhau cùng hàng: ô thấp cao từ chừng này lần ô kia. */
const SAME_HEIGHT = 0.6;
/** Hai ô cạnh nhau cùng hàng: tâm lệch dưới chừng này lần chiều cao ô. */
const MAX_OFF_LEVEL = 0.45;

/** Hàng có từ chừng này lần số cột thì là cả hàng, ít hơn là một khúc. */
const WHOLE_ROW = 0.7;

/** Chữ trong một ô: giá trị, chữ thường, hay trống. */
type Kind = 'value' | 'text' | 'empty';

/** Hàng dữ liệu đầu tiên trong một khoảng ngang của bảng. */
interface Mark {
  from: number;
  to: number;
  first: Row;
  /** Các hàng dữ liệu còn lại */
  others: Row[];
}

const leftOf = (row: Row) => row[0]!.u0;
const rightOf = (row: Row) => row.at(-1)!.u1;
const topOf = (row: Row) => Math.min(...row.map((cell) => cell.v0));
const overlapAcross = (a: Row, b: Row) => Math.min(rightOf(a), rightOf(b)) - Math.max(leftOf(a), leftOf(b));

/**
 * Nối các ô kín thành hàng: ô bên phải sát cạnh, cao gần bằng, ngang tầm. Chỉ so hai ô cạnh nhau nên trang cong vẫn nối được.
 * @param table       bảng
 * @param letterSize  cỡ chữ (px)
 * @returns           các hàng, trên xuống dưới
 */
export function rowsOf(table: Table, letterSize: number): Row[] {
  const sorted = [...table.cells].sort((a, b) => a.u0 - b.u0);
  const taken = new Set<Range>();
  // Phần đầu bảng nghiêng khác phần dưới: ô bên phải được lệch theo một trong hai độ nghiêng
  const bend = table.headSlope - table.slope;
  const offLevel = (a: Range, b: Range) => {
    const drop = middle(b.v0, b.v1) - middle(a.v0, a.v1);
    return Math.min(Math.abs(drop), Math.abs(drop - bend * (middle(b.u0, b.u1) - middle(a.u0, a.u1))));
  };
  return sorted.flatMap((first): Row[] => {
    if (taken.has(first)) return [];
    const row = [first];
    for (let cell: Range | undefined = first; cell; ) {
      taken.add(cell);
      const last: Range = cell;
      const height = last.v1 - last.v0;
      [cell] = sorted
        .filter((next) => {
          const [low, high] = [Math.min(height, next.v1 - next.v0), Math.max(height, next.v1 - next.v0)];
          return !taken.has(next) && Math.abs(next.u0 - last.u1) < letterSize && low > SAME_HEIGHT * high && offLevel(last, next) < MAX_OFF_LEVEL * low;
        })
        .sort((a, b) => offLevel(last, a) - offLevel(last, b));
      if (cell) row.push(cell);
    }
    return [row];
  }).sort((a, b) => topOf(a) - topOf(b));
}

const edgesOf = (row: Row) => [leftOf(row), ...row.map((cell) => cell.u1)];
/** Số vạch dọc của hàng a có ở hàng b. */
const sharedEdges = (a: Row, b: Row, letterSize: number) => edgesOf(a).filter((edge) => edgesOf(b).some((other) => Math.abs(edge - other) < letterSize)).length;
/** Phần vạch dọc trùng nhau của hai hàng, 0 tới 1. */
const sameLayout = (a: Row, b: Row, letterSize: number) => sharedEdges(a, b, letterSize) / (Math.max(a.length, b.length) + 1);

/**
 * Gom các hàng cùng bố cục.
 * @param rows        các hàng, trên xuống dưới
 * @param letterSize  cỡ chữ (px)
 * @returns           các nhóm từ 2 hàng, 2 cột trở lên, nhóm nhiều ô trước; các nhóm không chồng nhau theo bề ngang (bảng hai nửa thì hai nhóm)
 */
export function dataGroups(rows: readonly Row[], letterSize: number): Row[][] {
  const wide = rows.filter((row) => row.length >= 2);
  const groupOf = new Map(wide.map((row) => [row, [row]]));
  wide.forEach((row, index) => {
    const below = wide.slice(index + 1).filter((other) => overlapAcross(row, other) > 0).slice(0, LOOK_BELOW);
    for (const other of below) {
      if (groupOf.get(other) === groupOf.get(row) || sameLayout(row, other, letterSize) < SAME_LAYOUT) continue;
      const group = [...groupOf.get(row)!, ...groupOf.get(other)!];
      for (const member of group) groupOf.set(member, group);
    }
  });
  const size = (group: Row[]) => group.reduce((sum, row) => sum + row.length, 0);
  const groups = [...new Set(groupOf.values())].filter((group) => group.length >= 2).sort((a, b) => size(b) - size(a));
  const picked: Row[][] = [];
  for (const group of groups) if (picked.every((other) => overlapAcross(group[0]!, other[0]!) < 0.2 * (rightOf(group[0]!) - leftOf(group[0]!)))) picked.push(group);
  return picked.map((group) => group.sort((a, b) => topOf(a) - topOf(b)));
}

/**
 * Đáy header theo chỗ ngang của bảng.
 * @returns hàm: u → v của đáy header; không có hai hàng cùng bố cục, hoặc không có cột số nào để xác nhận: null
 */
function headerLine(table: Table, placed: readonly PlacedCell[], letterSize: number): ((u: number) => number) | null {
  const rows = rowsOf(table, letterSize);
  const inside = placed.filter((item) => item.table === table && item.text.trim());
  const textsIn = new Map(table.cells.map((cell) => [cell, inside.filter(({ u, v }) => u > cell.u0 && u < cell.u1 && v > cell.v0 && v < cell.v1).map(({ text }) => text)]));
  const repeated = repeatedInColumn(rows, (cell) => ({ text: textsIn.get(cell)!.join(' '), from: cell.u0, to: cell.u1 }));
  const kindOf = (cell: Range): Kind => {
    const texts = textsIn.get(cell)!;
    return !texts.length ? 'empty' : repeated.has(cell) || texts.filter(looksLikeValue).length > texts.length / 2 ? 'value' : 'text';
  };
  const kindAt = (row: Row, column: Range): Kind => {
    const center = middle(column.u0, column.u1);
    const cell = row.find(({ u0, u1 }) => center > u0 && center < u1);
    return cell ? kindOf(cell) : 'empty';
  };
  const marks = dataGroups(rows, letterSize).flatMap((group): Mark[] => {
    // Cột lấy theo hàng nhiều ô nhất trong nhóm
    const model = group.reduce((best, row) => (row.length > best.length ? row : best));
    const columns = model.filter((column) => {
      const kinds = group.slice(1).map((row) => kindAt(row, column)).filter((kind) => kind !== 'empty');
      return kinds.length > 0 && kinds.filter((kind) => kind === 'value').length >= VALUE_COLUMN * kinds.length;
    });
    const [from, to] = [leftOf(model), rightOf(model)];
    const top = group[0]!;
    if (!columns.length) return [];

    // Hàng đứt khúc, sót vạch nên lạc khỏi nhóm: vạch dọc của nó khớp hàng gần nhất trong nhóm thì vẫn tính
    const fitting = rows.filter((row) => {
      if (group.includes(row)) return true;
      if (row.length < 2 || overlapAcross(row, model) < 0.5 * Math.min(to - from, rightOf(row) - leftOf(row))) return false;
      const nearest = group.reduce((best, other) => (Math.abs(topOf(other) - topOf(row)) < Math.abs(topOf(best) - topOf(row)) ? other : best));
      // Khúc hàng nằm gọn trong nhóm, hoặc hàng dài trùm cả nhóm (bảng hai nửa)
      return sharedEdges(row, nearest, letterSize) >= SAME_LAYOUT * (row.length + 1) || sharedEdges(nearest, row, letterSize) >= SAME_LAYOUT * (nearest.length + 1);
    });
    const markOf = (picked: readonly Range[], start: number, end: number): Mark[] => {
      const data = fitting.filter((row) => {
        const kinds = picked.map((column) => kindAt(row, column)).filter((kind) => kind !== 'empty');
        const values = kinds.filter((kind) => kind === 'value').length;
        if (!values || values < HEADER_VALUES * kinds.length) return false;
        const texts = row.flatMap((cell) => textsIn.get(cell)!);
        const isPiece = !group.includes(row) && row.length < WHOLE_ROW * model.length;
        // Khúc hàng phải cùng kiểu với dữ liệu: ô ở cột số đa số là số. Ô gộp nhiều cột ("Học kỳ 1") chỉ đếm một lần
        const cellKinds = row.filter(({ u0, u1 }) => picked.some((column) => { const center = middle(column.u0, column.u1); return center > u0 && center < u1; })).map(kindOf).filter((kind) => kind !== 'empty');
        if (isPiece && (values < 2 || cellKinds.filter((kind) => kind === 'value').length < SAME_LAYOUT * cellKinds.length)) return false;
        // Hàng không có số nào thì không tính, dù chữ lặp lại: thường là tên cột in lại ở mỗi học kỳ
        return !texts.every((text) => SCALE.test(text.trim()) || !looksLikeValue(text));
      });
      const [first, ...others] = data;
      return first ? [{ from: start, to: end, first, others }] : [];
    };
    // Bảng hai nửa, chỉ một nửa có header: hàng đầu bên này toàn chữ, bên kia toàn số
    const kinds = columns.map((column) => kindAt(top, column));
    const isAll = (side: Kind[], kind: Kind) => side.every((item) => item === kind);
    for (let split = 2; split <= columns.length - 2; split++) {
      const [left, right] = [kinds.slice(0, split), kinds.slice(split)];
      if (!(isAll(left, 'text') && isAll(right, 'value')) && !(isAll(left, 'value') && isAll(right, 'text'))) continue;
      const border = columns[split - 1]!.u1;
      return [...markOf(columns.slice(0, split), from, border), ...markOf(columns.slice(split), border, to)];
    }
    return markOf(columns, from, to);
  });
  if (!marks.length) return null;
  const gapTo = (u: number, from: number, to: number) => Math.max(from - u, u - to, 0);
  return (u) => {
    const { first, others } = marks.reduce((best, mark) => (gapTo(u, mark.from, mark.to) < gapTo(u, best.from, best.to) ? mark : best));
    const nearest = (row: Row) => row.reduce((best, cell) => (gapTo(u, cell.u0, cell.u1) < gapTo(u, best.u0, best.u1) ? cell : best));
    const cell = nearest(first);
    if (!gapTo(u, cell.u0, cell.u1)) return cell.v0;
    // Hàng đầu chỉ là một khúc: chỗ này lấy theo khúc khác ngang tầm với nó
    const beside = others.map(nearest).find((other) => !gapTo(u, other.u0, other.u1) && Math.abs(other.v0 - cell.v0) < 0.7 * (cell.v1 - cell.v0));
    return (beside ?? cell).v0;
  };
}

/**
 * Đánh dấu lại ô nào là header.
 * @param placed      mọi ô chữ của trang
 * @param tables      các bảng
 * @param letterSize  cỡ chữ (px)
 * @returns           ô chữ, isHeader tính theo bố cục hàng
 */
export function markHeadersByLayout<T extends PlacedCell>(placed: readonly T[], tables: readonly Table[], letterSize: number): T[] {
  const lines = new Map(tables.map((table) => [table, headerLine(table, placed, letterSize)]));
  const byText = markHeaders(placed, tables.filter((table) => !lines.get(table)), letterSize);
  return byText.map((item) => {
    const line = item.table && lines.get(item.table);
    return line ? { ...item, isHeader: item.v < line(item.u) } : item;
  });
}
