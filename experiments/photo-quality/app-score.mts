/* Từ kết quả đọc của app-read.mts (/out/read): nối bảng với các ảnh cùng hồ sơ, đo chữ đọc được theo ngưỡng của app → /out/pages/app/<ảnh>.json để score.mts chấm. Không OCR. Chạy bằng app-check.sh. */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { withJoinedLabels } from './ocr/labels/join-tables';
import { measurePage } from './ocr/quality/page-quality';
import { readingIssue } from './ocr/quality/page-verdict';
sharp.concurrency(1);
const [part, parts] = [Number(process.env.PART), Number(process.env.JOBS)];
mkdirSync('/out/pages/app', { recursive: true });
const names = readdirSync('/out/read').map((file) => file.slice(0, -5));
const folderOf = (name: string) => /^BDIEM_[A-Z0-9]+?2(LU|NA)\d{6}/.exec(name)?.[0] ?? name;
const readOf = (name: string) => JSON.parse(readFileSync(`/out/read/${name}.json`, 'utf8'));
for (const name of names.filter((_, index) => index % parts === part)) {
  const read = readOf(name);
  const clean = readFileSync(`/clean/${name}.clean.png`);
  const measure = await measurePage(read, read.upsideDown ? await sharp(clean).rotate(180).png({ compressionLevel: 1 }).toBuffer() : clean);
  console.log(readingIssue(measure) ?? 'NHẬN', existsSync(`/labels/${name}.json`) ? 'có-đáp-án' : 'chưa-đáp-án');
  const joined = withJoinedLabels(read, names.filter((other) => other !== name && folderOf(other) === folderOf(name)).map(readOf));
  const [width, height] = read.size;
  // Đáp án đánh khung theo chiều chưa xoay 180°
  const boxOf = ([left, top, right, bottom]: number[]) => (read.upsideDown ? [width - right!, height - bottom!, width - left!, height - top!] : [left, top, right, bottom]);
  writeFileSync(`/out/pages/app/${name}.json`, JSON.stringify({ turned: read.turned, letter: read.letterSize, clean: read.turned ? [height, width] : [width, height], measure, cells: joined.map((cell: any, index: number) => ({ ...read.cells[index], ...cell, box: boxOf(read.cells[index].box) })) }));
}
