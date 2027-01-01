import { describe, expect, it } from 'vitest';
import { cellsInFrame, frameInReading, joinRows, machineCells, type CellBox, type LabelledCell, type ReadCell } from './cells-in-frame';

/** Ô đã đọc, chữ và hàng đặt được. */
const cell = (box: CellBox, text = 'chữ', row = 0): ReadCell => ({ row, box, text, prob: 0.9 });

describe('frameInReading', () => {
  it('trang ngang: đổi % sang px', () => {
    expect(frameInReading([5, 20, 15, 40], { size: [200, 100], turned: false, upsideDown: false })).toEqual([10, 20, 40, 60]);
  });

  it('trang dọc (đã xoay trái 90°): đổi sang toạ độ trang xoay', () => {
    // Trang gốc 200 × 100, lúc đọc là 100 × 200: khung x 10–40, y 20–60 → trên trang xoay x 20–60, y 160–190
    expect(frameInReading([5, 20, 15, 40], { size: [100, 200], turned: true, upsideDown: false })).toEqual([20, 160, 60, 190]);
  });

  it('trang ngược đầu (đã xoay 180°): khung quay theo, kể cả khi còn xoay trái', () => {
    // Khung x 10–40, y 20–60 của trang 200 × 100 → xoay 180° thành x 160–190, y 40–80 → xoay trái nữa thành x 40–80, y 10–40
    expect(frameInReading([5, 20, 15, 40], { size: [200, 100], turned: false, upsideDown: true })).toEqual([160, 40, 190, 80]);
    expect(frameInReading([5, 20, 15, 40], { size: [100, 200], turned: true, upsideDown: true })).toEqual([40, 10, 80, 40]);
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

  it('ô dài hơn khung: hơn nửa khung nằm trên ô thì lấy trọn ô, chỉ dính một chút thì bỏ', () => {
    // Ô 'Họ tên sinh viên: Nguyễn Văn A' rộng 625, chỉ khoanh phần tên rộng 230
    const long = cell([318, 469, 943, 561], 'Họ tên sinh viên: Nguyễn Văn A');
    const below = cell([318, 550, 943, 640], 'Ngành: Luật');
    expect(cellsInFrame([long, below], [720, 460, 950, 570])).toEqual([long]);
    // Lòi ra ngoài gần nửa khung: vẫn lấy
    expect(cellsInFrame([long], [820, 460, 1050, 570])).toEqual([long]);
    // Khoanh một ô điểm, khung lấn sang ô tên môn dài kế bên
    const score = cell([400, 100, 440, 130], '8.4');
    expect(cellsInFrame([cell([50, 100, 395, 130], 'Triết học'), score], [380, 95, 445, 135])).toEqual([score]);
  });

  it('khoanh một dòng ngang: không lấy ô rác đứng dọc cao hơn khung', () => {
    const name = cell([100, 100, 400, 150], 'Triết học');
    expect(cellsInFrame([name, cell([500, 0, 540, 600], 'P')], [90, 95, 600, 155])).toEqual([name]);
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
  it('hàng đếm lại từ 0 trong khung, bỏ ô không có chữ, giữ giá trị, nhãn, trong hay ngoài bảng; ô không phải giá trị thì bỏ nhãn', () => {
    const labelled = (row: number, text: string, value: string, labels: string[], inTable = true, kind: LabelledCell['kind'] = 'value'): LabelledCell => ({
      ...cell([0, 0, 10, 10], text, row), value, labels, inTable, kind, table: inTable ? 0 : null, u: 5, v: 5,
    });
    const cells = [labelled(7, ' ', ' ', ['TC']), labelled(9, '8.4', '8.4', ['ĐIỂM', 'LT']), labelled(8, 'Tên: An', 'An', ['Tên'], false), labelled(9, 'Tin', 'Tin', []), labelled(8, 'Lớp:', 'Lớp:', ['Tên: An'], false, 'label'), labelled(7, 'BẢNG ĐIỂM', 'BẢNG ĐIỂM', [], false, 'title')];
    expect(machineCells(cells, { tables: [], letterSize: 10 }).map(({ block: _block, ...machineCell }) => machineCell)).toEqual([
      { row: 2, value: '8.4', labels: ['ĐIỂM', 'LT'], inTable: true },
      { row: 1, value: 'An', text: 'Tên: An', labels: ['Tên'], inTable: false },
      { row: 2, value: 'Tin', labels: [], inTable: true },
      { row: 1, value: 'Lớp:', labels: [], inTable: false },
      { row: 0, value: 'BẢNG ĐIỂM', labels: [], inTable: false, isTitle: true },
    ]);
  });
});
