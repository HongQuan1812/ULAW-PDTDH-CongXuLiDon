/* Đo chất lượng chữ đọc được, không cần đáp án: độ tự tin, tỉ lệ từ đúng cấu tạo, độ phủ chữ (ý nghĩa từng số: OcrPageScoresSchema). */
import type { OcrPageScores } from '@ulaw/shared';
import sharp from 'sharp';
import type { PageRead } from '../frame/cells-in-frame';
import { textCoverage } from './text-coverage';
import { isRealWord } from './vietnamese-syllable';
import { wordsInCells } from './words-in-cells';

/** Số đo một trang, chưa kèm số trang và loại trang. */
export type PageMeasure = Omit<OcrPageScores, 'page' | 'kind'>;

/**
 * Đo một trang đã đọc.
 * @param pageRead  kết quả đọc cả trang
 * @param clean     ảnh sạch của trang, hướng gốc
 * @returns         có chữ không, kèm ba số đo
 */
export async function measurePage({ turned, cells }: PageRead, clean: Buffer): Promise<PageMeasure> {
  const words = wordsInCells(cells);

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

  // Trang dọc: ô theo hướng đọc nên ảnh cũng xoay trái 90°
  const readImage = turned ? await sharp(clean).rotate(270).png({ compressionLevel: 1 }).toBuffer() : clean;
  return {
    hasText: words.length > 0,
    confidence: characterCount ? Math.floor(weightedSum / characterCount) : 0,
    realWords: !words.length ? 0 : verdicts.length ? Math.floor((realCount / verdicts.length) * 100) : 100,
    coverage: await textCoverage(readImage, words),
  };
}
