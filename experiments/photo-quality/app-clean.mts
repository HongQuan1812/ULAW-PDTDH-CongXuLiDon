/* Code làm sạch ảnh thật của app có ra y hệt bản 12 của thực nghiệm không: so từng điểm ảnh với CLEAN (table-grid/out/clean-v12). Chạy bằng app-check.sh. */
import { readFileSync, readdirSync } from 'node:fs';
import sharp from 'sharp';
import { normalizeImage, prepareImage } from './ocr/clean/clean-page';
sharp.concurrency(1);
const [part, parts] = [Number(process.env.PART), Number(process.env.JOBS)];
const pixelsOf = (image: Buffer) => sharp(image).toColourspace('b-w').raw().toBuffer();
let [same, count] = [0, 0];
for (const name of readdirSync('/images').filter((file) => /\.(jpe?g|png)$/i.test(file)).filter((_, index) => index % parts === part)) {
  const made = await prepareImage(await normalizeImage(readFileSync(`/images/${name}`)));
  const differs = [];
  for (const kind of ['clean', 'grid'] as const) if (!(await pixelsOf(made[kind])).equals(await pixelsOf(readFileSync(`/clean/${name}.${kind}.png`)))) differs.push(kind);
  count++;
  if (differs.length) console.log('KHÁC', name, differs.join(' ')); else same++;
}
console.log('GIỐNG', same, '/', count);
