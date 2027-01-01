/* Luồng riêng xóa đường kẻ một ảnh rồi kết thúc, RAM được trả lại ngay. Mở bằng erase-table-lines-in-worker.ts. */
import { parentPort, workerData } from 'node:worker_threads';
import type { PageBorder } from './blank-border';
import { eraseRulesWithGrid } from './erase-table-lines';
import type { Plane } from './pixel-ops';

// Vùng nhớ của ảnh, mặt nạ được chuyển hẳn về luồng chính, không chép lại
const { gray, border } = workerData as { gray: Plane; border: PageBorder };
const result = eraseRulesWithGrid(gray, border);
parentPort!.postMessage(result, [result.erased.pixels.buffer as ArrayBuffer, result.grid.pixels.buffer as ArrayBuffer]);
