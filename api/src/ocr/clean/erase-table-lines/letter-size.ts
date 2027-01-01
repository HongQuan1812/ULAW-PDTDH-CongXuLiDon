/* Cỡ chữ của ảnh, đo từ các cụm mực. Ảnh nhiều vụn (gạch của kẻ đứt, hạt, hoa văn) thì vụn đông hơn chữ, nên không lấy thẳng cụm đứng giữa. */
import { median } from './number-stats';

/** Một cụm mực: khung bao và số điểm mực. */
export interface InkBlob {
  width: number;
  height: number;
  area: number;
}

/** Mực chiếm từ chừng này phần khung là cụm đặc (hạt, gạch), không phải chữ. */
const SOLID = 0.7;
/** Chữ nằm trong khoảng này lần cỡ tạm. */
const MIN_PART = 0.4;
const MAX_PART = 2;

/**
 * Đo cỡ chữ: bỏ cụm đặc; cỡ tạm là cỡ mà các cụm nhỏ hơn chứa một nửa lượng mực; cỡ chữ là cụm đứng giữa trong các cụm gần cỡ tạm.
 * @param blobs  các cụm mực cỡ chữ cái
 * @returns      cỡ chữ (px); không có cụm nào: null
 */
export function letterSizeByInk(blobs: readonly InkBlob[]): number | null {
  const open = blobs
    .filter(({ width, height, area }) => area / (width * height) < SOLID)
    .map(({ width, height, area }) => ({ size: Math.max(width, height), area }))
    .sort((a, b) => a.size - b.size);
  const half = open.reduce((sum, { area }) => sum + area, 0) / 2;
  let passed = 0;
  const rough = open.find(({ area }) => (passed += area) >= half)?.size;
  if (rough === undefined) return null;
  return median(open.map(({ size }) => size).filter((size) => size > MIN_PART * rough && size < MAX_PART * rough));
}
