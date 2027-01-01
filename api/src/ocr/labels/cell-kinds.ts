/* Loại của từng ô chữ trên trang: giá trị, header của bảng, nhãn, tiêu đề, hay chữ khác. Chỉ nhìn bố cục và dáng chữ, không dùng từ vựng của loại giấy nào.
   Xét theo thứ tự (cách chọn, số đo: experiments/photo-quality/README.md, mục 12):
   1 tiêu đề: chữ ở giữa hoặc IN HOA, không nằm ở phần cuối trang (chỗ kí tên) · 2 nhãn: ô kết thúc bằng ':' hoặc được ô bên phải nhận làm nhãn · 3 chữ khác: phần còn lại nằm ngoài bảng. */
import type { CellBox } from '../frame/cells-in-frame';

/** Loại ô: giá trị · tên cột của bảng · nhãn đứng trước giá trị ('Họ tên:') · tiêu đề · chữ khác (câu dẫn, phần kí tên). */
export type CellKind = 'value' | 'header' | 'label' | 'title' | 'other';

/** Một ô đã đọc, đã tìm nhãn. */
interface KindInput {
  text: string;
  box: CellBox;
  prob: number;
  labels: readonly string[];
  inTable: boolean;
  isHeader: boolean;
}

/** Đọc tự tin trên mức này mới dùng để đo cỡ chữ, lề của trang. */
const SURE = 0.5;
/** Ô từ chừng này chữ cái mới tính là chữ. */
const MIN_LETTERS = 4;
/** Cao từ chừng này lần ô thường gặp là chữ to, không phải nhãn. */
const BIG = 1.3;
/** Từ chừng này phần chữ cái viết hoa là IN HOA. */
const UPPER_PART = 0.8;
/** Chừng này phần cuối của trang là chỗ kí tên, không có tiêu đề. */
const FOOT = 0.3;
/** Giữa trang: tâm lệch không quá chừng này phần bề ngang, mép trái thụt vào từ chừng này phần. */
const CENTER_SHIFT = 0.05;
const MIN_INDENT = 0.1;
/** Nhãn cách giá trị IN HOA của nó không quá chừng này lần cỡ chữ. */
const LABEL_GAP = 6;
/** Hàng dữ liệu không kẻ: từ chừng này ô khác cùng dòng, có từ 2 ô là số ngắn. */
const DATA_MATES = 3;
const SHORT_NUMBER = 6;

/** Có chữ ở cả hai bên dấu ':', vd 'Họ tên: Nguyễn Văn A'. */
const LABEL_AND_VALUE = /[\p{L}\p{N}_].*:.*[\p{L}\p{N}_]/u;

/** Số đứng ở vị trí này khi xếp tăng dần; số âm: đếm từ cuối. */
const ranked = (numbers: readonly number[], rank: number) => [...numbers].sort((a, b) => a - b).at(rank)!;

/** Một ô có chữ, kèm số liệu để xét. */
interface Shown extends KindInput {
  index: number;
  height: number;
  center: number;
  /** Các chữ cái */
  letters: string[];
  endsWithColon: boolean;
  /** Nhãn và giá trị chung một ô */
  hasBoth: boolean;
  /** Các ô khác cùng dòng */
  mates: Shown[];
  /** Thuộc hàng dữ liệu của bảng không kẻ */
  isData: boolean;
}

const overlapDown = (a: CellBox, b: CellBox) => Math.min(a[3], b[3]) - Math.max(a[1], b[1]);

/**
 * Các ô có chữ, kèm số liệu.
 * @param cells  mọi ô của trang
 * @returns      các ô có chữ, thứ tự như cells
 */
function shownCells(cells: readonly KindInput[]): Shown[] {
  const shown = cells.flatMap((cell, index): Shown[] => {
    const text = cell.text.trim();
    if (!text) return [];
    const [x0, y0, x1, y1] = cell.box;
    return [{ ...cell, text, index, height: y1 - y0, center: (x0 + x1) / 2, letters: text.match(/\p{L}/gu) ?? [], endsWithColon: text.endsWith(':'), hasBoth: LABEL_AND_VALUE.test(text), mates: [], isData: false }];
  });
  for (const cell of shown) cell.mates = shown.filter((other) => other !== cell && overlapDown(cell.box, other.box) > 0.5 * Math.min(cell.height, other.height));
  const isShortNumber = ({ text }: Shown) => text.length < SHORT_NUMBER && /\p{Nd}/u.test(text);
  for (const cell of shown) cell.isData = cell.mates.length >= DATA_MATES && [cell, ...cell.mates].filter(isShortNumber).length >= 2;
  return shown;
}

/**
 * Các ô là tiêu đề.
 * @param shown      các ô có chữ
 * @param isStacked  ô căn giữa với dòng kề
 * @returns          các ô tiêu đề
 */
