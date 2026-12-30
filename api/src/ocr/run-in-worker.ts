/* Chạy một phép tính ảnh nặng ở luồng riêng: chạy ở luồng chính thì cả máy chủ đứng theo. Mỗi việc một luồng, xong thì tắt, RAM được trả lại ngay. */
import { Worker } from 'node:worker_threads';

/** Đang chạy thẳng mã nguồn (Vitest), chưa đóng gói nên không có tệp của luồng. */
const RUNS_FROM_SOURCE = import.meta.url.endsWith('.ts');

/**
 * Tệp của một luồng sau khi đóng gói; mã gọi nó nằm ngay trong dist/ (tsdown.config.ts).
 * @param path  đường dẫn trong dist/, vd './ocr/photo/measure-photo.worker.mjs'
 * @returns     tệp; đang chạy thẳng mã nguồn: null (tính ngay ở luồng chính)
 */
export function workerFileAt(path: string): URL | null {
  return RUNS_FROM_SOURCE ? null : new URL(path, import.meta.url);
}

/**
 * Mở luồng, đưa dữ liệu vào, đợi kết quả luồng gửi về.
 * @param workerFile  tệp của luồng
 * @param input       dữ liệu, được chép sang luồng nên bên gọi vẫn dùng tiếp được
 * @returns           kết quả
 * @throws            Error luồng hỏng (vd hết RAM)
 */
export function runInWorker<Output>(workerFile: URL, input: unknown): Promise<Output> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(workerFile, { workerData: input });
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', (code) => reject(new Error(`Luồng tính ảnh dừng khi chưa có kết quả (mã ${code}).`)));
  });
}
