/* Ghép các từ của trang chữ thành ô, như các ô tách từ ảnh: các từ cùng dòng, sát nhau, không có đường kẻ đứng ở giữa. */
import type { Plane } from '../clean/erase-table-lines/pixel-ops';
import type { CellBox, ReadCell } from '../frame/cells-in-frame';
import { groupRows } from '../split/split-page';
import type { PdfWord } from './pdf-words';

/** Hai từ cách nhau dưới chừng này lần chiều cao dòng thì cùng ô. */
const WORD_GAP = 0.45;
/** Khung chữ của pdftotext cao hơn nét chữ: bớt chừng này chiều cao ở trên và ở dưới cho giống ô tách từ ảnh. */
const TRIM = 0.1;

/**
 * Giữa hai từ có vạch ngăn không. Vạch phải đi suốt bề cao dòng chữ; nét đứng của chữ thì ngắn hơn.
 * @param left   từ bên trái
 * @param right  từ bên phải, cùng dòng
 * @param mask   mặt nạ đường kẻ
 * @returns      true: có vạch, hai từ ở hai ô
 */
function isRuleBetween({ box: [, top, leftEnd, bottom] }: PdfWord, { box: [rightStart, otherTop, , otherBottom] }: PdfWord, { pixels, width }: Plane): boolean {
  const [from, to] = [Math.round(Math.max(top, otherTop)), Math.round(Math.min(bottom, otherBottom))];
  for (let x = Math.floor(leftEnd); x <= Math.ceil(rightStart); x++) {
    let y = from;
    while (y < to && pixels[y * width + x]) y++;
    if (y >= to) return true;
  }
  return false;
}

/**
 * Ghép từ thành ô, xếp ô thành hàng.
 * @param words       các từ trên ảnh, chữ đã xuôi
 * @param mask        mặt nạ đường kẻ
 * @param letterSize  cỡ chữ (px)
 * @returns           các ô từ trên xuống, trái sang phải; chữ có sẵn nên độ tự tin là 1
 */
export function cellsFromWords(words: readonly PdfWord[], mask: Plane, letterSize: number): ReadCell[] {
  const middleOf = ({ box: [, top, , bottom] }: PdfWord) => (top + bottom) / 2;

  // Đi từ trái sang: nối vào ô có từ cuối ở sát bên trái, không có thì mở ô mới
  const groups: PdfWord[][] = [];
  for (const word of words.toSorted((a, b) => a.box[0] - b.box[0])) {
    const height = word.box[3] - word.box[1];
    const group = groups.find((others) => {
      const last = others.at(-1)!;
      const gap = word.box[0] - last.box[2];
      return Math.abs(middleOf(last) - middleOf(word)) < height / 3 && gap < WORD_GAP * height && gap > -height / 2 && !isRuleBetween(last, word, mask);
    });
    if (group) group.push(word);
    else groups.push([word]);
  }

  const textOfBox = new Map<CellBox, string>();
  for (const group of groups) {
    const [top, bottom] = [Math.min(...group.map(({ box }) => box[1])), Math.max(...group.map(({ box }) => box[3]))];
    const trim = (bottom - top) * TRIM;
    const box: CellBox = [Math.round(group[0]!.box[0]), Math.round(top + trim), Math.round(group.at(-1)!.box[2]), Math.round(bottom - trim)];
    textOfBox.set(box, group.map(({ text }) => text).join(' '));
  }
  return groupRows([...textOfBox.keys()], letterSize).flatMap((boxes, row) => boxes.map((box) => ({ row, box, text: textOfBox.get(box)!, prob: 1 })));
}
