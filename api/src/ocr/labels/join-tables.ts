/* Nối bảng bị cắt: phần bảng không có header (sang trang, ảnh khác, hay nửa phải cùng ảnh) mượn tên cột của phần có header.
   Hai phần là một bảng khi cùng số cột, tỉ lệ bề ngang các cột gần bằng nhau, chữ từng cột cùng kiểu (số, mã, chữ); STT chạy tiếp thì càng chắc. Không đủ giống, hoặc hai chỗ giống như nhau mà tên cột khác nhau: để trống.
   Làm lúc kéo khung chứ không lúc tải lên: các ảnh của một bảng điểm tải lên riêng, trang có header có thể tới sau. */
import type { LabelledCell, PageRead } from '../frame/cells-in-frame';
import { dataGroups, rowsOf } from './header-by-layout';

/** Kiểu chữ của một ô. */
type Kind = 'whole' | 'decimal' | 'code' | 'grade' | 'text';

/** Một cột của một phần bảng. */
interface Column {
  from: number;
  to: number;
  cells: LabelledCell[];
  /** Tên cột; không có: [] */
  labels: string[];
}

/** Một phần bảng: các cột liền nhau, cùng có tên hoặc cùng không có tên. */
interface Part {
  page: PageRead;
  columns: Column[];
}

/** Lệch tối đa của một vạch dọc, tính theo bề ngang phần bảng. */
const MAX_EDGE_SHIFT = 0.035;
/** Từ chừng này phần cột phải cùng kiểu chữ. */
const SAME_KINDS = 0.7;
/** Phần bảng phải có từ chừng này cột: 1 tới 2 cột thì bảng nào cũng giống. */
const MIN_COLUMNS = 3;
/** Cùng trang thì dễ là một bảng hơn; chỗ giống nhất phải hơn các chỗ khác từ chừng này. */
const SAME_PAGE_BONUS = 0.3;
const MIN_LEAD = 0.1;
/** Cột có tên khi từ chừng này phần ô mang cùng một nhãn. */
const NAMED = 0.5;

const kindOf = (text: string): Kind => {
  const plain = text.trim().replace(/[.*]+$/, '');
  if (/^\d{1,3}$/.test(plain)) return 'whole';
  if (/^\d{1,2}[.,]\d{1,2}$/.test(plain)) return 'decimal';
  if (/^(?=(.*\d){3})[\dA-Z.\-_]{4,}$/i.test(plain)) return 'code';
  if (/^[A-DF][+-]?$/.test(plain)) return 'grade';
  return 'text';
};

/** Giá trị gặp nhiều nhất và số lần gặp. */
function mostCommon<T>(items: readonly T[], keyOf: (item: T) => string): { item: T; count: number } | null {
  const counts = new Map<string, { item: T; count: number }>();
  for (const item of items) counts.set(keyOf(item), { item, count: (counts.get(keyOf(item))?.count ?? 0) + 1 });
  return [...counts.values()].sort((a, b) => b.count - a.count)[0] ?? null;
}

/**
 * Các phần bảng của một trang: cắt bảng theo nhóm hàng cùng bố cục, rồi theo chỗ tên cột bắt đầu có / hết.
 * @param page  trang đã gắn nhãn
 * @returns     các phần có tên cột, các phần không có
 */
function partsOf(page: PageRead): { named: Part[]; blank: Part[] } {
  const [named, blank]: [Part[], Part[]] = [[], []];
  for (const [tableIndex, table] of page.tables.entries()) {
    const inside = page.cells.filter((cell) => cell.table === tableIndex && cell.kind !== 'header' && cell.text.trim());
    for (const group of dataGroups(rowsOf(table, page.letterSize), page.letterSize)) {
      // Cột theo bố cục gặp nhiều nhất trong nhóm
      const length = mostCommon(group, (row) => String(row.length))!.item.length;
      const model = group.find((row) => row.length === length)!;
      const columns = model.map(({ u0, u1 }): Column => {
        const cells = inside.filter(({ u }) => u > u0 && u < u1);
        const name = mostCommon(cells, ({ labels }) => JSON.stringify(labels));
        return { from: u0, to: u1, cells, labels: name && name.count >= NAMED * cells.length ? name.item.labels : [] };
      });
      let run: Column[] = [];
      const close = () => {
        // Cột trống ở rìa (vd "Ghi chú") không có ô nào nên không biết có tên hay không: giữ lại cho đủ số cột
        if (run.length >= MIN_COLUMNS) (run.some(({ labels }) => labels.length) ? named : blank).push({ page, columns: run });
        run = [];
      };
      for (const column of columns) {
        const last = run.findLast(({ cells }) => cells.length);
        if (last && column.cells.length && !!last.labels.length !== !!column.labels.length) close();
        run.push(column);
      }
      close();
    }
  }
  return { named, blank };
}

