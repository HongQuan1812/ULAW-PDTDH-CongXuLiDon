/* Số ở giữa (median) của một dãy số và của một bảng đếm. */

/**
 * Số ở giữa của dãy; dãy chẵn số thì lấy trung bình hai số giữa.
 * Tìm bằng cách chia đôi dần (quickselect), không cần xếp cả dãy.
 * @param numbers  dãy số, không bị sửa
 * @returns        số ở giữa; dãy rỗng: NaN
 */
export function median(numbers: ArrayLike<number>): number {
  const count = numbers.length;
  if (!count) return NaN;
  const pool = Float64Array.from(numbers);
  const middle = count >> 1;

  // Dồn số nhỏ sang trái, số lớn sang phải cho tới khi vị trí giữa đứng đúng chỗ
  let low = 0;
  let high = count - 1;
  while (low < high) {
    const pivot = pool[(low + high) >> 1]!;
    let left = low;
    let right = high;
    while (left <= right) {
      while (pool[left]! < pivot) left++;
      while (pool[right]! > pivot) right--;
      if (left > right) break;
      const swapped = pool[left]!;
      pool[left++] = pool[right]!;
      pool[right--] = swapped;
    }
    if (middle <= right) high = right;
    else if (middle >= left) low = left;
    else break;
  }
  if (count % 2) return pool[middle]!;

  let below = -Infinity;
  for (let index = 0; index < middle; index++) below = Math.max(below, pool[index]!);
  return (below + pool[middle]!) / 2;
}

/**
 * Số đứng ở một phần của dãy, tính từ bảng đếm.
 * @param counts  counts[n] = số lần gặp số n
 * @param part    0–1, vd 0.5 là số ở giữa
 * @returns       số đứng ở chỗ đó; bảng rỗng: 0
 */
export function percentileOfCounts(counts: ArrayLike<number>, part: number): number {
  let total = 0;
  for (let number = 0; number < counts.length; number++) total += counts[number]!;
  let passed = 0;
  for (let number = 0; number < counts.length; number++) {
    passed += counts[number]!;
    if (passed > (total - 1) * part) return number;
  }
  return 0;
}
