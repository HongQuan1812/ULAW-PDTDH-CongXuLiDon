/* Xem kẻ rớt ở bước nào: lưu vệt bước 2, thanh bước 4, đoạn giữ / bỏ bước 5. Nên đặt ONLY. Ghi /out/trace/<ảnh>.json và .png; vẽ bằng trace_view.py. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { findGridBars, traceDirection } from './ocr/clean/erase-table-lines/erase-table-lines';
import { findLetterZones, findPageInk } from './ocr/clean/erase-table-lines/letter-zones';
import { closeSquare, median5, subtractPaper, transpose, type Plane } from './ocr/clean/erase-table-lines/pixel-ops';
import { selectGrid, type GridBar } from './ocr/clean/erase-table-lines/rule-grid';
import { myPhotos, openPage, savePlane } from './page.mts';

mkdirSync('/out/trace', { recursive: true });
for (const name of myPhotos()) {
  // Làm y như eraseRulesWithMasks, chỉ lưu thêm kết quả giữa chừng
  const page = await openPage(name);
  const { width, height } = page;
  const pageInk = findPageInk(page);
  const { letterSize } = pageInk;
  const across = traceDirection(page, pageInk.darkness, letterSize);
  const down = traceDirection(transpose(page), transpose(pageInk.darkness), letterSize);
  const letters = findLetterZones(pageInk, across.ink, transpose(down.ink));
  const paper = median5(closeSquare(page, Math.trunc(letterSize * 3) | 1));
  const darkness: Plane = { width, height, pixels: subtractPaper(paper.pixels, page.pixels) };
  const horizontal = findGridBars(across, darkness, letters, letterSize);
  const vertical = findGridBars(down, transpose(darkness), transpose(letters), letterSize);
  const waves: { bar: GridBar; start: number; end: number; wave: number }[] = [];
  (globalThis as { WAVES?: typeof waves }).WAVES = waves;
  selectGrid(horizontal, vertical, width, height, letterSize);

  // Một ảnh chung: 0 nền, 1 có vệt ở bước 2
  const [downLong, downShort] = [transpose(down.long), transpose(down.short)];
  const traced = page.pixels.map((_, at) => across.long.pixels[at]! | across.short.pixels[at]! | downLong.pixels[at]! | downShort.pixels[at]!);
  await savePlane(page, 1, `/out/trace/${name}.gray.png`);
  await savePlane({ width, height, pixels: traced }, 255, `/out/trace/${name}.traces.png`);
  const toLines = (bars: GridBar[], isVertical: boolean) => bars.map((bar) => ({
    isVertical, from: bar.from, to: bar.to, start: bar.center[0], end: bar.center.at(-1), spans: bar.spans,
    rejected: waves.filter((tried) => tried.bar === bar && tried.wave > 0.9).map((tried) => [tried.start, tried.end, tried.wave]),
  }));
  writeFileSync(`/out/trace/${name}.json`, JSON.stringify({ letterSize, bars: [...toLines(horizontal, false), ...toLines(vertical, true)] }));
}