function findTitles(shown: readonly Shown[], isStacked: (cell: Shown) => boolean): Set<Shown> {
  // Lề của phần có chữ, bỏ vài ô ngoài cùng cho khỏi dính chữ rác
  const sure = shown.filter(({ prob }) => prob > SURE);
  const trusted = sure.length ? sure : shown;
  const wordy = trusted.filter(({ letters }) => letters.length >= MIN_LETTERS);
  const edgeCells = wordy.length ? wordy : trusted;
  const [side, end] = [Math.floor(edgeCells.length / 20), Math.floor(edgeCells.length / 50)];
  const edge = (corner: 0 | 1 | 2 | 3, rank: number) => ranked(edgeCells.map(({ box }) => box[corner]), rank);
  const [left, right, top, bottom] = [edge(0, side), edge(2, -1 - side), edge(1, end), edge(3, -1 - end)];
  const width = right - left;
  const footTop = bottom - FOOT * (bottom - top);
  // Nội dung bắt đầu từ đây: khối căn giữa nằm dưới thì không chắc là tiêu đề
  const contentTop = Math.min(...shown.filter((cell) => cell.inTable || cell.isData || cell.hasBoth || cell.endsWithColon).map(({ box }) => box[1]));
  const bodyTop = Number.isFinite(contentTop) ? contentTop : 0;

  return new Set(shown.filter((cell) => {
    const { letters, box, mates } = cell;
    if (letters.length < MIN_LETTERS || cell.endsWithColon || cell.isData || cell.hasBoth) return false;
    // Trong bảng: một mình một hàng, không có tên cột (hàng chia 'Học kỳ 2')
    if (cell.inTable) return !cell.labels.length && !mates.length;
    if (box[1] > footTop) return false;
    const isCentered = !mates.length && Math.abs(cell.center - (left + right) / 2) < CENTER_SHIFT * width && box[0] > left + MIN_INDENT * width;
    const isUpper = letters.filter((letter) => /\p{Lu}/u.test(letter)).length > UPPER_PART * letters.length;
    return isCentered || (box[1] < bodyTop && isStacked(cell)) || isUpper;
  }));
}

/**
 * Loại của mọi ô trên trang.
 * @param cells       các ô đã đọc, đã tìm nhãn, theo hướng đọc
 * @param letterSize  cỡ chữ của trang (px)
 * @returns           loại từng ô, cùng thứ tự cells; ô không có chữ: 'value'
 */
export function cellKinds(cells: readonly KindInput[], letterSize: number): CellKind[] {
  const shown = shownCells(cells);
  const kinds = cells.map(({ isHeader }): CellKind => (isHeader ? 'header' : 'value'));
  if (!shown.length) return kinds;

  // Khối căn giữa: cùng tâm với dòng kề mà mép trái lệch nhau
  const stacked = new Set(shown.filter((cell) => shown.some((other) => {
    const gap = Math.max(cell.box[1], other.box[1]) - Math.min(cell.box[3], other.box[3]);
    return other !== cell && Math.abs(cell.center - other.center) < letterSize && Math.abs(cell.box[0] - other.box[0]) > letterSize && gap > -letterSize / 2 && gap < 2 * letterSize;
  })));
  const titles = findTitles(shown, (cell) => stacked.has(cell));

  // Ghép nhãn – giá trị, từ trái sang phải: ô bên phải của một nhãn là giá trị của nó, không làm nhãn cho ô khác
  const heights = shown.filter(({ prob }) => prob > SURE).map(({ height }) => height);
  const usualHeight = ranked(heights.length ? heights : shown.map(({ height }) => height), Math.floor((heights.length || shown.length) / 2));
  const isFree = (cell: Shown) => !cell.inTable && !cell.isData && !cell.hasBoth;
  const [labels, values] = [new Set<Shown>(), new Set<Shown>()];
  for (const cell of shown.filter((candidate) => isFree(candidate) || candidate.endsWithColon).sort((a, b) => a.box[0] - b.box[0])) {
    if (values.has(cell)) continue;
    const [right] = cell.mates.filter(({ box }) => box[0] >= cell.box[2] - letterSize / 2).sort((a, b) => a.box[0] - b.box[0]);
    const canBeLabel = cell.letters.length >= 2 && !titles.has(cell) && !stacked.has(cell) && cell.height < BIG * usualHeight;
    // Ô bên phải là tiêu đề thì chỉ ghép khi sát cạnh: 'Họ và tên   NGUYỄN VĂN A'
    const takesRight = right && isFree(right) && (!titles.has(right) || values.has(right) || right.box[0] - cell.box[2] < LABEL_GAP * letterSize);
    if (!cell.endsWithColon && !(canBeLabel && takesRight)) continue;
    labels.add(cell);
    if (right && !right.endsWithColon) values.add(right);
  }

  for (const cell of shown) {
    if (cell.isHeader) continue;
    if (labels.has(cell)) kinds[cell.index] = 'label';
    else if (values.has(cell) || cell.isData || cell.hasBoth) kinds[cell.index] = 'value';
    else if (titles.has(cell)) kinds[cell.index] = 'title';
    else if (!cell.inTable) kinds[cell.index] = 'other';
  }
  return kinds;
}
