import { describe, expect, it } from 'vitest';
import type { Plane } from '../clean/erase-table-lines/pixel-ops';
import type { CellBox } from '../frame/cells-in-frame';
import { labelCells } from './label-cells';

const LETTER_SIZE = 20;

/** Đường kẻ [x0, y0, x1, y1], dày 4 px. */
type Rule = [number, number, number, number];

/** Trang 800 × 600, có sẵn các đường kẻ; slope: cả trang nghiêng, đi ngang 1 px thì xuống chừng đó px. */
function pageWith(rules: Rule[], slope = 0): Plane {
  const [width, height] = [800, 600];
  const pixels = new Uint8Array(width * height);
  for (const [x0, y0, x1, y1] of rules) {
    for (let y = y0; y < y1 + 4; y++) for (let x = x0; x < x1 + 4; x++) pixels[(y + Math.round(slope * x)) * width + x] = 255;
  }
  return { pixels, width, height };
}

/** Đường kẻ của bảng đủ ô: các vạch dọc xs, vạch ngang ys. */
const gridRules = (xs: number[], ys: number[]): Rule[] => [
  ...xs.map((x): Rule => [x, ys[0]!, x, ys.at(-1)!]),
  ...ys.map((y): Rule => [xs[0]!, y, xs.at(-1)!, y]),
];

/** Ô chữ rộng 60, cao 20 có tâm ở (x, y). */
const at = (text: string, x: number, y: number, halfWidth = 30) => ({ text, prob: 0.9, box: [x - halfWidth, y - 10, x + halfWidth, y + 10] as CellBox });

/** Nhãn của ô có chữ này. */
function labelsOf(text: string, cells: ReturnType<typeof at>[], grid: Plane = pageWith([])) {
  return labelCells(cells, grid, LETTER_SIZE).cells[cells.findIndex((cell) => cell.text === text)]!.labels;
}

