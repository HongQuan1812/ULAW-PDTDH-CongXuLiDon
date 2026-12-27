import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { boxToPixels, cropRegion, normalizeImage, padRegion, prepareImage } from './prepare-image';

describe('prepareImage', () => {
  it('nền nửa sáng nửa tối thành sáng đều, giữ cỡ ảnh', async () => {
    // Trái 240, phải 60: như tờ giấy bị bóng đổ một nửa
    const [width, height] = [800, 200];
    const pixels = Buffer.from(Array.from({ length: width * height }, (_, index) => (index % width < width / 2 ? 240 : 60)));
    const image = await sharp(pixels, { raw: { width, height, channels: 1 } }).png().toBuffer();

    const { data, info } = await sharp((await prepareImage(image)).clean).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([width, height]);
    const at = (x: number) => data[(100 * width + x) * info.channels]!;
    expect(Math.abs(at(50) - at(750))).toBeLessThan(5);
    expect(at(750)).toBeGreaterThan(220);
  });

  it('ảnh hỏng: ném lỗi', async () => {
    await expect(prepareImage(Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]))).rejects.toThrow();
  });
});

describe('normalizeImage', () => {
  /** Ảnh nền trắng có một dòng chữ đen cỡ fontSize px. */
  const textImage = (width: number, height: number, fontSize: number) =>
    sharp(
      Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#fff"/>` +
          `<text x="20" y="${fontSize + 20}" font-family="DejaVu Sans" font-size="${fontSize}" fill="#000">NGUYEN VAN AN 0792</text></svg>`,
      ),
    )
      .png()
      .toBuffer();

  it('chữ to: thu nhỏ ảnh', async () => {
    const { width } = await sharp(await normalizeImage(await textImage(1600, 300, 120))).metadata();
    expect(width).toBeLessThan(800);
  });

  it('chữ nhỏ: phóng to ảnh', async () => {
    const { width } = await sharp(await normalizeImage(await textImage(400, 60, 14))).metadata();
    expect(width).toBeGreaterThan(700);
  });

  it('ảnh trắng: giữ cỡ, xoay theo hướng chụp', async () => {
    // Hướng 6: máy ảnh lưu nằm ngang, phải xoay 90 độ khi xem
    const blank = await sharp({ create: { width: 800, height: 500, channels: 3, background: '#fff' } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const { width, height } = await sharp(await normalizeImage(blank)).metadata();
    expect([width, height]).toEqual([500, 800]);
  });

  it('phóng to không quá 4000 px', async () => {
    const { width } = await sharp(await normalizeImage(await textImage(3000, 60, 10))).metadata();
    expect(width).toBeLessThanOrEqual(4000);
  });
});

describe('boxToPixels', () => {
  it('đổi % thành px, nới cho trọn điểm ảnh, không ra ngoài ảnh, ít nhất 1 px', () => {
    expect(boxToPixels([10, 20, 30, 40], 1000, 500)).toEqual({ left: 100, top: 100, width: 300, height: 200 });
    expect(boxToPixels([10.05, 0, 0.01, 100.001], 1000, 500)).toEqual({ left: 100, top: 0, width: 1, height: 500 });
    expect(boxToPixels([100, 100, 0.001, 0.001], 10, 10)).toEqual({ left: 9, top: 9, width: 1, height: 1 });
  });
});

describe('cropRegion', () => {
  it('cắt đúng vùng, xoay theo góc người nộp đã xoay', async () => {
    const image = await sharp({ create: { width: 1000, height: 500, channels: 3, background: '#888' } }).jpeg().toBuffer();
    const upright = await sharp(await cropRegion(image, [10, 20, 30, 40], 0)).metadata();
    const turned = await sharp(await cropRegion(image, [10, 20, 30, 40], 90)).metadata();
    expect([upright.width, upright.height]).toEqual([300, 200]);
    expect([turned.width, turned.height]).toEqual([200, 300]);
  });
});

describe('padRegion', () => {
  it('thêm viền trắng 20 px mỗi bên', async () => {
    const image = await sharp({ create: { width: 300, height: 200, channels: 3, background: '#888' } }).png().toBuffer();
    const { width, height } = await sharp(await padRegion(image)).metadata();
    expect([width, height]).toEqual([340, 240]);
  });
});
