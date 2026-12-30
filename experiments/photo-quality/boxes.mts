/* Đọc đáp án, kết quả chạy và ghép box: dùng chung cho score.mts và readable.mts. */
import { readFileSync, readdirSync } from 'node:fs';

/** Khung [trái, trên, phải, dưới]. */
export type Box = [number, number, number, number];

/** Một box đáp án (ground-truth/guide.md). */
export interface TruthBox { id: number; box: Box; gia_tri: string; nhan: string[] }

/** Đáp án một ảnh; tọa độ trên ảnh gốc đã xoay theo EXIF. */
export interface TruthPage { size: [number, number]; loai: string; o: TruthBox[] }

/** Một ô máy đọc; value, labels, inTable chỉ có khi chạy MODE=app. */
export interface MachineBox { row: number; box: Box; text: string; prob: number; value: string; labels: string[]; inTable: boolean }

/** Kết quả đọc một ảnh (pages.mts); tọa độ ô theo hướng đọc. */
export interface PageRun {
  turned: boolean;
  /** Cỡ ảnh máy đọc, trước khi xoay */
  clean: [number, number];
  measure: { hasText: boolean; confidence: number; realWords: number; coverage: number };
  cells: MachineBox[];
}

/** Khung máy chồng khung đáp án từ chừng này (phần chung chia phần gộp) là đúng chỗ. */
const MIN_OVERLAP = 0.5;

/** Các tệp đáp án. @returns tên tệp "<ảnh>.json", theo thứ tự chữ cái */
export const truthFiles = (): string[] => readdirSync('/labels').filter((name) => name.endsWith('.json')).sort();

/** Đọc một tệp JSON. @param path đường dẫn @returns nội dung */
export const readJson = <T,>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

/** Chuẩn hóa để so y hệt: NFC, gộp khoảng trắng. @param text chữ gốc @returns chữ đã gọn */
export const tidy = (text: string): string => text.normalize('NFC').replace(/\s+/g, ' ').trim();

/** Chữ Trung hoặc chỉ có dấu ("-"): hàm chuẩn hóa của app bỏ hết kí tự nên phải so y hệt. @param text giá trị đáp án @param normalized giá trị đã chuẩn hóa @returns true: so y hệt */
export const needsExactMatch = (text: string, normalized: string): boolean => normalized === '' || /[\u4e00-\u9fff]/.test(text);

const areaOf = (box: Box): number => (box[2] - box[0]) * (box[3] - box[1]);
const sharedArea = (first: Box, second: Box): number =>
  Math.max(0, Math.min(first[2], second[2]) - Math.max(first[0], second[0])) * Math.max(0, Math.min(first[3], second[3]) - Math.max(first[1], second[1]));

/**
 * Ghép một – một box đáp án với ô máy đọc, cặp chồng nhau nhiều ghép trước.
 * @param truth  đáp án
 * @param run    kết quả đọc
 * @returns      số thứ tự box đáp án → số thứ tự ô máy
 */
export function matchBoxes(truth: TruthPage, run: PageRun): Map<number, number> {
  // Đưa ô máy về ảnh gốc; trang dọc đã xoay trái 90° để đọc thì xoay lại
  const [cleanWidth, cleanHeight] = run.clean;
  const [scaleX, scaleY] = [truth.size[0] / cleanWidth, truth.size[1] / cleanHeight];
  const machineBoxes = run.cells.map(({ box: [left, top, right, bottom] }): Box => {
    const upright: Box = run.turned ? [cleanWidth - bottom, left, cleanWidth - top, right] : [left, top, right, bottom];
    return [upright[0] * scaleX, upright[1] * scaleY, upright[2] * scaleX, upright[3] * scaleY];
  });

  // Mọi cặp chồng nhau đủ nhiều
  const pairs: { overlap: number; truthIndex: number; machineIndex: number }[] = [];
  truth.o.forEach((truthBox, truthIndex) => machineBoxes.forEach((machineBox, machineIndex) => {
    const shared = sharedArea(truthBox.box, machineBox);
    const overlap = shared ? shared / (areaOf(truthBox.box) + areaOf(machineBox) - shared) : 0;
    if (overlap >= MIN_OVERLAP) pairs.push({ overlap, truthIndex, machineIndex });
  }));

  // Mỗi box chỉ ghép một lần
  const matched = new Map<number, number>();
  const usedMachine = new Set<number>();
  for (const { truthIndex, machineIndex } of pairs.sort((first, second) => second.overlap - first.overlap)) {
    if (matched.has(truthIndex) || usedMachine.has(machineIndex)) continue;
    matched.set(truthIndex, machineIndex);
    usedMachine.add(machineIndex);
  }
  return matched;
}