describe('labelCells: trong bảng', () => {
  const simple = gridRules([100, 300, 500, 700], [100, 160, 220, 280]);
  const header = [at('Môn học', 200, 130), at('TC', 400, 130), at('Điểm', 600, 130)];

  it('nhãn là tên cột, hàng nào cũng vậy; ô header không có nhãn', () => {
    const cells = [...header, at('Triết', 200, 190), at('3', 400, 190), at('8.4', 600, 250)];
    expect(labelCells(cells, pageWith(simple), LETTER_SIZE).cells.map(({ labels }) => labels)).toEqual([[], [], [], ['Môn học'], ['TC'], ['Điểm']]);
  });

  it('ghi ô nằm trong hay ngoài bảng', () => {
    const cells = [...header, at('8.4', 600, 250), at('Ghi chú', 200, 400)];
    expect(labelCells(cells, pageWith(simple), LETTER_SIZE).cells.map(({ inTable }) => inTable)).toEqual([true, true, true, true, false]);
  });

  it('trang nghiêng vẫn đúng cột', () => {
    const slope = 0.08;
    const tilted = [...header, at('8.4', 600, 250), at('Tin', 200, 250)].map(({ text, prob, box }) => {
      const drop = Math.round((slope * (box[0] + box[2])) / 2);
      return { text, prob, box: [box[0], box[1] + drop, box[2], box[3] + drop] as CellBox };
    });
    expect([labelsOf('8.4', tilted, pageWith(simple, slope)), labelsOf('Tin', tilted, pageWith(simple, slope))]).toEqual([['Điểm'], ['Môn học']]);
  });

  it('chữ xuống dòng trong một ô header: mỗi mảnh một nhãn, theo thứ tự đọc', () => {
    const cells = [at('Môn học', 200, 130), at('Điểm', 600, 118), at('thi', 600, 144), at('8.4', 600, 190)];
    expect(labelsOf('8.4', cells, pageWith(simple))).toEqual(['Điểm', 'thi']);
  });

  it('header hai tầng: gom từ trên xuống, ô gộp dọc chỉ một nhãn; bỏ dòng tên bảng gộp hết các cột', () => {
    const rules: Rule[] = [
      // Vạch ngang: mép trên, dưới tên bảng, giữa hai tầng (chỉ cột Điểm), đáy header, mép dưới
      [100, 40, 700, 40], [100, 100, 700, 100], [300, 160, 700, 160], [100, 220, 700, 220], [100, 280, 700, 280],
      [100, 40, 100, 280], [300, 100, 300, 280], [500, 160, 500, 280], [700, 40, 700, 280],
    ];
    const cells = [at('KẾT QUẢ', 400, 70), at('MÔN HỌC', 200, 160), at('ĐIỂM', 500, 130), at('LT', 400, 190), at('TH', 600, 190), at('Tin', 200, 250), at('9', 600, 250)];
    expect([labelsOf('9', cells, pageWith(rules)), labelsOf('Tin', cells, pageWith(rules))]).toEqual([['ĐIỂM', 'TH'], ['MÔN HỌC']]);
  });

  it('không chắc thì để trống: ô gộp nằm dưới nhiều cột, header không có chữ', () => {
    const merged = simple.filter(([x0]) => x0 !== 300).concat([[300, 100, 300, 220]]);
    expect(labelsOf('Cộng', [...header, at('Cộng', 300, 250)], pageWith(merged))).toEqual([]);
    expect(labelsOf('3', [header[0]!, at('3', 400, 190)], pageWith(simple))).toEqual([]);
  });

  it('hàng đầu đã là dữ liệu: bảng không có header, không lấy dữ liệu làm tên cột', () => {
    const rows = [130, 190, 250].flatMap((y, row) => [at(`Môn số ${row}`, 200, y), at('3', 400, y), at(`${row + 6}.5`, 600, y)]);
    expect(labelCells(rows, pageWith(simple), LETTER_SIZE).cells.map(({ labels, kind }) => [labels, kind])).toEqual(rows.map(() => [[], 'value']));
  });

  it('bảng không có đường kẻ: dựng cột từ chữ thẳng hàng', () => {
    const rows = [0, 1, 2, 3, 4].flatMap((row) => [at(`Môn số ${row}`, 150, 140 + row * 40), at('3', 400, 140 + row * 40), at(`${row + 4}.5`, 600, 140 + row * 40)]);
    const cells = [at('Môn học', 150, 100), at('TC', 400, 100), at('Điểm', 600, 100), ...rows];
    const { tables, cells: labelled } = labelCells(cells, pageWith([]), LETTER_SIZE);
    expect(tables).toHaveLength(1);
    expect(labelled.map(({ kind }) => kind)).toEqual([...Array(3).fill('header'), ...Array(15).fill('value')]);
    expect(labelled.slice(3).map(({ labels }) => labels[0])).toEqual([0, 1, 2, 3, 4].flatMap(() => ['Môn học', 'TC', 'Điểm']));
  });

  it('bảng không có đường kẻ: dòng thông tin có hai con số nằm trên tên cột không phải dữ liệu, cột nào cũng chỉ nhận tên của mình', () => {
    const info = [at('Ngành', 50, 70), at('Tin học', 300, 70, 80), at('Niên khóa', 450, 70), at('2003', 600, 70), at('2006', 690, 70), at('Hiện diện', 50, 100), at('Sinh viên đã ra trường', 350, 100, 200)];
    const header = [at('STT', 50, 140), at('Mã MH', 150, 140), at('Tên môn học', 300, 140), at('Tín chỉ', 450, 140), at('Điểm', 600, 140)];
    const rows = [0, 1, 2, 3, 4].flatMap((row) => [at(`${row + 1}`, 50, 180 + row * 40), at(`AN00${row}`, 150, 180 + row * 40), at(`Anh văn ${row}`, 300, 180 + row * 40), at('6.0', 450, 180 + row * 40), at(`${row + 4}.5`, 600, 180 + row * 40)]);
    const { cells } = labelCells([...info, ...header, ...rows], pageWith([]), LETTER_SIZE);
    expect(cells.slice(0, info.length).every(({ inTable }) => !inTable)).toBe(true);
    expect(cells.slice(info.length + header.length).map(({ labels }) => labels)).toEqual([0, 1, 2, 3, 4].flatMap(() => [['STT'], ['Mã MH'], ['Tên môn học'], ['Tín chỉ'], ['Điểm']]));
  });

  it('tên cột là từ nào cũng được: bảng không phải bảng điểm, có dòng thông tin chung nằm trên', () => {
    const info = [at('Kho', 50, 70), at('Quận 4', 300, 70, 80), at('Năm', 450, 70), at('2003', 600, 70), at('2006', 690, 70)];
    const header = [at('Vị trí', 50, 140), at('Ký hiệu', 150, 140), at('Hàng hóa', 300, 140), at('Đơn giá', 450, 140), at('Thành tiền', 600, 140)];
    const rows = [0, 1, 2, 3, 4].flatMap((row) => [at(`${row + 1}`, 50, 180 + row * 40), at(`AN00${row}`, 150, 180 + row * 40), at(`Ghế gỗ ${row}`, 300, 180 + row * 40), at('6.0', 450, 180 + row * 40), at(`${row + 4}.5`, 600, 180 + row * 40)]);
    const { cells } = labelCells([...info, ...header, ...rows], pageWith([]), LETTER_SIZE);
    expect(cells.slice(0, info.length).every(({ inTable }) => !inTable)).toBe(true);
    expect(cells.slice(info.length + header.length).map(({ labels }) => labels)).toEqual([0, 1, 2, 3, 4].flatMap(() => [['Vị trí'], ['Ký hiệu'], ['Hàng hóa'], ['Đơn giá'], ['Thành tiền']]));
  });

  it('khung viền một ô không phải bảng', () => {
    const cells = [at('Họ tên', 200, 130), at('An', 400, 130)];
    expect(labelsOf('An', cells, pageWith(gridRules([50, 750], [50, 500])))).toEqual(['Họ tên']);
  });
});

