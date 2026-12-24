/* Xếp các từ đọc được thành hàng, ô như trên giấy: đọc kiểu rời rạc thì Tesseract trả mỗi cụm chữ một mảnh, trái phải lẫn lộn. */
import { textSize, type OcrWord } from './tesseract-tsv';

/** Kí hiệu dính ở đầu, cuối từ do đọc nhầm vệt đường kẻ. */
const RULE_SCRAPS = /^[_|—¬ˆ‹[\]]+|[_|—¬ˆ‹[\]]+$/g;
/** Gạch nối ở đầu, cuối ô cũng là vệt đường kẻ; ở giữa thì giữ ("Độc lập - Tự do"). */
const EDGE_HYPHENS = /^(?:-\s+)+|(?:\s+-)+$/g;
/** Hai từ cách nhau quá chừng này lần cỡ chữ thì thuộc hai ô. */
const CELL_GAP_RATIO = 1.1;
/** Hai ô cách nhau trong một hàng khi ghép thành văn bản. */
const CELL_GAP = '   ';

/** Một ô chữ: các từ liền nhau trên cùng một hàng. */
export interface TextCell {
  text: string;
  /** 0–100, trung bình các từ */
  confidence: number;
  /** Cạnh trên của từ đầu (px) */
  top: number;
  /** Chiều cao chữ (px) */
  height: number;
}

const hasLetterOrDigit = (text: string) => /[\p{L}\p{N}]/u.test(text);
const average = (numbers: number[]) => numbers.reduce((sum, number) => sum + number, 0) / numbers.length;

/** @returns  các từ dài, khung đủ tin để biết cỡ chữ, chiều chữ */
const longWordsOf = (words: readonly OcrWord[]) => words.filter((word) => /[\p{L}\p{N}]{3}/u.test(word.text));

/**
 * Xếp các từ thành hàng từ trên xuống, mỗi hàng gồm các ô từ trái sang phải; bỏ mảnh chỉ có kí hiệu.
 * @param words  các từ đọc được, kèm khung; trang phải đứng thẳng
 * @returns      các hàng, hàng nào cũng có ít nhất một ô
 */
export function textRows(words: readonly OcrWord[]): TextCell[][] {
  const cleanWords = words
    .map((word) => ({ ...word, text: word.text.replace(RULE_SCRAPS, ''), middle: word.top + word.height / 2 }))
    .filter((word) => word.text === '-' || word.text === ':' || hasLetterOrDigit(word.text))
    .sort((a, b) => a.left - b.left);
  if (!cleanWords.length) return [];

  // Đi từ trái sang phải, so với từ ngay trước trong hàng, nên giấy hơi nghiêng vẫn đúng hàng
  const longWords = longWordsOf(cleanWords);
  const size = textSize(longWords.length ? longWords : cleanWords);
  const rows: (typeof cleanWords)[] = [];
  for (const word of cleanWords) {
    const distance = (row: typeof cleanWords) => Math.abs(row.at(-1)!.middle - word.middle);
    const nearest = rows.reduce<typeof cleanWords | null>((best, row) => (!best || distance(row) < distance(best) ? row : best), null);
    if (nearest && distance(nearest) < size / 2) nearest.push(word);
    else rows.push([word]);
  }

  const averageMiddle = (row: typeof cleanWords) => average(row.map((word) => word.middle));
  return rows
    .sort((a, b) => averageMiddle(a) - averageMiddle(b))
    .map((row) => {
      // Cách xa từ trước thì sang ô mới
      const cells: (typeof cleanWords)[] = [];
      row.forEach((word, index) => {
        const previous = row[index - 1];
        if (previous && word.left - previous.left - previous.width <= size * CELL_GAP_RATIO) cells.at(-1)!.push(word);
        else cells.push([word]);
      });
      return cells
        .map((cell) => ({
          text: cell
            .map((word) => word.text)
            .join(' ')
            .replace(EDGE_HYPHENS, ''),
          confidence: Math.floor(average(cell.map((word) => word.confidence))),
          top: cell[0]!.top,
          height: cell.map((word) => word.height).sort((a, b) => a - b)[Math.floor(cell.length / 2)]!,
        }))
        .filter((cell) => hasLetterOrDigit(cell.text));
    })
    .filter((row) => row.length);
}

/**
 * Ghép các từ thành văn bản theo hàng, trái sang phải, bỏ mảnh chỉ có kí hiệu.
 * @param words  các từ đọc được, kèm khung
 * @returns      mỗi hàng trên giấy một dòng, hai ô cách nhau vài khoảng trắng; trang nằm ngang (khung từ đứng): null
 */
export function textByRows(words: readonly OcrWord[]): string | null {
  const longWords = longWordsOf(words);
  if (longWords.filter((word) => word.height > word.width).length > longWords.length / 2) return null;
  return textRows(words)
    .map((row) => row.map((cell) => cell.text).join(CELL_GAP))
    .join('\n');
}
