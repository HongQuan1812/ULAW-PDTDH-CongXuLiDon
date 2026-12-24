import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { enlargeSmallImage, prepareImage } from './prepare-image';

describe('prepareImage', () => {
  it('nền nửa sáng nửa tối thành sáng đều, giữ cỡ ảnh', async () => {
    // Trái 240, phải 60: như tờ giấy bị bóng đổ một nửa
    const [width, height] = [800, 200];
    const pixels = Buffer.from(Array.from({ length: width * height }, (_, index) => (index % width < width / 2 ? 240 : 60)));
    const image = await sharp(pixels, { raw: { width, height, channels: 1 } }).png().toBuffer();

    const { data, info } = await sharp(await prepareImage(image)).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([width, height]);
    const at = (x: number) => data[(100 * width + x) * info.channels]!;
    expect(Math.abs(at(50) - at(750))).toBeLessThan(5);
    expect(at(750)).toBeGreaterThan(220);
  });

  it('ảnh hỏng: ném lỗi', async () => {
    await expect(prepareImage(Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]))).rejects.toThrow();
  });
});

describe('enlargeSmallImage', () => {
  const blank = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: '#fff' } }).jpeg();

  it('ảnh nhỏ: phóng to, xoay theo hướng chụp', async () => {
    // Hướng 6: máy ảnh lưu nằm ngang, phải xoay 90 độ khi xem
    const enlarged = await enlargeSmallImage(await blank(800, 500).withMetadata({ orientation: 6 }).toBuffer(), 2);
    const { width, height } = await sharp(enlarged!).metadata();
    expect([width, height]).toEqual([1000, 1600]);
  });

  it('phóng to xong quá lớn: không phóng to', async () => {
    expect(await enlargeSmallImage(await blank(2001, 500).toBuffer(), 2)).toBeNull();
  });
});
