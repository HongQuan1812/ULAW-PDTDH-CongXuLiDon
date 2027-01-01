/* Đọc các PDF chữ bằng ba cách rồi chấm với đáp án (chạy bằng run.sh): MODE=
   ocr   như trang scan: tách ô, VietOCR đọc · cut   tách ô từ ảnh, nhặt chữ có sẵn vào ô · words   ghép ô từ vị trí chữ, ảnh chỉ để tìm đường kẻ · edges   như words, tìm đường kẻ bằng edges.ts.
   Sau khi có ô và chữ thì cả ba dùng chung code app: bảng, header, nhãn, nối trang. */
import 'reflect-metadata';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { normalizeImage, prepareImage } from './ocr/clean/clean-page';
import { AiVietocrClientService } from './ocr/frame/ai-vietocr-client.service';
import { hasUnnamedTable, withJoinedLabels } from './ocr/labels/join-tables';
import { labelCells } from './ocr/labels/label-cells';
import { splitPageInWorker } from './ocr/split/split-page-in-worker';
import { rulesByEdges, splitHeaderRow } from './edges';
import { letterSizeOf, ownCells, pdfWords, textAngle, turnWords, wordsToCells, type Box } from './words';
sharp.concurrency(1);
const mode = process.env.MODE!;
const [part, parts] = [Number(process.env.PART), Number(process.env.JOBS)];
const ocr = new AiVietocrClientService({ vietocrUrl: process.env.VIETOCR_URL } as any);
const same = (text: string) => text.normalize('NFC').toLowerCase().replace(/[\s:]+/g, '');
mkdirSync(`/out/${mode}`, { recursive: true });

