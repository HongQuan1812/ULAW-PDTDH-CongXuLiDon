/* Tiền xử lí ảnh trước khi đọc chữ: ảnh chụp tối, bóng đổ thì Tesseract bỏ sót cả vùng tối mà độ tự tin vẫn cao, nên phải làm sáng đều nền trước.
   Đã so trên ảnh giấy tờ giả (đủ mức tối, nhiễu, mờ, nghiêng): cân bằng histogram toàn ảnh làm hỏng ảnh rõ;
   cân bằng từng vùng (CLAHE) ghép thêm vào cách này không tốt hơn; tẩy trắng nền nhạt làm mất chữ của ảnh mờ. */
import sharp from 'sharp';

/** Độ nhòe (px) để lấy độ sáng nền: đủ lớn để chữ tan hết, chỉ còn chỗ sáng chỗ tối. */
const BACKGROUND_BLUR = 40;

/** Độ sáng của nền sau khi làm phẳng (0–255). */
const BACKGROUND_LEVEL = 235;

/** Điểm tối hơn mức này là mực khi tìm đường kẻ. */
const INK_LEVEL = 160;

/** Đường kẻ bảng: vệt mực thẳng dài từ chừng này (px, và ít nhất 1/25 cạnh dài của ảnh); nét chữ ngắn hơn nhiều. */
const RULE_MIN_LENGTH = 60;

/** Gaussian nhẹ để bớt nhiễu hạt (px); mạnh hơn thì mất nét chữ nhỏ. */
const NOISE_BLUR = 0.7;

/** Phóng to xong mà cạnh dài quá chừng này (px) thì không phóng: chữ đã đủ lớn, phóng nữa chỉ tốn RAM và thời gian. */
const ENLARGED_MAX_SIDE = 4000;

/**
 * Mở ảnh: xoay theo hướng chụp, nền trong suốt thành trắng, đổi sang xám.
 * @param image  ảnh JPG / PNG
 * @returns      ảnh để xử lí tiếp
 */
const grayscale = (image: Buffer) => sharp(image).rotate().flatten({ background: '#fff' }).toColourspace('b-w');

/**
 * Xóa đường kẻ ngang, dọc (bảng điểm kẻ ô làm Tesseract bỏ sót chữ trong ô). Sửa thẳng trên mảng điểm ảnh.
 * @param pixels  điểm ảnh xám, mỗi điểm một byte
 * @param width   bề ngang (px)
 * @param height  bề cao (px)
 */
function eraseRules(pixels: Buffer, width: number, height: number): void {
  const minLength = Math.max(RULE_MIN_LENGTH, Math.round(Math.max(width, height) / 25));

  // Đi dọc một hàng / cột: vệt mực đủ dài thì tẩy, kèm một điểm hai bên cho hết viền mờ
  const eraseAlong = (start: number, step: number, count: number, side: number) => {
    let runStart = 0;
    for (let position = 0; position <= count; position++) {
      if (position < count && pixels[start + position * step]! < INK_LEVEL) continue;
      if (position - runStart >= minLength) {
        for (let at = runStart; at < position; at++) {
          const index = start + at * step;
          for (const target of [index - side, index, index + side]) {
            if (target >= 0 && target < pixels.length) pixels[target] = BACKGROUND_LEVEL;
          }
        }
      }
      runStart = position + 1;
    }
  };
  for (let y = 0; y < height; y++) eraseAlong(y * width, 1, width, width);
  for (let x = 0; x < width; x++) eraseAlong(x, width, height, 1);
}

/**
 * Xoay theo hướng chụp, đổi sang xám, chia cho độ sáng nền (nền sáng đều), xóa đường kẻ bảng, khử nhiễu.
 * @param image  ảnh JPG / PNG
 * @returns      ảnh PNG xám
 * @throws       Error ảnh hỏng, không đọc được
 */
export async function prepareImage(image: Buffer): Promise<Buffer> {
  const { data: pixels, info } = await grayscale(image)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const raw = { width: info.width, height: info.height, channels: info.channels };
  const background = await sharp(pixels, { raw }).blur(BACKGROUND_BLUR).toColourspace('b-w').raw().toBuffer();

  for (let index = 0; index < pixels.length; index++) {
    pixels[index] = Math.min(255, (pixels[index]! / Math.max(1, background[index]!)) * BACKGROUND_LEVEL);
  }
  eraseRules(pixels, info.width, info.height);
  return sharp(pixels, { raw }).blur(NOISE_BLUR).png({ compressionLevel: 1 }).toBuffer();
}

/**
 * Xoay hẳn ảnh chụp ngang, ngược cho đứng.
 * @param image    ảnh JPG / PNG
 * @param degrees  xoay thêm theo chiều kim đồng hồ, sau khi đã xoay theo hướng chụp: 90, 180, 270
 * @returns        ảnh PNG đã đứng
 */
export function turnImage(image: Buffer, degrees: number): Promise<Buffer> {
  return sharp(image).autoOrient().rotate(degrees).png({ compressionLevel: 1 }).toBuffer();
}

/**
 * Phóng to ảnh nhỏ, để đọc lại khi chữ li ti (vd bảng điểm) đọc chưa đạt. Kết quả còn phải qua prepareImage.
 * Không làm nét: vệt đường kẻ, hạt nhiễu cũng gắt lên theo, độ tự tin thấp đi.
 * @param image  ảnh JPG / PNG
 * @param scale  phóng to mấy lần
 * @returns      ảnh PNG đã phóng to; ảnh vốn đã lớn: null
 */
export async function enlargeSmallImage(image: Buffer, scale: number): Promise<Buffer | null> {
  const { width, height } = await sharp(image).metadata();
  const side = Math.max(width, height) * scale;
  if (side > ENLARGED_MAX_SIDE) return null;
  return grayscale(image).resize({ width: side, height: side, fit: 'inside' }).png({ compressionLevel: 1 }).toBuffer();
}

/**
 * Chỉ xoay theo hướng chụp và đổi sang xám, cùng cỡ với ảnh của prepareImage. Dùng để đọc lại khi ảnh đã làm phẳng nền đọc chưa đạt:
 * giấy chụp trên mặt bàn có vân thì làm phẳng nền lại làm nổi vân.
 * @param image  ảnh JPG / PNG
 * @returns      ảnh PNG xám
 */
export function plainImage(image: Buffer): Promise<Buffer> {
  return grayscale(image).png({ compressionLevel: 1 }).toBuffer();
}
