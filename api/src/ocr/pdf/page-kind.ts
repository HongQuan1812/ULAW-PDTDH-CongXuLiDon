/* Trang PDF là trang chữ (dùng thẳng lớp chữ có sẵn) hay trang scan (đọc như ảnh chụp). Ngưỡng đo ở experiments/pdf-text/README.md, mục 3.
   Không chắc thì coi là scan: đọc lại từ hình thì vẫn đúng, chỉ lâu hơn. */
import { isRealWord } from '../quality/vietnamese-syllable';

/** Ảnh phủ từ chừng này phần trang là trang scan, dù có lớp chữ (máy scan hay giấu sẵn chữ tự đọc dưới hình). */
const SCAN_IMAGE_COVER = 0.6;
/** Ít hơn chừng này chữ cái, chữ số thì không coi là có lớp chữ (vd chỉ có số trang). */
const MIN_LETTERS = 10;
/** Phần từ đúng cấu tạo thấp hơn chừng này là lớp chữ lỗi (font cũ TCVN3, VNI). */
const MIN_REAL_WORDS = 0.65;

/**
 * Trang có lớp chữ dùng được không.
 * @param texts       các từ trong lớp chữ của trang
 * @param imageCover  phần trang bị ảnh phủ (1 là kín)
 * @returns           true: trang chữ · false: trang scan
 */
export function isTextPage(texts: readonly string[], imageCover: number): boolean {
  if (imageCover >= SCAN_IMAGE_COVER) return false;
  if ((texts.join('').match(/[\p{L}\p{N}]/gu)?.length ?? 0) < MIN_LETTERS) return false;
  // Số, mã, chữ viết tắt thì không xét; không từ nào xét được thì tin lớp chữ
  const verdicts = texts.map((text) => isRealWord(text, 100)).filter((verdict) => verdict !== null);
  return !verdicts.length || verdicts.filter(Boolean).length / verdicts.length >= MIN_REAL_WORDS;
}
