import { describe, expect, it } from 'vitest';
import type { CellBox } from './cells-in-frame';
import { isUpsideDown, probeBoxes, turnedOver } from './upside-down';

describe('probeBoxes', () => {
  const long = Array.from({ length: 20 }, (_, index): CellBox => [0, index * 40, 100, index * 40 + 20]);
  const short: CellBox = [0, 0, 20, 20];

  it('chỉ lấy ô dài, tối đa 8 ô, rải đều cả trang', () => {
    const picked = probeBoxes([short, ...long, short]);
    expect([picked.length, new Set(picked).size, picked.includes(short)]).toEqual([8, 8, false]);
    expect([picked[0]![1] < 100, picked.at(-1)![1] > 700]).toEqual([true, true]);
  });

  it('không có ô dài thì lấy ô ngắn; trang không có ô nào: []', () => {
    expect([probeBoxes([short]), probeBoxes([])]).toEqual([[short], []]);
  });
});

describe('turnedOver', () => {
  it('ô ở góc trên trái sang góc dưới phải, giữ cỡ', () => {
    expect(turnedOver([[10, 20, 110, 50]], [400, 200])).toEqual([[290, 150, 390, 180]]);
  });
});

describe('isUpsideDown', () => {
  const read = (...probs: number[]) => probs.map((prob) => ({ text: '', prob }));

  it('chiều ngược phải tự tin hơn hẳn', () => {
    expect([isUpsideDown(read(0.4, 0.5), read(0.9, 0.9)), isUpsideDown(read(0.8, 0.8), read(0.85, 0.85)), isUpsideDown(read(0.9), read(0.3)), isUpsideDown([], [])]).toEqual([true, false, false, false]);
  });
});
