import { describe, expect, it } from 'vitest';
import type { Table } from '../labels/find-tables';
import { cellBlocks } from './cell-blocks';
import type { LabelledCell } from './cells-in-frame';

const LETTER_SIZE = 20;

/** Ô chữ cao 40 (đã chừa viền) có góc trên trái ở (x, y). */
const at = (x: number, y: number, width: number, labels: string[] = ['Môn học'], kind: LabelledCell['kind'] = 'value'): LabelledCell => ({
  row: 0, box: [x, y, x + width, y + 40], text: 'chữ', prob: 0.9, value: 'chữ', labels, inTable: true, kind, table: 0, u: x + width / 2, v: y + 20,
});
/** Bảng một cột, các vạch ngang ở ys. */
const tableWith = (ys: number[], isRuled = true): Table => ({
  isRuled, slope: 0, headSlope: 0, headerBottom: 0, u0: 0, u1: 800, v0: ys[0]!, v1: ys.at(-1)!,
  cells: ys.slice(1).map((y, index) => ({ u0: 0, u1: 800, v0: ys[index]!, v1: y })),
});
const blocksOf = (cells: LabelledCell[], table: Table) => cellBlocks(cells, [table], LETTER_SIZE);

describe('cellBlocks', () => {
  it('hai dòng trong cùng ô kẻ: một cụm, đếm theo thứ tự đọc; có đường kẻ ở giữa: không', () => {
    expect(blocksOf([at(10, 130, 200), at(10, 100, 200)], tableWith([90, 180]))).toEqual([{ id: 0, at: 1 }, { id: 0, at: 0 }]);
    expect(blocksOf([at(10, 100, 200), at(10, 130, 200)], tableWith([90, 135, 180]))).toEqual([undefined, undefined]);
  });

  it('bảng không kẻ: dòng kề nhau thì chung cụm, cách xa thì không', () => {
    expect(blocksOf([at(10, 100, 200), at(10, 130, 200), at(10, 300, 200)], tableWith([90, 135, 180, 400], false))).toEqual([{ id: 0, at: 0 }, { id: 0, at: 1 }, undefined]);
  });

  it('cạnh nhau cùng dòng: khe hẹp thì chung cụm; khác tên cột, ô là nhãn thì không', () => {
    const table = tableWith([90, 180]);
    expect(blocksOf([at(10, 100, 100), at(130, 102, 100)], table)).toEqual([{ id: 0, at: 0 }, { id: 0, at: 1 }]);
    expect(blocksOf([at(10, 100, 100), at(200, 100, 100)], table)).toEqual([undefined, undefined]);
    expect(blocksOf([at(10, 100, 100), at(130, 100, 100, ['TC'])], table)).toEqual([undefined, undefined]);
    expect(blocksOf([at(10, 100, 100), at(130, 100, 100, ['Môn học'], 'label')], table)).toEqual([undefined, undefined]);
  });
});
