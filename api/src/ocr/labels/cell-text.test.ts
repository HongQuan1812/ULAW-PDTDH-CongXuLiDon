import { describe, expect, it } from 'vitest';
import { repeatedInColumn } from './cell-text';

/** Các ô lặp lại của bảng, ghi bằng 'hàng:cột'; mỗi cột rộng 100. */
function repeatedOf(table: string[][]): string[] {
  const rows = table.map((texts, row) => texts.map((text, column) => ({ text, row, column })));
  return [...repeatedInColumn(rows, ({ text, column }) => ({ text, from: column * 100, to: column * 100 + 90 }))].map(({ row, column }) => `${row}:${column}`).sort();
}

describe('repeatedInColumn', () => {
  it('chữ lặp lại trong một cột; trùng chữ mà khác cột thì không tính', () => {
    expect(repeatedOf([['STT', 'Môn', 'Điểm'], ['1', 'Anh', 'Miễn'], ['2', 'Tin', 'Miễn'], ['3', 'Miễn', '8.4']])).toEqual(['1:2', '2:2']);
  });

  it('hàng tên cột in lại giữa bảng không phải dữ liệu', () => {
    expect(repeatedOf([['STT', 'Môn', 'Điểm'], ['1', 'Anh', '7.5'], ['STT', 'Môn', 'Điểm'], ['1', 'Tin', '8.4']])).toEqual([]);
  });
});
