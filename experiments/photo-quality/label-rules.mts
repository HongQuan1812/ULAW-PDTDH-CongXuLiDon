/* So hai bản code gắn nhãn trên cùng một lần đọc. Chạy bằng label-rules.sh.
   MODE=read: ảnh gốc → đọc bằng OcrService của app (ai-vietocr thật) → /out/read/<ảnh>.json + .grid.png; ảnh có rồi thì bỏ qua.
   MODE=label: gắn nhãn lại từ chữ đã đọc, nối bảng với ảnh cùng hồ sơ → /out/<VERSION>/pages/app, rồi chấm bằng score.mts. Không OCR. */
import 'reflect-metadata';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { toPlane } from './ocr/clean/to-plane';
import { withJoinedLabels } from './ocr/labels/join-tables';
import { labelCells } from './ocr/labels/label-cells';
sharp.concurrency(1);
const [part, parts, limit] = [Number(process.env.PART), Number(process.env.JOBS), Number(process.env.ONLY || Infinity)];
const names = readdirSync('/labels').filter((file) => file.endsWith('.json')).map((file) => file.slice(0, -5)).sort();
const folderOf = (name: string) => /^BDIEM_[A-Z0-9]+?2(LU|NA)\d{6}/.exec(name)?.[0] ?? name;

if (process.env.MODE === 'read') {
  const { AiVietocrClientService } = await import('./ocr/frame/ai-vietocr-client.service');
  const { OcrService } = await import('./ocr/ocr.service');
  const { prepareImage } = await import('./ocr/clean/clean-page');
  const ocr: any = new OcrService({} as any, {} as any, new AiVietocrClientService({ vietocrUrl: process.env.VIETOCR_URL } as any));
  mkdirSync('/out/read', { recursive: true });
  // Đọc nhiều ảnh thì tiến trình phình tới vài GB: đọc BATCH ảnh rồi thoát với mã 9, label-rules.sh chạy lại tiếp
  const BATCH = 6;
  const left = names.slice(0, limit).filter((name, index) => index % parts === part && !existsSync(`/out/read/${name}.json`));
  for (const name of left.slice(0, BATCH)) {
    const started = performance.now();
    try {
      const split = await ocr.turnUpright(await ocr.splitPage(await prepareImage(await ocr.normalizedPage(readFileSync(`/images/${name}`)))));
      const read = await ocr.readWholePage(split);
      writeFileSync(`/out/read/${name}.grid.png`, split.grid);
      // Ghi xong mới đổi tên: dừng giữa chừng không để lại tệp dở
      writeFileSync(`/out/read/${name}.part`, JSON.stringify(read));
      renameSync(`/out/read/${name}.part`, `/out/read/${name}.json`);
      console.log('XONG', name, ((performance.now() - started) / 1000).toFixed(1));
    } catch (error) { console.log('LỖI', name, String(error).slice(0, 200)); }
  }
  if (left.length > BATCH) process.exit(9);
} else {
  const out = `/out/${process.env.VERSION}/pages/app`;
  mkdirSync(out, { recursive: true });
  const folders = [...new Set(names.map(folderOf))].filter((_, index) => index % parts === part);
  for (const folder of folders) {
    const pages = await Promise.all(names.filter((name) => folderOf(name) === folder && existsSync(`/out/read/${name}.json`)).map(async (name) => {
      const read = JSON.parse(readFileSync(`/out/read/${name}.json`, 'utf8'));
      const { tables, cells } = labelCells(read.cells, await toPlane(readFileSync(`/out/read/${name}.grid.png`), read.turned ? 270 : 0), read.letterSize);
      // Như lúc lưu ra tệp rồi đọc lại
      return { name, read: JSON.parse(JSON.stringify({ ...read, tables, cells: read.cells.map((cell: object, index: number) => ({ ...cell, ...cells[index] })) })) };
    }));
    for (const { name, read } of pages) {
      const joined = withJoinedLabels(read, pages.filter((other) => other.name !== name).map((other) => other.read));
      const [width, height] = read.size;
      // Đáp án đánh khung theo chiều chưa xoay 180°
      const boxOf = ([left, top, right, bottom]: number[]) => (read.upsideDown ? [width - right!, height - bottom!, width - left!, height - top!] : [left, top, right, bottom]);
      writeFileSync(`${out}/${name}.json`, JSON.stringify({ turned: read.turned, letter: read.letterSize, clean: read.turned ? [height, width] : [width, height], measure: { hasText: true, confidence: 100, realWords: 100, coverage: 100 },
        cells: joined.map((cell: any, index: number) => ({ ...read.cells[index], ...cell, box: boxOf(read.cells[index].box) })) }));
    }
  }
}
process.exit(0);
