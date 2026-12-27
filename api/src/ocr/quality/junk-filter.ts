/* Lọc kí tự rác: nét kẻ, vết bẩn mà Tesseract đọc thành |, ~, —, chữ phụ âm đứng lẻ. Lọc trước khi đo chất lượng và trước khi trả chữ trong khung. */
import type { OcrWord } from './tesseract-output';

/** Điểm chữ có dấu trừ (vd B-): dấu trừ này không phải rác. */
const LETTER_GRADE = /^[A-DF]-$/;

/** Kí tự không phải chữ, số ở hai đầu từ; giữ ngoặc, %, + vì đi liền với chữ, số (vd "(Start", "Up)", "A+"). */
const EDGE_JUNK = /^[^\p{L}\p{N}(]+|[^\p{L}\p{N})+%]+$/gu;

/**
 * Bỏ phần rác của một từ.
 * @param text  từ Tesseract đọc
 * @returns     từ đã bỏ rác hai đầu; cả từ là rác: ''
 */
export function cleanWord(text: string): string {
  if (LETTER_GRADE.test(text)) return text;
  const cleaned = text.normalize('NFC').replace(EDGE_JUNK, '');
  if (!/[\p{L}\p{N}]/u.test(cleaned)) return '';

  // Chữ thường đứng một mình: chỉ nguyên âm mới là một từ (ý, ở, à, y…). Chữ hoa giữ lại: điểm A, B, C hoặc chữ viết tắt
  const isLoneLowercase = /^\p{Ll}$/u.test(cleaned);
  const baseLetter = cleaned.normalize('NFD')[0]!;
  return isLoneLowercase && !'aeiouy'.includes(baseLetter) ? '' : cleaned;
}

/**
 * Bỏ các từ rác, bỏ rác ở hai đầu các từ còn lại.
 * @param words  các từ Tesseract đọc
 * @returns      các từ còn lại, giữ thứ tự, khung và độ tự tin
 */
export function withoutJunk(words: readonly OcrWord[]): OcrWord[] {
  return words.map((word) => ({ ...word, text: cleanWord(word.text) })).filter((word) => word.text);
}
