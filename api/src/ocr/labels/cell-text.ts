/* Nhìn dáng chữ của một ô đoán nó có phải giá trị không, để tìm header: số, mã, điểm chữ; bảng có kẻ thì thêm chữ lặp lại trong một cột. Không dùng danh sách từ nào. */

/** Giá trị: số, mã môn, điểm chữ, khoảng điểm. */
const NUMBER = /^\d{1,3}([.,]\d{1,3})?$/;
const CODE = /^(?=(.*\d){3})[A-Z\d][A-Z\d.\-_]{3,}$/;
const GRADE = /^([A-DF][+-]?|[MPR])$/;
const RANGE = /^\d+[.,]\d+ ?- ?\d+[.,]\d+$/;
/** Hai ô cùng cột: chồng lên nhau từ chừng này phần ô rộng hơn. */
const SAME_COLUMN = 0.6;
/** Hai hàng giống nhau từ chừng này phần số ô là một hàng tên cột in lại. */
const SAME_ROW = 0.75;
/** Số có thể là tên cột ("10", "4" dưới "Điểm"). */
export const SCALE = /^(10|0?4|100)$/;

/**
 * Bỏ dấu, chữ thường, chỉ giữ chữ số và vài dấu.
 * @param text  chữ gốc
 * @returns     chữ đã gọn
 */
export const plainOf = (text: string) => text.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9.,+\- ]/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Chữ trông như giá trị: số, mã môn, điểm chữ, khoảng điểm.
 * @param text  chữ gốc
 * @returns     true: giống giá trị
 */
export const looksLikeValue = (text: string) => {
  const trimmed = text.trim().replace(/[.*]+$/, '');
  return NUMBER.test(trimmed) || CODE.test(trimmed) || GRADE.test(trimmed) || RANGE.test(trimmed);
};

/**
 * Các ô có chữ lặp lại ở hàng khác trong cùng một cột ("Miễn", "Đạt"…): tên cột chỉ in một lần nên chữ lặp lại là giá trị.
 * Hai hàng giống nhau gần hết là tên cột in lại giữa bảng, không tính là lặp.
 * Chỉ dùng cho bảng có kẻ: cột dựng từ chữ thẳng hàng hay lệch, tên cột in lại ở mỗi học kỳ sẽ bị nhận nhầm là giá trị (experiments/photo-quality, mục 19).
 * @param rows    các hàng, mỗi hàng gồm các ô
 * @param textOf  lấy chữ và bề ngang [trái, phải] của một ô
 * @returns       các ô có chữ lặp lại
 */
export function repeatedInColumn<T>(rows: readonly (readonly T[])[], textOf: (cell: T) => { text: string; from: number; to: number }): Set<T> {
  const sizes: number[] = [];
  const sameText = new Map<string, { cell: T; row: number; from: number; to: number }[]>();
  rows.forEach((cells, row) => {
    const written = cells.map((cell) => ({ cell, ...textOf(cell) })).filter(({ text }) => text.trim());
    sizes.push(written.length);
    for (const { cell, text, from, to } of written) {
      const plain = plainOf(text);
      if (/[a-z]/.test(plain)) sameText.set(plain, [...(sameText.get(plain) ?? []), { cell, row, from, to }]);
    }
  });

  // Các cặp ô trùng chữ, cùng cột, gom theo cặp hàng
  const pairs = new Map<string, { rows: [number, number]; cells: [T, T][] }>();
  for (const places of sameText.values()) {
    places.forEach((a, index) => {
      for (const b of places.slice(index + 1)) {
        if (a.row === b.row || Math.min(a.to, b.to) - Math.max(a.from, b.from) < SAME_COLUMN * Math.max(a.to - a.from, b.to - b.from)) continue;
        const key = `${a.row}-${b.row}`;
        const pair = pairs.get(key) ?? { rows: [a.row, b.row], cells: [] };
        pair.cells.push([a.cell, b.cell]);
        pairs.set(key, pair);
      }
    });
  }
  return new Set([...pairs.values()].filter((pair) => pair.cells.length < SAME_ROW * Math.max(sizes[pair.rows[0]]!, sizes[pair.rows[1]]!)).flatMap(({ cells }) => cells.flat()));
}
