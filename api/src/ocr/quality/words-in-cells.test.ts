import { describe, expect, it } from 'vitest';
import { wordsInCells } from './words-in-cells';

describe('wordsInCells', () => {
  it('chia bề ngang ô theo số kí tự, từ mang độ tự tin của ô', () => {
    // 'Tin' 3 + 1, 'học' 3 + 1, 'A' 1 + 1: 10 phần của ô rộng 100
    expect(wordsInCells([{ row: 0, box: [10, 20, 110, 50], text: ' Tin  học A ', prob: 0.5 }])).toEqual([
      { text: 'Tin', confidence: 50, left: 10, top: 20, width: 40, height: 30 },
      { text: 'học', confidence: 50, left: 50, top: 20, width: 40, height: 30 },
      { text: 'A', confidence: 50, left: 90, top: 20, width: 20, height: 30 },
    ]);
  });

  it('ô không có chữ: bỏ', () => {
    expect(wordsInCells([{ row: 0, box: [0, 0, 10, 10], text: ' ', prob: 0 }])).toEqual([]);
  });
});
