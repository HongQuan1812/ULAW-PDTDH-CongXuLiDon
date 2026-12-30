/* Ba số đo tính lại từ chữ đã đọc. READ: <ảnh>.json (cells, hoặc new của thực nghiệm vietocr) · CLEAN: ảnh sạch → /out/measures.json. */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { measurePage } from './ocr/quality/page-quality';
const files = readdirSync('/read').filter((file) => file.endsWith('.json'));
const measures: Record<string, object> = {};
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let file = files.shift(); file; file = files.shift()) {
    const name = file.slice(0, -5);
    const run = JSON.parse(readFileSync(`/read/${file}`, 'utf8'));
    const cells = run.new ?? run.cells;
    measures[name] = { ...(await measurePage({ turned: run.turned, cells } as never, readFileSync(`/clean/${name}.clean.png`))), cells: cells.length };
  }
}));
writeFileSync('/out/measures.json', JSON.stringify(measures));
console.log(Object.keys(measures).length, 'ảnh');
