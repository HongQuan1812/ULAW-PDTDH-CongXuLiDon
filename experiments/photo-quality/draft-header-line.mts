/* Bản nháp: tìm header theo chữ. Hàng dữ liệu đầu tiên của từng cột (số, mã, điểm chữ, hàng "Học kỳ 1") là chỗ header dừng; phía trên nó là header.
   Mỗi cột một mốc nên trang cong, ô header bị dính ô dưới vẫn đúng. Không thấy hàng dữ liệu nào thì giữ cách cũ. */
import { middle, type Range, type Table } from './find-tables';

/** Ô chữ đã biết nằm ở bảng nào (label-cells.ts). */
export interface Placed { text: string; box: readonly [number, number, number, number]; table: Table | null; isHeader: boolean; u: number; v: number }

/** Một ô chữ trong bảng, toạ độ đã xoay theo độ nghiêng phần đầu bảng. */
interface Piece { left: number; right: number; top: number; bottom: number; center: number; middleRow: number; v: number; cell: Range | undefined; text: string; plain: string; isName: boolean; isTitle: boolean; isValue: boolean }

const NUMBER = /^\d{1,3}([.,]\d{1,3})?$/;
const CODE = /^(?=(.*\d){3})[A-Z\d][A-Z\d.\-_]{3,}$/;
const GRADE = /^([A-DF][+-]?|[MPR])$/;
const RESULT = /^(mien|dat|dau|vang|hong|\d+[.,]\d+ ?- ?\d+[.,]\d+)$/;
/** Hàng chia bảng: "Học kỳ 1", "Năm học 2020-2021", "TBC: 2.59". */
const TITLE = /^(hoc ky|hoc ki|nam thu|nam hoc|nien hoc|hk ?\d|semester|nam 20\d\d|tbc|trung binh hoc)\W*\w/;
/** Chữ hay gặp ở đầu tên cột. */
export const COLUMN_NAME = /^(so )?(stt|tt|ma|ten|mon|hoc phan|tin|tc|stc|dvht|diem|thang|he|chu|so|ket qua|ghi chu|xep loai|danh gia|lt|th|hp|phan|chi|lan|dtk|d\.|no|code|credit|grade|subject|course)\b/;
/** Số có thể là tên cột ("10", "4" dưới "Điểm"). */
export const SCALE = /^(10|0?4|100)$/;

/** Bỏ dấu, chữ thường, chỉ giữ chữ số và vài dấu. @param text chữ gốc @returns chữ đã gọn */
export const plainOf = (text: string) => text.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9.,+\- ]/g, ' ').replace(/\s+/g, ' ').trim();

/** Chữ trông như giá trị: số, mã môn, điểm chữ, kết quả. @param text chữ gốc @returns true: giống giá trị */
export const looksLikeValue = (text: string) => {
  const trimmed = text.trim().replace(/[.*]+$/, '');
  return NUMBER.test(trimmed) || CODE.test(trimmed) || GRADE.test(trimmed) || RESULT.test(plainOf(trimmed));
};

const overlapAcross = (a: Piece, b: Piece) => Math.min(a.right, b.right) - Math.max(a.left, b.left);

/**
 * Các ô chữ của bảng.
 * @param table       bảng
 * @param placed      mọi ô chữ của trang
 * @param letterSize  cỡ chữ (px)
 * @returns           ô chữ, trái sang phải
 */
function piecesOf(table: Table, placed: readonly Placed[], letterSize: number): Piece[] {
  const slope = table.headSlope;
  const pieces = placed.filter((item) => item.table === table && item.text.trim()).map(({ text, box: [x0, y0, x1, y1], u, v }): Piece => {
    const [x, y] = [middle(x0, x1), middle(y0, y1)];
    const row = y - slope * x;
    const plain = plainOf(text);
    return {
      left: x0 + slope * y, right: x1 + slope * y, top: row - (y1 - y0) / 2, bottom: row + (y1 - y0) / 2, center: x + slope * y, middleRow: row, v, text, plain,
      cell: table.cells.find((cell) => u > cell.u0 && u < cell.u1 && v > cell.v0 && v < cell.v1),
      isName: COLUMN_NAME.test(plain), isTitle: TITLE.test(plain), isValue: false,
    };
  });
  for (const piece of pieces) {
    // "HP" trên "1", "Điểm hệ" trên "4": số nằm chung ô với chữ khác thì là tên cột xuống dòng
    const isWrapped = piece.cell && pieces.some((other) => other !== piece && other.cell === piece.cell && Math.abs(other.middleRow - piece.middleRow) < 1.9 * letterSize && overlapAcross(other, piece) > 0 && (other.isName || other.plain.length > 3));
    piece.isValue = looksLikeValue(piece.text) && !isWrapped;
  }
  return pieces.sort((a, b) => a.left - b.left);
}

