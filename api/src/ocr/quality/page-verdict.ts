/* Từ các số đo của một trang ra lí do không nhận và cảnh báo. Ngưỡng đo trên 177 ảnh có nhãn (experiments/photo-quality/README.md). */
import type { OcrIssue, OcrWarning } from '@ulaw/shared';
import type { PhotoMeasure } from '../photo/measure-planes';
import type { PageMeasure } from './page-quality';

/** Ngưỡng thấp nhất (0–100) của ba số đo chữ đọc được, phải đạt cả ba. */
export const OCR_MIN = { confidence: 60, realWords: 65, coverage: 65 } as const;

/** Tờ giấy nghiêng quá chừng này (độ) thì không nhận. */
const MAX_TILT = 4;

/** Chữ trên ảnh gốc thấp hơn chừng này (px) thì không nhận. */
const MIN_LETTER_HEIGHT = 12;

/** Quá chừng này phần chữ (0–100) nằm trong các ô dính nhiều dòng thì không nhận (split/split-page.ts). */
const MAX_MERGED_LINES = 60;

/** Từ chừng này phần chữ bị mờ thì cảnh báo; ít chữ đo được quá thì không xét. */
const BLURRY_FROM = 0.15;
const MIN_LETTERS = 8;

/** Nền giấy tối hơn mức này (0–255) thì cảnh báo. */
const MIN_PAPER_LIGHT = 155;

/**
 * Lỗi cách chụp khiến trang không được nhận, biết trước khi đọc chữ.
 * @param photo        số đo cách chụp
 * @param mergedLines  phần chữ nằm trong các ô dính nhiều dòng (0–100)
 * @returns            các lỗi; không lỗi: []
 */
export function photoIssues({ tilt, letterHeight }: PhotoMeasure, mergedLines: number): OcrIssue[] {
  const issues: OcrIssue[] = [];
  if (tilt > MAX_TILT) issues.push('tilted');
  if (letterHeight !== null && letterHeight < MIN_LETTER_HEIGHT) issues.push('tinyText');
  if (mergedLines > MAX_MERGED_LINES) issues.push('mergedLines');
  return issues;
}

/**
 * Chữ đọc được có đủ tin không.
 * @param measure  số đo chữ đọc được
 * @returns        lí do không nhận; đạt cả ba ngưỡng: null
 */
export function readingIssue({ hasText, confidence, realWords, coverage }: PageMeasure): OcrIssue | null {
  if (!hasText) return 'noText';
  if (confidence < OCR_MIN.confidence || realWords < OCR_MIN.realWords) return 'unclear';
  return coverage < OCR_MIN.coverage ? 'missingText' : null;
}

/**
 * Cảnh báo cho trang đã nhận: vẫn dùng được, nhưng máy có thể đọc sai.
 * @param photo  số đo cách chụp
 * @param cells  chữ đọc được của từng ô, cùng thứ tự với photo.sharpness; ô không có chữ, số thì không xét mờ
 * @returns      các cảnh báo; không có: []
 */
export function photoWarnings({ paperLight, sharpness }: PhotoMeasure, cells: { text: string }[]): OcrWarning[] {
  const withText = sharpness.filter((_, index) => /[\p{L}\p{N}]/u.test(cells[index]!.text));
  const letters = withText.reduce((sum, cell) => sum + cell.letters, 0);
  const blurred = withText.reduce((sum, cell) => sum + cell.blurred, 0);
  const warnings: OcrWarning[] = [];
  if (letters >= MIN_LETTERS && blurred / letters >= BLURRY_FROM) warnings.push('blurry');
  if (paperLight !== null && paperLight < MIN_PAPER_LIGHT) warnings.push('dark');
  return warnings;
}
