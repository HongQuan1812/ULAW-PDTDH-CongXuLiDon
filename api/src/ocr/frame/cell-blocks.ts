/* Xếp các ô chữ nằm sát nhau thành cụm: chữ của một ô trên giấy hay xuống dòng, mà VietOCR đọc mỗi dòng một ô.
   Chỉ dựa vào chỗ nằm nên cụm có thể gồm cả hai mục khác nhau (bảng không kẻ). Ghép tới đâu thì lúc so khớp mới biết: ghép ra đúng nguyên chữ người nộp nhập mới tính (shared, forms--evidence-match.ts). */
import type { Table } from '../labels/find-tables';
import type { LabelledCell } from './cells-in-frame';

/** Chỗ của một ô trong cụm. */
export interface BlockPlace {
  /** Số thứ tự cụm trong khung */
  id: number;
  /** Thứ tự đọc trong cụm, từ 0 */
  at: number;
}

/** Hai dòng kề nhau: khe giữa hai ô (đã chừa viền) không quá chừng này lần cỡ chữ, bề ngang chồng nhau từ chừng này phần ô hẹp hơn. */
const LINE_GAP = 0.8;
const MIN_OVERLAP = 0.5;
/** Hai ô cạnh nhau cùng dòng: khe không quá chừng này lần cỡ chữ. */
const SIDE_GAP = 2.5;
/** Tâm lệch nhau dưới chừng này lần cỡ chữ là cùng một dòng. */
const SAME_LINE = 0.6;

/** Ô kẻ kín chứa ô chữ; bảng không kẻ, ô hở, ngoài bảng: null. */
function ruledCellOf({ table, u, v }: LabelledCell, tables: readonly Table[]): Table['cells'][number] | null {
  const found = table === null ? undefined : tables[table];
  return (found?.isRuled && found.cells.find((cell) => u > cell.u0 && u < cell.u1 && v > cell.v0 && v < cell.v1)) || null;
}

/** Phần chung của hai khoảng, chia cho khoảng ngắn hơn; rời nhau: số âm. */
const overlapPart = (from0: number, to0: number, from1: number, to1: number) => (Math.min(to0, to1) - Math.max(from0, from1)) / Math.min(to0 - from0, to1 - from1);

/**
 * Xếp cụm các ô trong khung. Hai ô chung cụm khi cùng bảng, cùng tên cột, không có đường kẻ ở giữa, và nằm ở hai dòng kề nhau hoặc cạnh nhau cùng dòng.
 * @param cells       các ô đã chọn
 * @param tables      các bảng của trang
 * @param letterSize  cỡ chữ của trang (px)
 * @returns           chỗ trong cụm của từng ô, cùng thứ tự; ô đứng một mình, tên cột, nhãn: undefined
 */
export function cellBlocks(cells: readonly LabelledCell[], tables: readonly Table[], letterSize: number): (BlockPlace | undefined)[] {
  const ruled = cells.map((cell) => ruledCellOf(cell, tables));
  const isNeighbour = (first: number, second: number) => {
    const [a, b] = [cells[first]!, cells[second]!];
    if (a.table !== b.table || ruled[first] !== ruled[second]) return false;
    if (a.inTable && JSON.stringify(a.labels) !== JSON.stringify(b.labels)) return false;
    const [[ax0, ay0, ax1, ay1], [bx0, by0, bx1, by1]] = [a.box, b.box];
    const [across, down] = [overlapPart(ax0, ax1, bx0, bx1), overlapPart(ay0, ay1, by0, by1)];
    const isSideBySide = down > MIN_OVERLAP && Math.max(ax0, bx0) - Math.min(ax1, bx1) < SIDE_GAP * letterSize;
    return isSideBySide || (across > MIN_OVERLAP && Math.max(ay0, by0) - Math.min(ay1, by1) < LINE_GAP * letterSize);
  };

  // Loang từ từng ô sang các ô kề
  const places: (BlockPlace | undefined)[] = cells.map(() => undefined);
  const waiting = new Set(cells.flatMap(({ kind, text }, index) => (kind === 'header' || kind === 'label' || !text.trim() ? [] : [index])));
  let id = 0;
  for (const first of waiting) {
    waiting.delete(first);
    const members = [first];
    for (const member of members) {
      for (const other of waiting) {
        if (!isNeighbour(member, other)) continue;
        waiting.delete(other);
        members.push(other);
      }
    }
    if (members.length < 2) continue;

    // Thứ tự đọc: hết dòng trên mới tới dòng dưới
    const lines: number[][] = [];
    for (const member of members.sort((a, b) => cells[a]!.v - cells[b]!.v)) {
      const last = lines.at(-1);
      if (last && cells[member]!.v - cells[last[0]!]!.v < SAME_LINE * letterSize) last.push(member);
      else lines.push([member]);
    }
    lines.flatMap((line) => line.sort((a, b) => cells[a]!.u - cells[b]!.u)).forEach((member, at) => (places[member] = { id, at }));
    id++;
  }
  return places;
}
