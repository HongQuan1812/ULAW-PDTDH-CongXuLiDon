import { describe, expect, it } from 'vitest';
import { cellsInFrame, frameInReading, joinRows, machineCells, type CellBox, type ReadCell } from './cells-in-frame';

/** Ô đã đọc, chữ và hàng đặt được. */
const cell = (box: CellBox, text = 'chữ', row = 0): ReadCell => ({ row, box, text, prob: 0.9 });

describe('frameInReading', () => {
  it('trang ngang: đổi % sang px', () => {
    expect(frameInReading([5, 20, 15, 40], { size: [200, 100], turned: false })).toEqual([10, 20, 40, 60]);
  });

  it('trang dọc (đã xoay trái 90°): đổi sang toạ độ trang xoay', () => {
    // Trang gốc 200 × 100, lúc đọc là 100 × 200: khung x 10–40, y 20–60 → trên trang xoay x 20–60, y 160–190
    expect(frameInReading([5, 20, 15, 40], { size: [100, 200], turned: true })).toEqual([20, 160, 60, 190]);
  });
});

describe('cellsInFrame', () => {
  const frame: CellBox = [100, 100, 300, 200];
  const picked = (box: CellBox) => cellsInFrame([cell(box)], frame).length === 1;

  it('ô nằm trọn trong khung: lấy', () => {
    expect(picked([120, 120, 200, 150])).toBe(true);
  });

  it('hơn nửa ô nằm trong khung thì lấy, đúng nửa hoặc ít hơn thì bỏ', () => {
    // Dọc: ô cao 40, lấn 30 / 20 / 10
    expect([170, 180, 190].map((top) => picked([120, top, 200, top + 40]))).toEqual([true, false, false]);
    // Ngang: ô rộng 100, lấn 60 / 50 / 40
    expect([240, 250, 260].map((left) => picked([left, 120, left + 100, 150]))).toEqual([true, false, false]);
  });

  it('ô lòi ra ngoài mà vẫn lấy thì giữ trọn chữ, trọn khung của ô', () => {
    expect(cellsInFrame([cell([50, 120, 290, 150], 'Nguyễn Văn A')], frame)).toEqual([cell([50, 120, 290, 150], 'Nguyễn Văn A')]);
  });

  it('ô nằm chéo ngoài khung (lệch cả ngang lẫn dọc): bỏ', () => {
    expect(picked([400, 300, 500, 340])).toBe(false);
  });
});

describe('joinRows', () => {
  it('mỗi hàng một dòng, trong hàng trái sang phải, bỏ ô không có chữ', () => {
    const cells = [
      cell([300, 0, 350, 10], '8.5', 2),
      cell([200, 0, 250, 10], 'Văn', 1),
      cell([100, 0, 150, 10], 'Toán', 2),
      cell([10, 0, 50, 10], 'Môn', 1),
      cell([10, 0, 50, 10], '  ', 3),
    ];
    expect(joinRows(cells)).toBe('Môn ___ Văn\nToán ___ 8.5');
  });

  it('không ô nào có chữ: chuỗi rỗng', () => {
    expect(joinRows([])).toBe('');
  });
});

describe('machineCells', () => {
  it('hàng đếm lại từ 0 trong khung, bỏ ô không có chữ, giữ giá trị, nhãn, trong hay ngoài bảng', () => {
    const labelled = (row: number, text: string, value: string, labels: string[], inTable = true) => ({ ...cell([0, 0, 10, 10], text, row), value, labels, inTable });
    const cells = [labelled(7, ' ', ' ', ['TC']), labelled(9, '8.4', '8.4', ['ĐIỂM', 'LT']), labelled(8, 'Tên: An', 'An', ['Tên'], false), labelled(9, 'Tin', 'Tin', [])];
    expect(machineCells(cells)).toEqual([
      { row: 1, value: '8.4', labels: ['ĐIỂM', 'LT'], inTable: true },
      { row: 0, value: 'An', labels: ['Tên'], inTable: false },
      { row: 1, value: 'Tin', labels: [], inTable: true },
    ]);
  });
});
