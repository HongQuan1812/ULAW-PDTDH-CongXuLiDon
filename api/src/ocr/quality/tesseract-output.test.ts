import { describe, expect, it } from 'vitest';
import { parseTesseractTsv } from './tesseract-output';

const HEADER = 'level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext';
const word = (block: number, line: number, confidence: number, text: string) => `5\t1\t${block}\t1\t${line}\t1\t10\t20\t30\t40\t${confidence}\t${text}`;

describe('parseTesseractTsv', () => {
  it('lấy các từ theo thứ tự, giữ khung và độ tự tin', () => {
    const tsv = [HEADER, '1\t1\t0\t0\t0\t0\t0\t0\t9\t9\t-1\t', word(1, 1, 90, 'GIẤY'), word(1, 1, 90, 'KHÁM'), word(1, 2, 70.5, 'bệnh'), word(2, 1, 60, 'viện')].join('\n');
    const words = parseTesseractTsv(tsv);
    expect(words.map((found) => found.text)).toEqual(['GIẤY', 'KHÁM', 'bệnh', 'viện']);
    expect(words[2]).toEqual({ text: 'bệnh', confidence: 70.5, left: 10, top: 20, width: 30, height: 40, line: '1.1.1.2' });
  });

  it('không có chữ: rỗng', () => {
    expect(parseTesseractTsv([HEADER, word(1, 1, 95, ' ')].join('\n'))).toEqual([]);
  });
});
