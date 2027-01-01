import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import type { PdfWord } from './pdf-words';
import { readTextPage } from './read-text-page';

const [WIDTH, HEIGHT] = [600, 300];
/** Hình vẽ 72 dpi thì một điểm là một px. */
const DPI = 72;
/** Mép các cột, các hàng của bảng. */
const [COLUMNS, ROWS] = [[40, 120, 400, 560], [80, 120, 160, 200]];
const TEXTS = [['STT', 'Tên môn', 'Điểm'], ['1', 'Triết học', '8.4'], ['2', 'Tin học', '7.0']];

/** Các từ của một chữ viết từ (left, top), cao 20, mỗi kí tự rộng 10, cách nhau 5. */
function wordsAt(text: string, left: number, top: number): PdfWord[] {
  let x = left;
  return text.split(' ').map((word) => {
    const box: PdfWord['box'] = [x, top, x + word.length * 10, top + 20];
    x = box[2] + 5;
    return { text: word, box };
  });
}

/**
 * Trang có dòng 'Họ tên: Nguyễn Văn An' và một bảng ba cột.
 * @param filledHeader  header tô nền, không có vạch ngăn cột
 */
async function samplePage(filledHeader: boolean) {
  const lines = [
    ...ROWS.slice(filledHeader ? 1 : 0).map((y) => `<path d="M40 ${y}H560"/>`),
    ...COLUMNS.map((x) => `<path d="M${x} ${filledHeader ? 120 : 80}V200"/>`),
  ];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}"><rect width="100%" height="100%" fill="#fff"/>${filledHeader ? '<rect x="40" y="80" width="520" height="40" fill="#1f4e79"/>' : ''}<g stroke="#000" stroke-width="1">${lines.join('')}</g></svg>`;
  const words = [...wordsAt('Họ tên: Nguyễn Văn An', 40, 30), ...TEXTS.flatMap((row, rowIndex) => row.flatMap((text, column) => wordsAt(text, COLUMNS[column]! + 10, ROWS[rowIndex]! + 10)))];
  return { image: await sharp(Buffer.from(svg)).png().toBuffer(), words };
}

/** Phần cần so của các ô: chữ, giá trị, nhãn, loại. */
const summary = ({ cells }: Awaited<ReturnType<typeof readTextPage>>) => cells.map(({ value, labels, kind }) => [value, labels.join(' '), kind]);

const EXPECTED = [
  ['Nguyễn Văn An', 'Họ tên', 'value'],
  ...TEXTS[0]!.map((text) => [text, expect.any(String), 'header']),
  ...TEXTS.slice(1).flatMap((row) => row.map((text, column) => [text, TEXTS[0]![column], 'value'])),
];

describe('readTextPage', () => {
  it('ghép từ thành ô, gắn tên cột, nhãn trước dấu hai chấm', async () => {
    const { image, words } = await samplePage(false);
    const pageRead = await readTextPage(image, DPI, words);
    expect(pageRead).toMatchObject({ turned: false, upsideDown: false, size: [WIDTH, HEIGHT], letterSize: 10 });
    expect(summary(pageRead)).toEqual(EXPECTED);
  });

  it('header tô nền, không có vạch ngăn cột: kéo vạch của hàng dưới lên', async () => {
    const { image, words } = await samplePage(true);
    expect(summary(await readTextPage(image, DPI, words))).toEqual(EXPECTED);
  });

  it('trang nằm ngang, ngược đầu: tự xoay, kết quả như trang xuôi', async () => {
    const { image, words } = await samplePage(false);
    const turns = [
      { angle: 90, flags: { turned: true, upsideDown: false }, move: ([x0, y0, x1, y1]: PdfWord['box']) => [HEIGHT - y1, x0, HEIGHT - y0, x1] },
      { angle: 180, flags: { turned: false, upsideDown: true }, move: ([x0, y0, x1, y1]: PdfWord['box']) => [WIDTH - x1, HEIGHT - y1, WIDTH - x0, HEIGHT - y0] },
      { angle: 270, flags: { turned: true, upsideDown: true }, move: ([x0, y0, x1, y1]: PdfWord['box']) => [y0, WIDTH - x1, y1, WIDTH - x0] },
    ];
    for (const { angle, flags, move } of turns) {
      const pageRead = await readTextPage(await sharp(image).rotate(angle).png().toBuffer(), DPI, words.map(({ text, box }) => ({ text, box: move(box) as PdfWord['box'] })));
      expect(pageRead).toMatchObject({ ...flags, size: [WIDTH, HEIGHT] });
      expect(summary(pageRead)).toEqual(EXPECTED);
    }
  });
});
