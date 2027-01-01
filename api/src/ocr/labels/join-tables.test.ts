import { describe, expect, it } from 'vitest';
import type { CellBox, PageRead } from '../frame/cells-in-frame';
import type { Plane } from '../clean/erase-table-lines/pixel-ops';
import { hasUnnamedTable, withJoinedLabels } from './join-tables';
import { labelCells } from './label-cells';

const LETTER_SIZE = 20;
const COLUMNS = [60, 140, 420, 540, 700];

/** Trang có một bảng kẻ 4 cột; mỗi dòng là chữ của 4 ô. */
function pageOf(rows: string[][], columns = COLUMNS): PageRead {
  const [width, height] = [800, 100 + rows.length * 50];
  const grid: Plane = { pixels: new Uint8Array(width * height), width, height };
  const fill = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y < y1; y++) grid.pixels.fill(255, y * width + x0, y * width + x1);
  };
  const bottom = 40 + rows.length * 50;
  for (const x of columns) fill(x, 40, x + 4, bottom + 4);
  for (let row = 0; row <= rows.length; row++) fill(columns[0]!, 40 + row * 50, columns.at(-1)! + 4, 44 + row * 50);
  const cells = rows.flatMap((texts, row) => texts.map((text, column) => {
    const [center, y] = [(columns[column]! + columns[column + 1]!) / 2, 65 + row * 50];
    return { row, text, prob: 0.9, box: [center - 20, y - 10, center + 20, y + 10] as CellBox };
  }));
  const { tables, cells: labelled } = labelCells(cells, grid, LETTER_SIZE);
  return { turned: false, upsideDown: false, size: [width, height], letterSize: LETTER_SIZE, tables, cells: cells.map((cell, index) => ({ ...cell, ...labelled[index]! })) };
}

const HEADER = ['STT', 'Tên môn', 'Số TC', 'Điểm'];
/** Các dòng dữ liệu, STT từ first. */
const dataRows = (first: number, count: number) => Array.from({ length: count }, (_, index) => [String(first + index), `Môn thứ ${first + index}`, '3', '7.5']);
const firstPage = pageOf([HEADER, ...dataRows(1, 5)]);
const secondPage = pageOf(dataRows(6, 5));
const labelsOf = (page: PageRead, others: PageRead[]) => withJoinedLabels(page, others).map(({ labels }) => labels);
const named = (rows: number) => Array.from({ length: rows }, () => HEADER.map((name) => [name])).flat();

describe('withJoinedLabels', () => {
  it('trang không in header mượn tên cột của trang có header', () => {
    expect([hasUnnamedTable(firstPage), hasUnnamedTable(secondPage)]).toEqual([false, true]);
    expect(labelsOf(secondPage, [firstPage])).toEqual(named(5));
    // Trang đã lưu không bị sửa
    expect(secondPage.cells.every(({ labels }) => !labels.length)).toBe(true);
  });

  it('không có trang nào để mượn, khác bề ngang cột: để trống', () => {
    const otherTable = pageOf([HEADER, ...dataRows(1, 5)], [60, 300, 380, 620, 700]);
    for (const others of [[], [otherTable]]) expect(labelsOf(secondPage, others).every((labels) => !labels.length)).toBe(true);
  });

  it('hai trang giống như nhau mà tên cột khác nhau: không đoán', () => {
    const otherNames = pageOf([['STT', 'Tên môn', 'Số tiết', 'Điểm'], ...dataRows(1, 5)]);
    expect(labelsOf(secondPage, [firstPage, otherNames]).every((labels) => !labels.length)).toBe(true);
  });
});
