/* Đo chất lượng chữ đọc được, không cần đáp án: độ tự tin, tỉ lệ từ đúng cấu tạo, độ phủ chữ (ý nghĩa từng số: OcrResultSchema). */
import type { OcrResult } from '@ulaw/shared';
import type { OcrPage } from './tesseract-tsv';
import { textCoverage } from './text-coverage';
import { isRealWord } from './vietnamese-word';

/**
 * Đo một trang đã đọc.
 * @param page           chữ và các từ
 * @param preparedImage  ảnh đã tiền xử lí, cùng cỡ với ảnh đã đọc
 * @returns              chữ kèm ba số đo
 */
export async function measurePage({ text, words }: OcrPage, preparedImage: Buffer): Promise<Omit<OcrResult, 'data'>> {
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
    text,
    confidence: characterCount ? Math.floor(weightedSum / characterCount) : 0,
    realWords: !words.length ? 0 : verdicts.length ? Math.floor((realCount / verdicts.length) * 100) : 100,
    coverage: await textCoverage(preparedImage, words),
  };
}
