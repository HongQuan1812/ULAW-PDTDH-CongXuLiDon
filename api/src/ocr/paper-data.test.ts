import { describe, expect, it } from 'vitest';
import { readPaperData } from './paper-data';
import type { OcrWord } from './tesseract-tsv';

/** Một dòng chữ: mỗi ô là [vị trí trái, chữ]; chữ rộng 10 px, cách nhau 10 px. */
const line = (top: number, cells: [number, string][], height = 20, confidence = 90): OcrWord[] =>
  cells.flatMap(([start, text]) => {
    let left = start;
    return text.split(' ').map((part) => {
      const word = { text: part, confidence, left, top, width: part.length * 10, height };
      left += word.width + 10;
      return word;
    });
  });

describe('readPaperData', () => {
  it('tách tiêu đề, nơi cấp, trường có và không có dấu hai chấm; bỏ quốc hiệu', () => {
    const { fields, tables, others } = readPaperData([
      ...line(0, [[0, 'TRƯỜNG ĐẠI HỌC NHA TRANG'], [600, 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM']]),
      ...line(60, [[300, 'GIẤY CHỨNG NHẬN']], 34),
      ...line(120, [[0, 'Họ tên: Trần Thị Bình'], [500, 'Ngày sính'], [700, '06/05/1993']]),
      ...line(160, [[0, 'Lớp:'], [200, '53CNMT']], 20, 60),
      ...line(200, [[0, 'Đã hoàn thành khóa học lúc 07:30']]),
    ]);
    expect(fields).toEqual([
      { key: 'Loại giấy tờ', value: 'GIẤY CHỨNG NHẬN', confidence: 90 },
      { key: 'Nơi cấp', value: 'TRƯỜNG ĐẠI HỌC NHA TRANG', confidence: 90 },
      { key: 'Họ tên', value: 'Trần Thị Bình', confidence: 90 },
      { key: 'Ngày sính', value: '06/05/1993', confidence: 90 },
      { key: 'Lớp', value: '53CNMT', confidence: 60 },
    ]);
    expect(tables).toEqual([]);
    expect(others).toEqual(['Đã hoàn thành khóa học lúc 07:30']);
  });

  it('các hàng nhiều ô liền nhau là bảng; hai bảng cách xa nhau thì tách riêng', () => {
    const table = (top: number) => [0, 1, 2].flatMap((row) => line(top + row * 40, [[0, String(row + 1)], [100, 'Đại số'], [400, '6.1']]));
    const { tables, others } = readPaperData([...table(0), ...line(120, [[0, 'học kỳ hai']]), ...line(160, [[0, 'năm học sau']]), ...line(200, [[0, 'gồm các môn']]), ...table(240)]);
    expect(tables.map((rows) => rows.length)).toEqual([3, 3]);
    expect(tables[0]![0]).toEqual(['1', 'Đại số', '6.1']);
    expect(others).toHaveLength(3);
  });

  it('không có chữ: rỗng', () => {
    expect(readPaperData([])).toEqual({ fields: [], tables: [], others: [] });
  });
});
