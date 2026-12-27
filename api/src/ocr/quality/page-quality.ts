/* Đo chất lượng chữ đọc được, không cần đáp án: độ tự tin, tỉ lệ từ đúng cấu tạo, độ phủ chữ (ý nghĩa từng số: OcrPageScoresSchema). */
import type { OcrPageScores } from '@ulaw/shared';
import type { OcrWord } from './tesseract-output';
import { textCoverage } from './text-coverage';
import { isRealWord } from './vietnamese-syllable';

/** Số đo một trang, chưa kèm số trang và loại trang. */
export type PageMeasure = Omit<OcrPageScores, 'page' | 'kind'>;

/**
 * Đo một trang đã đọc.
 * @param words          các từ đọc được
 * @param preparedImage  ảnh đã tiền xử lí, cùng cỡ với ảnh đã đọc
 * @returns              có chữ không, kèm ba số đo
 */
export async function measurePage(words: readonly OcrWord[], preparedImage: Buffer): Promise<PageMeasure> {
  // Độ tự tin: từ dài nặng hơn từ ngắn
  let weightedSum = 0;
  let characterCount = 0;
  for (const word of words) {
    const length = [...word.text].length;
    weightedSum += word.confidence * length;
    characterCount += length;
  }

  // Từ đúng cấu tạo: chỉ có số, mã thì không có gì để chê
  const verdicts = words.map((word) => isRealWord(word.text, word.confidence)).filter((verdict) => verdict !== null);
  const realCount = verdicts.filter(Boolean).length;

  return {
    hasText: words.length > 0,
    confidence: characterCount ? Math.floor(weightedSum / characterCount) : 0,
    realWords: !words.length ? 0 : verdicts.length ? Math.floor((realCount / verdicts.length) * 100) : 100,
    coverage: await textCoverage(preparedImage, words),
  };
}
