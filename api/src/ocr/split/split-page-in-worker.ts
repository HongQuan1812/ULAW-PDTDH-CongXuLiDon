/* Tách ô một trang ở luồng riêng (việc này chiếm CPU 1 tới 2 giây). */
import type { PreparedPage } from '../clean/clean-page';
import type { Plane } from '../clean/erase-table-lines/pixel-ops';
import { toPlane } from '../clean/to-plane';
import { runInWorker, workerFileAt } from '../run-in-worker';
import { splitPage, type PageSplit } from './split-page';

const WORKER_FILE = workerFileAt('./ocr/split/split-page.worker.mjs');

/**
 * Tách ô một trang, không chặn máy chủ.
 * @param prepared    ảnh sạch, mặt nạ đường kẻ (trắng là kẻ)
 * @param workerFile  tệp của luồng; chỉ đổi khi test
 * @returns           các ô theo hướng đọc, phần chữ bị dính dòng
 * @throws            Error ảnh hỏng, luồng hỏng (vd hết RAM)
 */
export async function splitPageInWorker({ clean, grid }: PreparedPage, workerFile = WORKER_FILE): Promise<PageSplit> {
  const [cleanPlane, gridPlane] = await Promise.all([toPlane(clean), toPlane(grid)]);
  const rules: Plane = { ...gridPlane, pixels: Uint8Array.from(gridPlane.pixels, (value) => (value ? 1 : 0)) };
  return workerFile ? runInWorker<PageSplit>(workerFile, { clean: cleanPlane, rules }) : splitPage(cleanPlane, rules);
}