const names = readdirSync('/out/truth').map((file) => file.slice(0, -5)).filter((name) => JSON.parse(readFileSync(`/out/truth/${name}.json`, 'utf8')).kind === 'text');
const only = process.env.ONLY;
for (const name of names.filter((name) => !only || name.includes(only)).filter((_, index) => index % parts === part)) {
  const pdf = `/out/pdf/${name}.pdf`;
  const pages: any[] = [];
  const ms = { render: 0, prepare: 0, cells: 0 };
  let lost = 0;
  for (const [index, source] of pdfWords(pdf).entries()) {
    let at = performance.now();
    const lap = (key: keyof typeof ms) => { ms[key] += performance.now() - at; at = performance.now(); };
    const angle = textAngle(source.words);
    const image = execFileSync('pdftoppm', ['-q', '-f', `${index + 1}`, '-l', `${index + 1}`, '-r', '300', '-png', '-singlefile', pdf], { maxBuffer: 1e9 });
    const upright = angle ? await sharp(image).rotate(angle).png({ compressionLevel: 1 }).toBuffer() : image;
    lap('render');
    const prepared = mode === 'edges' ? null : await prepareImage(await normalizeImage(upright));
    const { data, info } = await sharp(prepared?.grid ?? upright).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
    const words = turnWords(source, angle, info.width, info.height);
    const drawn = { pixels: new Uint8Array(data), width: info.width, height: info.height };
    const mask = prepared ? drawn : rulesByEdges(drawn, letterSizeOf(words));
    if (!prepared) splitHeaderRow(mask, words.map(({ box }) => box), letterSizeOf(words));
    lap('prepare');
    let cells: { row: number; box: Box; text: string; prob: number }[];
    let letterSize: number;
    if (mode === 'words' || mode === 'edges') ({ cells, letterSize } = ownCells(words, mask));
    else {
      const { page } = await splitPageInWorker(prepared!);
      if (page.turned) console.log(name, 'bị coi là trang dọc');
      letterSize = page.letterSize;
      if (mode === 'ocr') {
        // Nối mới mỗi trang: các bước trên chạy đồng bộ nên không kịp biết kết nối cũ đã đóng
        const read = () => ocr.read(prepared!.clean, page.cells.map((cell) => cell.box));
        const texts = await new Promise((resolve) => setTimeout(resolve, 50)).then(read);
        cells = page.cells.map((cell, at) => ({ ...cell, ...texts[at]! }));
      } else {
        const filled = wordsToCells(words, page.cells, letterSize);
        cells = filled.cells;
        lost += filled.lost;
      }
    }
    lap('cells');
    const labels = labelCells(cells, mask, letterSize);
    pages.push(JSON.parse(JSON.stringify({ size: [info.width, info.height], letterSize, tables: labels.tables, cells: cells.map((cell, at) => ({ ...cell, ...labels.cells[at]! })) })));
    writeFileSync(`/out/${mode}/${name}-${index + 1}.json`, JSON.stringify(pages.at(-1)));
  }

  // Chấm: mỗi giá trị trong đáp án tìm một ô máy chưa dùng, trước hết ô đúng cả tên cột; chữ xuống dòng thì ghép các ô cùng cột
  const cells = pages.flatMap((page, number) => (hasUnnamedTable(page) ? withJoinedLabels(page, pages.filter((other) => other !== page)) : page.cells).map((cell: any) => ({ ...cell, page: number, used: false })));
  const truth: { value: string; labels: string[] }[] = JSON.parse(readFileSync(`/out/truth/${name}.json`, 'utf8')).cells;
  const labelOf = (labels: string[]) => same(labels.join(''));
  const find = (value: string, label?: string): any[] | null => {
    const free = cells.filter((cell) => !cell.used && (label === undefined || (cell.kind === 'value' && (cell.inTable ? labelOf(cell.labels) === label : cell.labels.some((one: string) => same(one) === label)))));
    const one = free.find((cell) => same(cell.value) === value);
    if (one) return [one];
    for (const first of free) {
      if (!first.inTable || !same(first.value) || !value.startsWith(same(first.value))) continue;
      const below = free.filter((cell) => cell.page === first.page && cell.table === first.table && cell.box[1] > first.box[1] && Math.min(cell.box[2], first.box[2]) > Math.max(cell.box[0], first.box[0])).sort((a, b) => a.box[1] - b.box[1]);
      const taken = [first];
      for (const next of below) {
        taken.push(next);
        const joined = same(taken.map((cell) => cell.value).join(''));
        if (joined === value) return taken;
        if (!value.startsWith(joined)) break;
      }
    }
    return null;
  };
  const take = (found: any[] | null) => { found?.forEach((cell) => { cell.used = true; }); return Boolean(found); };
  const left = truth.filter((cell) => !take(find(same(cell.value), labelOf(cell.labels))));
  const missing = left.filter((cell) => !take(find(same(cell.value))));
  const wrongLabel = left.filter((cell) => !missing.includes(cell));
  const count = pages.length;
  // Không có nhãn thì người duyệt phải xem lại; nhãn của cột khác mới làm máy so nhầm
  const allLabels = new Set(truth.map((cell) => labelOf(cell.labels)));
  const wrongColumn = wrongLabel.filter((cell) => cells.some((other) => other.used && same(other.value) === same(cell.value) && other.kind === 'value' && allLabels.has(labelOf(other.labels)) && labelOf(other.labels) !== labelOf(cell.labels) && !truth.some((right) => same(right.value) === same(cell.value) && labelOf(right.labels) === labelOf(other.labels)))).length;
  const result = { name, pages: count, truth: truth.length, text: truth.length - missing.length, label: truth.length - left.length, wrongColumn, ruled: pages.every((page) => page.tables.every((table: any) => table.isRuled)), lost, render: Math.round(ms.render / count), prepare: Math.round(ms.prepare / count), cells: Math.round(ms.cells / count), missing: missing.slice(0, 5).map((cell) => cell.value), wrongLabel: wrongLabel.slice(0, 5).map((cell) => `${cell.value} [${cell.labels}]`) };
  console.log(JSON.stringify(result));
}
