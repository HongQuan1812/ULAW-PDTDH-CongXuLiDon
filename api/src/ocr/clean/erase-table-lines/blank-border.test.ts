import { describe, expect, it } from 'vitest';
import { NO_BORDER, blankBorder } from './blank-border';
import { letterSizeByInk } from './letter-size';

/** Ảnh 200 × 100: viền màu 250 bề dày 12 bên trái, 7 ở trên; bên trong nhiều màu. */
function framedPage() {
  const [width, height] = [200, 100];
  const pixels = Uint8Array.from({ length: width * height }, (_, index) => (index % width < 12 || index < 7 * width ? 250 : (index * 37) % 200));
  return { pixels, width, height };
}

describe('blankBorder', () => {
  it('đo bề dày viền từng phía; ảnh trơn hoàn toàn thì không có viền', () => {
    expect(blankBorder(framedPage())).toEqual({ left: 12, right: 0, top: 7, bottom: 0 });
    expect(blankBorder({ pixels: new Uint8Array(5000).fill(235), width: 100, height: 50 })).toEqual(NO_BORDER);
  });
});

describe('letterSizeByInk', () => {
  it('vụn đông hơn chữ vẫn ra cỡ chữ; không có cụm nào: null', () => {
    const letters = Array.from({ length: 20 }, () => ({ width: 18, height: 28, area: 200 }));
    const specks = Array.from({ length: 60 }, () => ({ width: 9, height: 8, area: 30 }));
    const dashes = Array.from({ length: 200 }, () => ({ width: 12, height: 4, area: 46 }));
    expect([letterSizeByInk([...specks, ...dashes, ...letters]), letterSizeByInk([])]).toEqual([28, null]);
  });
});