/**
 * Nối các ô chữ cùng hàng: mỗi ô nối với ô gần nhất bên phải ngang tầm với nó.
 * @param pieces      ô chữ, trái sang phải
 * @param letterSize  cỡ chữ (px)
 * @returns           các hàng
 */
function rowsOf(pieces: readonly Piece[], letterSize: number): Piece[][] {
  const rowOf = new Map(pieces.map((piece) => [piece, [piece]]));
  const slack = 0.3 * letterSize;
  const isLevelWith = (cell: Range | undefined, piece: Piece) => !cell || (piece.v > cell.v0 - slack && piece.v < cell.v1 + slack);
  pieces.forEach((piece, index) => {
    const next = pieces.slice(index + 1).find((other) => {
      const shared = Math.min(piece.bottom, other.bottom) - Math.max(piece.top, other.top);
      return other.left >= piece.right - letterSize / 2 && shared > 0.5 * Math.min(piece.bottom - piece.top, other.bottom - other.top)
        && (!piece.cell || !other.cell || piece.cell === other.cell || (isLevelWith(piece.cell, other) && isLevelWith(other.cell, piece)));
    });
    if (!next || rowOf.get(next) === rowOf.get(piece)) return;
    const row = [...rowOf.get(piece)!, ...rowOf.get(next)!];
    for (const member of row) rowOf.set(member, row);
  });
  return [...new Set(rowOf.values())];
}

/**
 * Các ô chữ thuộc hàng dữ liệu, hàng chia bảng.
 * @param rows   các hàng chữ
 * @param width  bề ngang bảng (px)
 * @returns      ô chữ không thuộc header
 */
function bodyPieces(rows: readonly Piece[][], width: number): Piece[] {
  return rows.flatMap((row) => {
    const names = row.filter((piece) => piece.isName);
    const titles = row.filter((piece) => piece.isTitle);
    if (titles.length) return titles;
    const values = row.filter((piece) => piece.isValue);
    if (values.length < (names.length ? 3 : 2) || values.length < row.length / 3) return [];
    if (names.length >= 2 && names.length >= values.length / 2) return [];
    const hasLongText = row.some((piece) => piece.plain.length > 5 && !piece.isName && !piece.isValue);
    if (values.every((piece) => SCALE.test(piece.text.trim())) && !hasLongText) return [];
    if (Math.max(...row.map((piece) => piece.right)) - Math.min(...row.map((piece) => piece.left)) < 0.12 * width) return [];
    return row.filter((piece) => !/^(stt|ma |ten)/.test(piece.plain));
  });
}

/**
 * Đáy header theo từng chỗ ngang của bảng.
 * @param table       bảng
 * @param placed      mọi ô chữ của trang
 * @param letterSize  cỡ chữ (px)
 * @returns           hàm: chỗ ngang → đáy header (theo headSlope); không thấy hàng dữ liệu: null
 */
function headerLine(table: Table, placed: readonly Placed[], letterSize: number): ((u: number) => number) | null {
  const body = bodyPieces(rowsOf(piecesOf(table, placed, letterSize), letterSize), table.u1 - table.u0);
  // Ô trên cùng của từng cột
  const tops = body.filter((piece) => !body.some((other) => other !== piece && other.middleRow < piece.middleRow - 1 && overlapAcross(other, piece) > 0)).sort((a, b) => a.center - b.center || a.top - b.top);
  if (!tops.length) return null;
  // Cột bị sót ô đầu thì mốc tụt xuống so với cả hai bên: bỏ mốc đó
  const kept = tops.filter((piece, index) => {
    const beside = [tops[index - 1], tops[index + 1]].filter((other) => other !== undefined);
    return tops.length < 3 || piece.top <= Math.max(...beside.map((other) => other.top)) + letterSize;
  });
  const marks = kept.length ? kept : tops;
  return (u) => {
    const right = marks.findIndex((mark) => u <= mark.center);
    if (right === 0) return marks[0]!.top;
    if (right < 0) return marks.at(-1)!.top;
    const [from, to] = [marks[right - 1]!, marks[right]!];
    return from.top + ((to.top - from.top) * (u - from.center)) / Math.max(1, to.center - from.center);
  };
}

/**
 * Đánh dấu lại ô nào là header.
 * @param placed      mọi ô chữ của trang
 * @param tables      các bảng
 * @param letterSize  cỡ chữ (px)
 * @returns           ô chữ, isHeader tính theo hàng dữ liệu đầu tiên
 */
export function markHeaders<T extends Placed>(placed: readonly T[], tables: readonly Table[], letterSize: number): T[] {
  const lines = new Map(tables.map((table) => [table, headerLine(table, placed, letterSize)]));
  return placed.map((item) => {
    const line = item.table && lines.get(item.table);
    if (!item.table || !line) return item;
    const [x, y] = [middle(item.box[0], item.box[2]), middle(item.box[1], item.box[3])];
    return { ...item, isHeader: y - item.table.headSlope * x < line(x + item.table.headSlope * y) };
  });
}
