/* Phép tính trên điểm ảnh dùng để tìm đường kẻ bảng: xoay trục, đóng (lấp chỗ tối nhỏ), trung bình ô, median, làm liền / bỏ vệt trên một hàng.
   Mọi hàm chỉ đi theo hàng ngang; cần theo chiều dọc thì đổi trục ảnh (transpose) rồi gọi lại. */

/** Ảnh một kênh: mỗi điểm một byte, hết hàng này tới hàng kia. */
export interface Plane {
  pixels: Uint8Array;
  width: number;
  height: number;
}

/** Cỡ ô khi đổi trục: đi từng ô nhỏ để bộ nhớ đệm của CPU dùng được. */
const TRANSPOSE_TILE = 64;

/**
 * Chỉ số hàng / cột khi ra ngoài ảnh: soi gương qua mép (không lặp lại điểm ở mép).
 * @param index  chỉ số, có thể âm hoặc quá mép
 * @param size   số hàng / cột
 * @returns      chỉ số trong ảnh
 */
export function mirrorIndex(index: number, size: number): number {
  if (size === 1) return 0;
  const period = 2 * (size - 1);
  const wrapped = ((index % period) + period) % period;
  return wrapped < size ? wrapped : period - wrapped;
}

/**
 * Đổi trục ảnh: hàng thành cột.
 * @param plane  ảnh
 * @returns      ảnh mới, rộng và cao đổi chỗ
 */
export function transpose({ pixels, width, height }: Plane): Plane {
  const turned = new Uint8Array(pixels.length);
  for (let tileY = 0; tileY < height; tileY += TRANSPOSE_TILE) {
    const endY = Math.min(height, tileY + TRANSPOSE_TILE);
    for (let tileX = 0; tileX < width; tileX += TRANSPOSE_TILE) {
      const endX = Math.min(width, tileX + TRANSPOSE_TILE);
      for (let y = tileY; y < endY; y++) {
        for (let x = tileX; x < endX; x++) turned[x * height + y] = pixels[y * width + x]!;
      }
    }
  }
  return { pixels: turned, width: height, height: width };
}

/**
 * Mặt nạ các điểm vượt một mức. (Vòng lặp thường: Uint8Array.from kèm hàm chậm hơn cả chục lần trên ảnh lớn.)
 * @param levels  mỗi điểm một số
 * @param limit   mức phải vượt qua
 * @returns       1: lớn hơn mức, 0: không
 */
export function maskAbove(levels: Uint8Array | Uint16Array, limit: number): Uint8Array {
  const mask = new Uint8Array(levels.length);
  for (let index = 0; index < levels.length; index++) if (levels[index]! > limit) mask[index] = 1;
  return mask;
}

/**
 * Độ đậm của mực: nền giấy sáng hơn điểm ảnh bao nhiêu.
 * @param paper   độ sáng nền giấy tại mỗi điểm
 * @param pixels  ảnh xám
 * @returns       0–255, chỗ sáng hơn nền là 0
 */
export function subtractPaper(paper: Uint8Array | Float32Array, pixels: Uint8Array): Uint8Array {
  const darkness = new Uint8Array(pixels.length);
  for (let index = 0; index < pixels.length; index++) {
    const darker = Math.floor(paper[index]! + 0.5) - pixels[index]!;
    if (darker > 0) darkness[index] = darker;
  }
  return darkness;
}

/**
 * Thay mỗi điểm bằng điểm sáng nhất (hoặc tối nhất) trong cửa sổ quanh nó trên cùng hàng. Sửa thẳng trên ảnh.
 * Chia hàng thành khúc dài bằng cửa sổ, tính trước từ hai đầu khúc: thời gian không phụ thuộc cỡ cửa sổ.
 * @param plane     ảnh
 * @param size      cỡ cửa sổ (px, số lẻ)
 * @param brighter  true: lấy điểm sáng nhất; false: tối nhất
 */
function slideExtreme({ pixels, width, height }: Plane, size: number, brighter: boolean): void {
  // Tìm điểm tối nhất = tìm điểm sáng nhất trên ảnh đảo màu
  const flip = brighter ? 0 : 255;
  const radius = size >> 1;
  const paddedLength = Math.ceil((width + 2 * radius) / size) * size;
  const padded = new Uint8Array(paddedLength);
  const fromLeft = new Uint8Array(paddedLength);
  const fromRight = new Uint8Array(paddedLength);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) padded[x + radius] = pixels[row + x]! ^ flip;
    for (let start = 0; start < paddedLength; start += size) {
      let extreme = 0;
      for (let at = start; at < start + size; at++) {
        if (padded[at]! > extreme) extreme = padded[at]!;
        fromLeft[at] = extreme;
      }
      extreme = 0;
      for (let at = start + size - 1; at >= start; at--) {
        if (padded[at]! > extreme) extreme = padded[at]!;
        fromRight[at] = extreme;
      }
    }
    for (let x = 0; x < width; x++) {
      const left = fromRight[x]!;
      const right = fromLeft[x + size - 1]!;
      pixels[row + x] = (left > right ? left : right) ^ flip;
    }
  }
}

/**
 * Lấp mọi chỗ tối nhỏ hơn ô vuông (chữ, đường kẻ), chỉ còn nền giấy. Với mặt nạ 0 / 1: lấp khe hở nhỏ giữa các chỗ có mực.
 * @param plane  ảnh
 * @param size   cạnh ô vuông (px, số lẻ)
 * @returns      ảnh mới
 */
export function closeSquare(plane: Plane, size: number): Plane {
  const widened = { ...plane, pixels: plane.pixels.slice() };
  slideExtreme(widened, size, true);
  const turned = transpose(widened);
  slideExtreme(turned, size, true);
  slideExtreme(turned, size, false);
  const closed = transpose(turned);
  slideExtreme(closed, size, false);
  return closed;
}

