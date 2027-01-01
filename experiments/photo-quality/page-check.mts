/* Trang hỏng thì xem app có từ chối hay cảnh báo không, trước khi nghĩ tới sửa thuật toán: đúng số đo và ngưỡng của app (page-verdict.ts).
   READ (pages/app đã đọc) + ảnh gốc → /out/verdict-<phần>.json. SHARD=0/3: chỉ đo phần 0 trong 3 phần. */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { measurePhoto } from './ocr/photo/measure-photo';
import { photoIssues, photoWarnings, readingIssue } from './ocr/quality/page-verdict';
const [part, parts] = (process.env.SHARD || '0/1').split('/').map(Number);
const names = readdirSync('/read').filter((file) => file.endsWith('.json')).map((file) => file.slice(0, -5)).filter((_, index) => index % parts! === part);
const verdicts: Record<string, object> = {};
await Promise.all([1, 2].map(async () => {
  for (let name = names.shift(); name; name = names.shift()) {
    const { turned, clean: [width, height], cells, measure } = JSON.parse(readFileSync(`/read/${name}.json`, 'utf8'));
    // Ô theo hướng đọc: trang dọc thì cỡ trang cũng đổi chiều
    const photo = await measurePhoto(readFileSync(`/images/${name}`), { turned, size: turned ? [height, width] : [width, height], cells }, null as never);
    const reading = readingIssue(measure);
    verdicts[name] = {
      issues: [...photoIssues(photo), ...(reading ? [reading] : [])], warnings: photoWarnings(photo, cells),
      tilt: photo.tilt, letterHeight: photo.letterHeight, paperLight: photo.paperLight, ...measure,
    };
  }
}));
writeFileSync(`/out/verdict-${part}.json`, JSON.stringify(verdicts));
process.exit(0);
