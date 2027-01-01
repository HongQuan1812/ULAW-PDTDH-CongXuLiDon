/* Luồng riêng tách ô một trang rồi kết thúc. Mở bằng split-page-in-worker.ts. */
import { parentPort, workerData } from 'node:worker_threads';
import type { Plane } from '../clean/erase-table-lines/pixel-ops';
import { splitPage } from './split-page';

const { clean, rules } = workerData as { clean: Plane; rules: Plane };
parentPort!.postMessage(splitPage(clean, rules));