/**
 * Trung bình của ô vuông quanh mỗi điểm.
 * @param source  mỗi điểm một số
 * @param width   bề ngang (px)
 * @param height  bề cao (px)
 * @param size    cạnh ô vuông (px, số lẻ)
 * @returns       trung bình tại mỗi điểm
 */
export function boxMean(source: ArrayLike<number>, width: number, height: number, size: number): Float32Array {
  const radius = size >> 1;
  const area = size * size;
  const means = new Float32Array(width * height);
  const mirroredX = Int32Array.from({ length: width + 2 * radius }, (_, index) => mirrorIndex(index - radius, width));

  // Tổng của từng cột trong ô, dời xuống một hàng thì thêm hàng mới, bớt hàng cũ
  const columnSums = new Float64Array(width);
  const addRow = (y: number, sign: number) => {
    const row = mirrorIndex(y, height) * width;
    for (let x = 0; x < width; x++) columnSums[x]! += sign * source[row + x]!;
  };
  for (let y = -radius; y < radius; y++) addRow(y, 1);

  for (let y = 0; y < height; y++) {
    addRow(y + radius, 1);
    let sum = 0;
    for (let at = 0; at < 2 * radius; at++) sum += columnSums[mirroredX[at]!]!;
    for (let x = 0; x < width; x++) {
      sum += columnSums[mirroredX[x + 2 * radius]!]!;
      means[y * width + x] = sum / area;
      sum -= columnSums[mirroredX[x]!]!;
    }
    addRow(y - radius, -1);
  }
  return means;
}

/**
 * Median 5×5: bỏ đốm lẻ, giữ mép chỗ sáng chỗ tối.
 * @param plane  ảnh
 * @returns      ảnh mới
 */
export function median5({ pixels, width, height }: Plane): Plane {
  const smoothed = new Uint8Array(pixels.length);
  const counts = new Int32Array(256);
  const rows = new Int32Array(5);
  const clampX = (x: number) => Math.min(width - 1, Math.max(0, x));
  for (let y = 0; y < height; y++) {
    for (let at = 0; at < 5; at++) rows[at] = Math.min(height - 1, Math.max(0, y + at - 2)) * width;
    counts.fill(0);
    for (let x = -3; x < 2; x++) for (const row of rows) counts[pixels[row + clampX(x)]!]!++;

    // Dời cửa sổ một cột: thêm cột phải, bớt cột trái, nhích median theo số điểm tối hơn nó
    let median = 0;
    let darker = 0;
    for (let x = 0; x < width; x++) {
      const added = clampX(x + 2);
      const removed = clampX(x - 3);
      for (let at = 0; at < 5; at++) {
        const incoming = pixels[rows[at]! + added]!;
        const outgoing = pixels[rows[at]! + removed]!;
        if (incoming === outgoing) continue;
        counts[incoming]!++;
        counts[outgoing]!--;
        if (incoming < median) darker++;
        if (outgoing < median) darker--;
      }
      while (darker > 12) darker -= counts[--median]!;
      while (darker + counts[median]! <= 12) darker += counts[median++]!;
      smoothed[y * width + x] = median;
    }
  }
  return { pixels: smoothed, width, height };
}

/**
 * Nối các vệt cách nhau một khe hẹp trên từng hàng của mặt nạ 0 / 1. Sửa thẳng trên mặt nạ.
 * @param mask  mặt nạ
 * @param size  khe ngắn hơn chừng này (px, số lẻ) thì lấp; khe sát mép ảnh: ngắn hơn hoặc bằng nửa chừng này
 */
export function closeGaps({ pixels, width, height }: Plane, size: number): void {
  for (let row = 0; row < height * width; row += width) {
    let gapStart = 0;
    for (let x = 0; x <= width; x++) {
      if (x < width && !pixels[row + x]) continue;
      const gap = x - gapStart;
      const touchesEdge = gapStart === 0 || x === width;
      if (gap > 0 && gap < width && (touchesEdge ? gap <= size >> 1 : gap < size)) pixels.fill(1, row + gapStart, row + x);
      gapStart = x + 1;
    }
  }
}

/**
 * Bỏ các vệt ngắn trên từng hàng của mặt nạ 0 / 1. Sửa thẳng trên mặt nạ.
 * @param mask  mặt nạ
 * @param size  vệt ngắn hơn chừng này (px) thì bỏ; vệt chạm mép ảnh (có thể còn dài ra ngoài) chỉ cần hơn nửa chừng này
 */
export function dropShortRuns({ pixels, width, height }: Plane, size: number): void {
  for (let row = 0; row < height * width; row += width) {
    let runStart = 0;
    for (let x = 0; x <= width; x++) {
      if (x < width && pixels[row + x]) continue;
      const length = x - runStart;
      const touchesEdge = runStart === 0 || x === width;
      if (length > 0 && (touchesEdge ? length <= size >> 1 : length < size)) pixels.fill(0, row + runStart, row + x);
      runStart = x + 1;
    }
  }
}

/**
 * Nới mặt nạ 0 / 1 thêm một điểm lên trên và xuống dưới.
 * @param mask  mặt nạ
 * @returns     mặt nạ mới
 */
export function thickenVertically({ pixels, width, height }: Plane): Plane {
  const thick = pixels.slice();
  for (let index = 0; index < pixels.length; index++) {
    if (!pixels[index]) continue;
    if (index >= width) thick[index - width] = 1;
    if (index + width < pixels.length) thick[index + width] = 1;
  }
  return { pixels: thick, width, height };
}
