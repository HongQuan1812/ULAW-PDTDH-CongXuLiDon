/* Xóa đường kẻ bảng ở luồng riêng: việc này chiếm CPU vài giây, chạy ở luồng chính thì cả máy chủ đứng theo. */
import { Worker } from 'node:worker_threads';
import { eraseRulesWithGrid, type ErasedWithGrid } from './erase-table-lines';
import type { Plane } from './pixel-ops';

/** Tệp của luồng sau khi đóng gói; mã gọi nó nằm ngay trong dist/ (tsdown.config.ts). */
const WORKER_FILE = new URL('./ocr/clean/erase-table-lines/erase-table-lines.worker.mjs', import.meta.url);

/** Đang chạy thẳng mã nguồn (Vitest), chưa đóng gói nên không có tệp của luồng: xóa ngay ở luồng chính. */
const RUNS_FROM_SOURCE = import.meta.url.endsWith('.ts');

/**
 * Xóa đường kẻ bảng, không chặn máy chủ.
 * @param gray        ảnh xám đã làm phẳng nền, chữ đã về cỡ chuẩn; vẫn dùng được sau khi gọi
 * @param workerFile  tệp của luồng; chỉ đổi khi test
 * @returns           ảnh mới cùng cỡ, mặt nạ đường kẻ
 * @throws            Error luồng hỏng (vd hết RAM)
 */
export function eraseRulesInWorker(gray: Plane, workerFile = RUNS_FROM_SOURCE ? null : WORKER_FILE): Promise<ErasedWithGrid> {
  if (!workerFile) return Promise.resolve(eraseRulesWithGrid(gray));
  return new Promise((resolve, reject) => {
    const worker = new Worker(workerFile, { workerData: gray });
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', (code) => reject(new Error(`Luồng xóa đường kẻ dừng khi chưa có kết quả (mã ${code}).`)));
  });
}
