/* Xóa đường kẻ bảng ở luồng riêng (việc này chiếm CPU vài giây). */
import { runInWorker, workerFileAt } from '../../run-in-worker';
import { eraseRulesWithGrid, type ErasedWithGrid } from './erase-table-lines';
import type { Plane } from './pixel-ops';

const WORKER_FILE = workerFileAt('./ocr/clean/erase-table-lines/erase-table-lines.worker.mjs');

/**
 * Xóa đường kẻ bảng, không chặn máy chủ.
 * @param gray        ảnh xám đã làm phẳng nền, chữ đã về cỡ chuẩn; vẫn dùng được sau khi gọi
 * @param workerFile  tệp của luồng; chỉ đổi khi test
 * @returns           ảnh mới cùng cỡ, mặt nạ đường kẻ
 * @throws            Error luồng hỏng (vd hết RAM)
 */
export async function eraseRulesInWorker(gray: Plane, workerFile = WORKER_FILE): Promise<ErasedWithGrid> {
  return workerFile ? runInWorker<ErasedWithGrid>(workerFile, gray) : eraseRulesWithGrid(gray);
}
