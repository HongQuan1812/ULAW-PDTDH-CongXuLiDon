/* Luồng riêng xóa đường kẻ một ảnh rồi kết thúc, RAM được trả lại ngay. Mở bằng erase-rules-in-worker.ts. */
import { parentPort, workerData } from 'node:worker_threads';
import { eraseRules } from './erase-rules';
import type { Plane } from './pixel-ops';

// Vùng nhớ của ảnh được chuyển hẳn về luồng chính, không chép lại
const erased = eraseRules(workerData as Plane);
parentPort!.postMessage(erased, [erased.pixels.buffer as ArrayBuffer]);
