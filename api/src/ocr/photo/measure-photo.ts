/* Đo cách chụp trên ảnh gốc: nghiêng, chữ nhỏ, chữ mờ, nền tối. Ảnh làm sạch rồi thì không còn thấy các lỗi này.
   Chỗ có chữ lấy từ các ô ai-vietocr đã tách. Ngưỡng ở quality/page-verdict.ts. Phần tính (measure-planes.ts) chạy ở luồng riêng. */
import sharp, { type Sharp } from 'sharp';
import type { Plane } from '../clean/erase-table-lines/pixel-ops';
import type { CellBox, PageCells } from '../frame/cells-in-frame';
import { runInWorker, workerFileAt } from '../run-in-worker';
import { measurePlanes, type PhotoMeasure, type PhotoToMeasure } from './measure-planes';

/** Cạnh dài của ảnh lúc đo độ sáng, độ nghiêng (px): ảnh nào cũng một cỡ để ngưỡng dùng chung. */
const LIGHT_SIDE = 2000;
const LINE_SIDE = 1600;

/** Làm mịn trước khi tìm đường thẳng (px, trên ảnh cạnh dài LIGHT_SIDE), để hạt nhiễu không cắt vụn đường. */
const LINE_BLUR = 1.25;

const WORKER_FILE = workerFileAt('./ocr/photo/measure-photo.worker.mjs');

/**
 * Đọc điểm ảnh xám của một ảnh.
 * @param image  ảnh (sharp)
 * @returns      ảnh một kênh
 */
async function toPlane(image: Sharp): Promise<Plane> {
  const { data, info } = await image.toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
  return { pixels: data, width: info.width, height: info.height };
}

/**
 * Đo cách chụp của một trang, không chặn máy chủ.
 * @param pageImage   ảnh gốc JPG / PNG của trang
 * @param page        các ô đã tách, theo ảnh sạch
 * @param workerFile  tệp của luồng; chỉ đổi khi test
 * @returns           số đo
 * @throws            Error ảnh hỏng, luồng hỏng
 */
export async function measurePhoto(pageImage: Buffer, { turned, size, cells }: Pick<PageCells, 'turned' | 'size' | 'cells'>, workerFile = WORKER_FILE): Promise<PhotoMeasure> {
  const upright = await toPlane(sharp(pageImage).rotate().flatten({ background: '#fff' }));
  const fromPlane = ({ pixels, width, height }: Plane) => sharp(pixels, { raw: { width, height, channels: 1 } });
  const fitTo = (side: number) => ({ width: side, height: side, fit: 'inside' }) as const;
  const lightPage = await toPlane(fromPlane(upright).resize(fitTo(LIGHT_SIDE)));
  const linePage = await toPlane(sharp(await fromPlane(lightPage).blur(LINE_BLUR).png({ compressionLevel: 0 }).toBuffer()).resize(fitTo(LINE_SIDE)));

  // Trang dọc: ô theo hướng đọc nên ảnh cũng xoay trái 90°
  const photo = turned ? await toPlane(fromPlane(upright).rotate(270)) : upright;
  const [scaleX, scaleY] = [photo.width / size[0], photo.height / size[1]];
  const boxes = cells.map(({ box: [x0, y0, x1, y1] }): CellBox => [x0 * scaleX, y0 * scaleY, x1 * scaleX, y1 * scaleY]);
  const input: PhotoToMeasure = { photo, boxes, lightPage, linePage };
  return workerFile ? runInWorker<PhotoMeasure>(workerFile, input) : measurePlanes(input);
}
