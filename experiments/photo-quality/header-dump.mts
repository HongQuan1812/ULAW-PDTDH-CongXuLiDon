/* Các bảng tìm được (findTables của app) + box đáp án theo hướng đọc → /out/dump/<ảnh>.json, để thử cách tìm header mà không phải nạp lại ảnh. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { readJson, truthFiles, type PageRun, type TruthPage } from './boxes.mts';
import { findTables } from './ocr/labels/find-tables';
mkdirSync('/out/dump', { recursive: true });
const names = truthFiles().map((file) => file.slice(0, -5));
await Promise.all([1, 2, 3, 4].map(async () => {
  for (let name = names.shift(); name; name = names.shift()) {
    const truth = readJson<TruthPage>(`/labels/${name}.json`);
    const run = readJson<PageRun & { letter: number }>(`/read/${name}.json`);
    const { data, info } = await sharp(readFileSync(`/clean/${name}.grid.png`)).rotate(run.turned ? 270 : 0).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
    const { tables } = findTables({ pixels: data, width: info.width, height: info.height } as never, run.letter);
    const [width, height] = run.clean;
    const [sx, sy] = [width / truth.size[0], height / truth.size[1]];
    const boxes = truth.o.map(({ id, box: [x0, y0, x1, y1], gia_tri, nhan }) => {
      const [a, b, c, d] = [x0 * sx, y0 * sy, x1 * sx, y1 * sy];
      return { id, box: run.turned ? [b, width - c, d, width - a] : [a, b, c, d], text: gia_tri, nhan };
    });
    writeFileSync(`/out/dump/${name}.json`, JSON.stringify({ loai: truth.loai, turned: run.turned, letter: run.letter, clean: run.clean, tables, boxes, cells: run.cells.map(({ box, text }) => ({ box, text })) }));
  }
}));
process.exit(0);
