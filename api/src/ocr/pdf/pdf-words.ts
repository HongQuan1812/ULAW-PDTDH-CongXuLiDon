/* Các từ có sẵn trong lớp chữ của PDF: đọc kết quả pdftotext -bbox, biết chữ nằm hướng nào, đưa vị trí sang px của ảnh trang. */
import { median } from '../clean/erase-table-lines/number-stats';
import type { CellBox } from '../frame/cells-in-frame';

/** Một từ và khung của nó. */
export interface PdfWord {
  text: string;
  box: CellBox;
}

/** Lớp chữ của một trang. */
export interface PdfPageWords {
  /** Diện tích trang, inch vuông */
  area: number;
  /** Các từ, đúng thứ tự trong tệp; không có lớp chữ: [] */
  words: PdfWord[];
}

/** Số điểm của một inch trong PDF. */
export const POINTS_PER_INCH = 72;

/** Góc xoay trang theo chiều kim đồng hồ. */
export type TurnAngle = 0 | 90 | 180 | 270;

/** Chiều cao khung chữ của pdftotext so với cỡ chữ đo trên ảnh (chiều cao nét chữ). */
const LETTER_IN_BOX = 0.5;
/** Từ có từ chừng này kí tự thì nhìn khung biết được chữ nằm ngang hay dọc. */
const LONG_WORD = 4;
/** Hai từ liền nhau trên cùng dòng: lệch nhau, đè lên nhau không quá chừng này lần bề cao chữ. */
const SAME_LINE = 0.25;

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/**
 * Đổi mã HTML (&amp;, &#39;…) về chữ thường, chuẩn hóa dấu tiếng Việt.
 * @param text  chữ trong kết quả pdftotext
 * @returns     chữ thật; mã lạ thì giữ nguyên
 */
const plainText = (text: string) =>
  text.replace(/&(?:#(\d+)|(\w+));/g, (code, number?: string, name?: string) => (number ? String.fromCodePoint(Number(number)) : (ENTITIES[name!] ?? code))).normalize('NFC');

/**
 * Đọc kết quả của pdftotext -bbox.
 * @param html  HTML pdftotext in ra
 * @returns     lớp chữ của từng trang. Vị trí từ tính bằng điểm trên trang như người xem thấy (đã xoay theo cờ xoay của trang); cỡ trang pdftotext ghi thì chưa xoay nên chỉ dùng diện tích
 */
export function parsePdfWords(html: string): PdfPageWords[] {
  return html
    .split('<page ')
    .slice(1)
    .map((page) => {
      const [, width, height] = /^width="([\d.]+)" height="([\d.]+)"/.exec(page) ?? [];
      const words = [...page.matchAll(/<word xMin="([-\d.]+)" yMin="([-\d.]+)" xMax="([-\d.]+)" yMax="([-\d.]+)">(.*?)<\/word>/g)];
      return {
        area: (Number(width) * Number(height)) / POINTS_PER_INCH ** 2,
        words: words.map(([, x0, y0, x1, y1, text]): PdfWord => ({ text: plainText(text!), box: [Number(x0), Number(y0), Number(x1), Number(y1)] })),
      };
    });
}

/**
 * Phải xoay trang bao nhiêu để chữ xuôi. Khung của từ dài cho biết chữ nằm ngang hay dọc; hai từ liền nhau trên cùng dòng cho biết đọc về phía nào.
 * @param words  các từ của trang, đúng thứ tự trong tệp
 * @returns      góc xoay theo chiều kim đồng hồ
 */
export function textAngle(words: readonly PdfWord[]): TurnAngle {
  const longWords = words.filter(({ text }) => [...text].length >= LONG_WORD);
  const isVertical = longWords.filter(({ box: [x0, y0, x1, y1] }) => y1 - y0 > x1 - x0).length > longWords.length / 2;

  // along: toạ độ theo dòng chữ · across: theo bề cao của chữ
  const [along, across] = isVertical ? ([1, 0] as const) : ([0, 1] as const);
  let forward = 0;
  words.slice(1).forEach(({ box }, index) => {
    const before = words[index]!.box;
    const thick = before[across + 2]! - before[across];
    if (Math.abs(box[across] - before[across]) > SAME_LINE * thick) return;
    const [ahead, behind] = [box[along] - before[along + 2]!, before[along] - box[along + 2]!];
    if (ahead > -SAME_LINE * thick && ahead < thick) forward++;
    else if (behind > -SAME_LINE * thick && behind < thick) forward--;
  });
  if (isVertical) return forward < 0 ? 90 : 270;
  return forward < 0 ? 180 : 0;
}

/**
 * Đưa các từ sang px của ảnh trang đã xoay.
 * @param words   các từ (điểm)
 * @param scale   số px của một điểm
 * @param angle   góc đã xoay ảnh (textAngle)
 * @param size    [rộng, cao] của ảnh đã xoay
 * @returns       các từ mới, cùng thứ tự
 */
export function wordsOnImage(words: readonly PdfWord[], scale: number, angle: TurnAngle, [width, height]: readonly [number, number]): PdfWord[] {
  return words.map(({ text, box }) => {
    const [x0, y0, x1, y1] = box.map((point) => point * scale) as CellBox;
    const turned: Record<TurnAngle, CellBox> = {
      0: [x0, y0, x1, y1],
      90: [width - y1, x0, width - y0, x1],
      180: [width - x1, height - y1, width - x0, height - y0],
      270: [y0, height - x1, y1, height - x0],
    };
    return { text, box: turned[angle] };
  });
}

/**
 * Cỡ chữ của trang, cùng nghĩa với cỡ chữ đo trên ảnh (PageCells.letterSize).
 * @param words  các từ chữ đã xuôi
 * @returns      cỡ chữ, cùng đơn vị với khung
 */
export const letterSizeOf = (words: readonly PdfWord[]) => median(words.map(({ box }) => box[3] - box[1])) * LETTER_IN_BOX;
