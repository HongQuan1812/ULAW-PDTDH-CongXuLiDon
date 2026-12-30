/* Số đứng ở một phần của dãy số. */

/**
 * Số đứng ở một phần của dãy, nằm giữa hai số thì lấy theo tỉ lệ.
 * @param numbers  dãy số, không bị sửa
 * @param part     0–1, vd 0.75: ba phần tư dãy nhỏ hơn số này
 * @returns        số đứng ở chỗ đó; dãy rỗng: NaN
 */
export function percentile(numbers: ArrayLike<number>, part: number): number {
  if (!numbers.length) return NaN;
  const sorted = Float64Array.from(numbers).sort();
  const at = (sorted.length - 1) * part;
  const below = Math.floor(at);
  const next = sorted[Math.min(sorted.length - 1, below + 1)]!;
  return sorted[below]! + (next - sorted[below]!) * (at - below);
}
