/* Xếp lại chữ trong khung theo vị trí: cùng hàng thì trái sang phải, hàng trên trước hàng dưới. Tesseract có lúc tách bảng thành từng cột,
   đọc hết tên môn rồi mới tới điểm; xếp lại thì điểm đứng ngay sau tên môn của nó. Ảnh vùng khung phải đứng thẳng (cropRegion đã xoay). */
import { median } from '../clean/erase-table-lines/number-stats';
import type { OcrWord } from '../quality/tesseract-output';

/** Hai từ lệch nhau theo chiều dọc dưới chừng này lần cỡ chữ là cùng hàng. */
const SAME_ROW = 0.55;

/** Dòng dùng để đo độ nghiêng: ít nhất 3 từ, dài hơn 6 lần cỡ chữ, dốc dưới 0,2 (hơn nữa là đọc nhầm). */
const MIN_SLOPE_WORDS = 3;
const MIN_SLOPE_LENGTH = 6;
const MAX_SLOPE = 0.2;

/** Độ nghiêng tại một chỗ: lấy ở giữa của chừng này dòng gần nhất (giấy cong thì mỗi chỗ nghiêng một kiểu). */
const NEAR_LINES = 9;

/** Tâm của từ. */
const centerX = (word: OcrWord) => word.left + word.width / 2;
const centerY = (word: OcrWord) => word.top + word.height / 2;

/**
 * Đo độ nghiêng của chữ theo các dòng Tesseract đã nhận.
 * @param words       các từ
 * @param letterSize  cỡ chữ (px)
 * @returns           hàm cho biết độ dốc quanh một độ cao; không có dòng nào đủ dài: 0
 */
function measureSlope(words: readonly OcrWord[], letterSize: number): (y: number) => number {
  const lines = new Map<string, OcrWord[]>();
  for (const word of words) lines.set(word.line, [...(lines.get(word.line) ?? []), word]);
  const slopes = [...lines.values()].flatMap((line) => {
    const [first, last] = [line[0]!, line.at(-1)!];
    const length = centerX(last) - centerX(first);
    const slope = (centerY(last) - centerY(first)) / length;
    const isClear = line.length >= MIN_SLOPE_WORDS && length > MIN_SLOPE_LENGTH * letterSize && Math.abs(slope) < MAX_SLOPE;
    return isClear ? [{ y: (centerY(first) + centerY(last)) / 2, slope }] : [];
  });
  return (y) => {
    const near = slopes.toSorted((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y)).slice(0, NEAR_LINES);
    return near.length ? median(near.map((line) => line.slope)) : 0;
  };
}

/**
 * Xếp các từ theo thứ tự đọc.
 * @param words  các từ trên ảnh vùng khung
 * @returns      từng hàng từ trên xuống, trong hàng từ trái sang phải
 */
export function toReadingOrder(words: readonly OcrWord[]): OcrWord[][] {
  if (!words.length) return [];
  const letterSize = median(words.map((word) => word.height));
  const slopeAt = measureSlope(words, letterSize);

  // Đi từ trái sang phải: từ nối vào hàng có từ cuối ngang tầm nó nhất, tính cả độ nghiêng; không hàng nào ngang tầm thì mở hàng mới
  const rows: OcrWord[][] = [];
  for (const word of words.toSorted((a, b) => a.left - b.left)) {
    let nearestRow: OcrWord[] | null = null;
    let nearestGap = SAME_ROW * letterSize;
    for (const row of rows) {
      const last = row.at(-1)!;
      const expectedY = centerY(last) + slopeAt(centerY(last)) * (centerX(word) - centerX(last));
      const gap = Math.abs(centerY(word) - expectedY);
      if (gap < nearestGap) [nearestRow, nearestGap] = [row, gap];
    }
    if (nearestRow) nearestRow.push(word);
    else rows.push([word]);
  }

  // Xếp hàng theo độ cao ở mép trái: hàng bắt đầu ở giữa khung mà trang nghiêng thì phải kéo về mép trái mới so được
  const leftEdge = Math.min(...words.map(centerX));
  const heightAtLeft = ([first]: OcrWord[]) => centerY(first!) - slopeAt(centerY(first!)) * (centerX(first!) - leftEdge);
  return rows.sort((a, b) => heightAtLeft(a) - heightAtLeft(b));
}
