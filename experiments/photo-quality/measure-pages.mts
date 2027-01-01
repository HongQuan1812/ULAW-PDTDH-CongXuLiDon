/* Ba số đo của app (độ tự tin, từ đúng cấu tạo, độ phủ chữ) cho các ảnh đã đọc: READ + CLEAN → /out/measure-<phần>.json, mỗi ảnh [ba số]. SHARD=0/3: chỉ đo phần 0 trong 3 phần. */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { measurePage } from './ocr/quality/page-quality';
const [part, parts] = (process.env.SHARD || '0/1').split('/').map(Number);
const names = readdirSync('/read').filter((file) => file.endsWith('.json')).map((file) => file.slice(0, -5)).filter((_, index) => index % parts! === part);
const measures: Record<string, number[]> = {};
await Promise.all([1, 2].map(async () => {
  for (let name = names.shift(); name; name = names.shift()) {
    const { turned, upside, clean: [cleanWidth, cleanHeight], cells } = JSON.parse(readFileSync(`/read/${name}.json`, 'utf8'));
    const clean = readFileSync(`/clean/${name}.clean.png`);
    const [width, height] = turned ? [cleanHeight, cleanWidth] : [cleanWidth, cleanHeight];
    // Bản 12 alpha: khung lưu theo chiều chưa xoay 180°, đo thì theo chiều đọc
    const upright = upside ? cells.map((cell: any) => ({ ...cell, box: [width - cell.box[2], height - cell.box[3], width - cell.box[0], height - cell.box[1]] })) : cells;
    const { confidence, realWords, coverage } = await measurePage({ turned, cells: upright } as never, upside ? await sharp(clean).rotate(180).png({ compressionLevel: 1 }).toBuffer() : clean);
    measures[name] = [confidence, realWords, coverage];
  }
}));
writeFileSync(`/out/measure-${part}.json`, JSON.stringify(measures));
process.exit(0);
