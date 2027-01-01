/* Đổi ảnh thành điểm ảnh xám để tính toán. */
import sharp from 'sharp';
import type { Plane } from './erase-table-lines/pixel-ops';

/**
 * Điểm ảnh xám của một ảnh.
 * @param image  ảnh PNG
 * @param angle  xoay trước khi lấy, theo chiều kim đồng hồ
 * @returns      ảnh một kênh
 * @throws       Error ảnh hỏng
 */
export async function toPlane(image: Buffer, angle: 0 | 90 | 180 | 270 = 0): Promise<Plane> {
  const { data, info } = await sharp(image).rotate(angle).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
  return { pixels: data, width: info.width, height: info.height };
}
