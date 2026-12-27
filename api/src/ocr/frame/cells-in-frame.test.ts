import { describe, expect, it } from 'vitest';
import { cellsInFrame, frameInReading, joinRows, type CellBox, type PageCells } from './cells-in-frame';

describe('frameInReading', () => {
  it('trang ngang: giữ nguyên khung', () => {
    expect(frameInReading({ left: 10, top: 20, width: 30, height: 40 }, 200, false)).toEqual([10, 20, 40, 60]);
  });

  it('trang dọc (đã xoay trái 90°): đổi sang toạ độ trang xoay', () => {
    // Trang gốc rộng 200: khung x 10–40, y 20–60 → trên trang xoay x 20–60, y 160–190
    expect(frameInReading({ left: 10, top: 20, width: 30, height: 40 }, 200, true)).toEqual([20, 160, 60, 190]);
  });
});

describe('cellsInFrame', () => {
  const frame: CellBox = [100, 100, 300, 200];
  const cell = (box: CellBox, row = 0) => ({ row, box });

  it('ô nằm trọn trong khung: lấy nguyên', () => {
    expect(cellsInFrame([cell([120, 120, 200, 150])], frame)).toEqual([cell([120, 120, 200, 150])]);
  });

  it('dọc: nằm trong khung từ nửa chiều cao thì lấy, ít hơn thì bỏ', () => {
    // Ô cao 40: lấn 20 (đúng nửa) thì lấy, lấn 10 thì bỏ
    expect(cellsInFrame([cell([120, 180, 200, 220])], frame)).toHaveLength(1);
    expect(cellsInFrame([cell([120, 190, 200, 230])], frame)).toEqual([]);
    expect(cellsInFrame([cell([120, 70, 200, 110])], frame)).toEqual([]);
  });

  it('dọc: lấy thì giữ nguyên chiều cao ô, không cắt theo khung', () => {
    expect(cellsInFrame([cell([120, 170, 200, 210])], frame)).toEqual([cell([120, 170, 200, 210])]);
  });

  it('ngang: ô lòi ra ngoài khung thì cắt bớt phần lòi ra', () => {
    expect(cellsInFrame([cell([50, 120, 350, 150], 3)], frame)).toEqual([cell([100, 120, 300, 150], 3)]);
  });

  it('ngang: ô nằm ngoài khung, hoặc chỉ chạm mép vài px: bỏ', () => {
    expect(cellsInFrame([cell([310, 120, 400, 150]), cell([20, 120, 102, 150])], frame)).toEqual([]);
  });
});

describe('joinRows', () => {
  it('mỗi hàng một dòng, trong hàng trái sang phải, bỏ ô không có chữ', () => {
    const cells: PageCells['cells'] = [
      { row: 2, box: [300, 0, 350, 10] },
      { row: 1, box: [200, 0, 250, 10] },
      { row: 2, box: [100, 0, 150, 10] },
      { row: 1, box: [10, 0, 50, 10] },
      { row: 3, box: [10, 0, 50, 10] },
    ];
    expect(joinRows(cells, ['8.5', 'Văn', 'Toán', 'Môn', '  '])).toBe('Môn ___ Văn\nToán ___ 8.5');
  });

  it('không ô nào có chữ: chuỗi rỗng', () => {
    expect(joinRows([], [])).toBe('');
  });
});
