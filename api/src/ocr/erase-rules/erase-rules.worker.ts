/* Luồng riêng xóa đường kẻ một ảnh rồi kết thúc, RAM được trả lại ngay. Mở bằng erase-rules-in-worker.ts. */
import { parentPort, workerData } from 'node:worker_threads';
import { eraseRulesWithGrid } from './erase-rules';
import type { Plane } from './pixel-ops';

// Vùng nhớ của ảnh, mặt nạ được chuyển hẳn về luồng chính, không chép lại
const result = eraseRulesWithGrid(workerData as Plane);
parentPort!.postMessage(result, [result.erased.pixels.buffer as ArrayBuffer, result.grid.pixels.buffer as ArrayBuffer]);