describe('labelCells: ngoài bảng', () => {
  const label = (cells: ReturnType<typeof at>[]) => labelCells(cells, pageWith([]), LETTER_SIZE).cells.map(({ value, labels, inTable }) => ({ value, labels, inTable }));

  it("có ':' và chữ hai bên: cắt ở dấu ':' đầu tiên", () => {
    expect(label([at('Họ tên: Nguyễn Văn A', 200, 100, 100)])).toEqual([{ value: 'Nguyễn Văn A', labels: ['Họ tên'], inTable: false }]);
    expect(label([at('Giờ: 08:30', 200, 100)])).toEqual([{ value: '08:30', labels: ['Giờ'], inTable: false }]);
  });

  it("':' thiếu chữ một bên: cả ô là giá trị, nhãn là ô bên trái", () => {
    expect(label([at('Xếp loại:', 200, 100), at(': 6.68', 300, 100)])[1]).toEqual({ value: ': 6.68', labels: ['Xếp loại:'], inTable: false });
  });

  it('lấy cả bên trái và bên trên', () => {
    const cells = [at('Listening', 200, 100), at('Reading', 300, 100), at('6.5', 200, 130), at('7.0', 300, 130)];
    expect(labelsOf('7.0', cells)).toEqual(['6.5', 'Reading']);
  });

  it('không có ô nào ở gần: để trống; ô không có chữ không làm nhãn', () => {
    expect(labelsOf('Xa', [at('Trên cao', 200, 100), at('Xa', 200, 300)])).toEqual([]);
    expect(labelsOf('8', [at('  ', 200, 100), at('8', 300, 100)])).toEqual([]);
  });
});
