import { describe, expect, it } from 'vitest';
import type { CellBox } from '../frame/cells-in-frame';
import { cellKinds } from './cell-kinds';

const LETTER_SIZE = 20;

/** Ô chữ ngoài bảng, cao 20, mép trái x, mép trên y. */
const at = (text: string, x: number, y: number, width = text.length * 10) => ({ text, prob: 0.9, box: [x, y, x + width, y + 20] as CellBox, labels: [] as string[], inTable: false, isHeader: false });

/** Loại của từng ô. */
const kindsOf = (cells: ReturnType<typeof at>[]) => Object.fromEntries(cellKinds(cells, LETTER_SIZE).map((kind, index) => [cells[index]!.text, kind]));

describe('cellKinds', () => {
  // Giấy rộng 800: tên giấy ở giữa, các dòng nhãn – giá trị, câu dẫn, phần kí tên
  const page = [
    at('Giấy xác nhận kết quả', 295, 40),
    at('Họ và tên', 50, 150), at('NGUYỄN VĂN AN', 180, 150),
    at('Lớp:', 50, 200), at('K48', 180, 200),
    at('Ngày sinh: 01/02/2003', 50, 250),
    at('Giấy này dùng để bổ sung hồ sơ học tập của sinh viên tại trường', 50, 320, 700),
    at('HIỆU TRƯỞNG', 550, 700),
  ];

  it('tiêu đề, nhãn, giá trị, chữ khác', () => {
    expect(kindsOf(page)).toEqual({
      'Giấy xác nhận kết quả': 'title',
      'Họ và tên': 'label', 'NGUYỄN VĂN AN': 'value',
      'Lớp:': 'label', K48: 'value',
      'Ngày sinh: 01/02/2003': 'value',
      'Giấy này dùng để bổ sung hồ sơ học tập của sinh viên tại trường': 'other',
      'HIỆU TRƯỞNG': 'other',
    });
  });

  it('trong bảng: header, hàng chia một mình không có tên cột là tiêu đề, còn lại là giá trị', () => {
    const inTable = (text: string, x: number, y: number, more = {}) => ({ ...at(text, x, y), inTable: true, labels: ['Môn học'], ...more });
    const cells = [inTable('Môn học', 50, 100, { isHeader: true, labels: [] }), inTable('Học kỳ 2', 300, 150, { labels: [] }), inTable('Triết học', 50, 200)];
    expect(kindsOf(cells)).toEqual({ 'Môn học': 'header', 'Học kỳ 2': 'title', 'Triết học': 'value' });
  });

  it('trang trắng, ô không có chữ: không lỗi', () => {
    expect([cellKinds([], LETTER_SIZE), cellKinds([at(' ', 0, 0, 10)], LETTER_SIZE)]).toEqual([[], ['value']]);
  });
});
