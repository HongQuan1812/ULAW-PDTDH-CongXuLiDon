/* Vết mực: các điểm tối liền nhau trên ảnh xám (một chữ cái, một nét kẻ, một hạt bụi). Dùng để đo cỡ chữ trước khi đọc và đếm độ phủ chữ sau khi đọc. */

/** Một vết mực: khung bao (px, tính cả hai đầu) và điểm tối nhất. */
export interface InkBlob {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  /** 0–255 */
  darkest: number;
}

/**
 * Đi hết từng vết mực liền nhau (nối theo 4 hướng), mỗi vết gọi visit một lần.
 * @param pixels    điểm ảnh, mỗi điểm channels byte, lấy byte đầu làm độ sáng
 * @param width     bề ngang (px)
 * @param height    bề cao (px)
 * @param channels  số byte mỗi điểm
 * @param inkLevel  điểm tối hơn mức này là mực
 * @param visit     nhận từng vết mực
 */
export function forEachInkBlob(
  pixels: Uint8Array,
  width: number,
  height: number,
  channels: number,
  inkLevel: number,
  visit: (blob: InkBlob) => void,
): void {
  const seen = new Uint8Array(width * height);
  const stack: number[] = [];
  const isInk = (index: number) => pixels[index * channels]! < inkLevel;
  for (let start = 0; start < seen.length; start++) {
    if (seen[start] || !isInk(start)) continue;
    const blob: InkBlob = { minX: width, maxX: 0, minY: height, maxY: 0, darkest: 255 };
    seen[start] = 1;
    stack.push(start);
    while (stack.length) {
      const index = stack.pop()!;
      const x = index % width;
      const y = (index - x) / width;
      blob.darkest = Math.min(blob.darkest, pixels[index * channels]!);
      blob.minX = Math.min(blob.minX, x);
      blob.maxX = Math.max(blob.maxX, x);
      blob.minY = Math.min(blob.minY, y);
      blob.maxY = Math.max(blob.maxY, y);
      for (const next of [x > 0 ? index - 1 : -1, x < width - 1 ? index + 1 : -1, y > 0 ? index - width : -1, y < height - 1 ? index + width : -1]) {
        if (next < 0 || seen[next] || !isInk(next)) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
    visit(blob);
  }
}

/**
 * Hai cạnh khung của vết mực, ngắn trước.
 * @param blob  vết mực
 * @returns     [cạnh ngắn, cạnh dài] (px)
 */
export function blobSides(blob: InkBlob): [number, number] {
  return [blob.maxX - blob.minX + 1, blob.maxY - blob.minY + 1].sort((a, b) => a - b) as [number, number];
}