/** Các vạch dọc, tính theo phần bề ngang: 0 là mép trái, 1 là mép phải. */
function edgesOf(columns: readonly Column[]): number[] {
  const [from, to] = [columns[0]!.from, columns.at(-1)!.to];
  return columns.map((column) => (column.to - from) / (to - from));
}

/** Cột toàn số nguyên tăng dần thì là STT. @returns số đầu, số cuối; không phải STT: null */
function countingOf({ cells }: Column): { first: number; last: number } | null {
  const numbers = [...cells].sort((a, b) => a.v - b.v).map(({ text }) => text.trim().replace(/\.$/, '')).filter((text) => /^\d{1,3}$/.test(text)).map(Number);
  const rising = numbers.slice(1).filter((number, index) => number === numbers[index]! + 1).length;
  return numbers.length >= 2 && rising >= 0.6 * (numbers.length - 1) ? { first: numbers[0]!, last: numbers.at(-1)! } : null;
}

/**
 * Hai phần giống nhau tới đâu.
 * @param source  các cột có tên
 * @param target  các cột không tên, cùng số cột
 * @returns       điểm, cao là giống hơn; không phải một bảng: null
 */
function likeness(source: readonly Column[], target: readonly Column[]): number | null {
  const edges = edgesOf(target);
  const shift = Math.max(...edgesOf(source).map((edge, index) => Math.abs(edge - edges[index]!)));
  if (shift > MAX_EDGE_SHIFT) return null;
  const pairs = source.map((column, index) => [column, target[index]!] as const).filter(([a, b]) => a.cells.length && b.cells.length);
  const same = pairs.filter(([a, b]) => mostCommon(a.cells.map(({ text }) => kindOf(text)), String)!.item === mostCommon(b.cells.map(({ text }) => kindOf(text)), String)!.item).length;
  if (pairs.length < MIN_COLUMNS || same < SAME_KINDS * pairs.length) return null;
  const [before, after] = [countingOf(source[0]!), countingOf(target[0]!)];
  const follows = before && after && after.first > before.last && after.first <= before.last + 3;
  return same / pairs.length - shift / MAX_EDGE_SHIFT / 2 + (follows ? 2 : 0);
}

/**
 * Trang có phần bảng nào không có header không: có thì mới cần đọc các trang khác để nối.
 * @param page  trang
 * @returns     true: có
 */
export const hasUnnamedTable = (page: PageRead): boolean => partsOf(page).blank.length > 0;

/**
 * Điền tên cột cho các phần bảng không có header của một trang.
 * @param page    trang cần điền
 * @param others  các trang khác có thể cùng bảng
 * @returns       các ô của trang, cùng thứ tự; ô mượn được tên cột thì mang nhãn mới và là giá trị
 */
export function withJoinedLabels(page: PageRead, others: readonly PageRead[]): LabelledCell[] {
  const { named: ownNamed, blank: blanks } = partsOf(page);
  if (!blanks.length) return page.cells;
  const named = [...ownNamed, ...others.flatMap((other) => partsOf(other).named)];
  const borrowed = new Map<LabelledCell, string[]>();
  for (const blank of blanks) {
    const options = named.flatMap((source) => {
      // Một hàng chứa nhiều phần nối nhau không có vạch ngăn riêng (bảng ba, bốn nửa)
      const size = source.columns.length;
      if (blank.columns.length % size) return [];
      const pieces = Array.from({ length: blank.columns.length / size }, (_, index) => blank.columns.slice(index * size, (index + 1) * size));
      const scores = pieces.map((piece) => likeness(source.columns, piece)).filter((score) => score !== null);
      return scores.length < pieces.length ? [] : [{ source, score: Math.min(...scores) + (source.page === page ? SAME_PAGE_BONUS : 0) }];
    }).sort((a, b) => b.score - a.score);
    const [best] = options;
    if (!best) continue;

    // Hai chỗ giống như nhau mà tên cột khác nhau: không biết mượn của chỗ nào
    const namesOf = (part: Part) => JSON.stringify(part.columns.map(({ labels }) => labels));
    if (options.some((other) => best.score - other.score < MIN_LEAD && namesOf(other.source) !== namesOf(best.source))) continue;
    blank.columns.forEach((column, index) => {
      const { labels } = best.source.columns[index % best.source.columns.length]!;
      for (const cell of column.cells) if (!cell.labels.length && labels.length) borrowed.set(cell, labels);
    });
  }
  return page.cells.map((cell) => {
    const labels = borrowed.get(cell);
    // Ô bị coi là tiêu đề chỉ vì chưa có tên cột thì giờ là giá trị; ô kết thúc bằng ':' vẫn là nhãn
    return labels ? { ...cell, labels, kind: cell.kind === 'title' ? 'value' : cell.kind } : cell;
  });
}
