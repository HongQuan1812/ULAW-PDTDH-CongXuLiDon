/* Luồng riêng đo cách chụp của một ảnh rồi kết thúc. Mở bằng measure-photo.ts. */
import { parentPort, workerData } from 'node:worker_threads';
import { measurePlanes, type PhotoToMeasure } from './measure-planes';

parentPort!.postMessage(measurePlanes(workerData as PhotoToMeasure));
