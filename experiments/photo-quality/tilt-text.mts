/* Văn bản có đoạn dài bị nghiêng: app đọc được bao nhiêu, các số đo nói gì. Ảnh ở /out/img (tilt-text.sh làm), đọc bằng code của app → /out/read/<ảnh>.json {page, mergedLines, measure, photo}. */
import 'reflect-metadata';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { prepareImage } from './ocr/clean/clean-page';
import { AiVietocrClientService } from './ocr/frame/ai-vietocr-client.service';
import { OcrService } from './ocr/ocr.service';
import { measurePhoto } from './ocr/photo/measure-photo';
import { measurePage } from './ocr/quality/page-quality';
sharp.concurrency(1);
const [part, parts] = [Number(process.env.PART), Number(process.env.JOBS)];
mkdirSync('/out/read', { recursive: true });
const ocr: any = new OcrService({} as any, {} as any, new AiVietocrClientService({ vietocrUrl: process.env.VIETOCR_URL } as any));
for (const name of readdirSync('/out/img').filter((file) => file.endsWith('.jpg')).filter((_, index) => index % parts === part)) {
  if (existsSync(`/out/read/${name}.json`)) continue;
  const content = readFileSync(`/out/img/${name}`);
  const split = await ocr.splitPage(await prepareImage(await ocr.normalizedPage(content)));
  const photo = await measurePhoto(content, split.page);
  const page = await ocr.readWholePage(split);
  const { sharpness: _, ...rest } = photo;
  writeFileSync(`/out/read/${name}.json`, JSON.stringify({ page, mergedLines: split.mergedLines, measure: await measurePage(page, split.clean), photo: rest }));
  console.log(name, 'xong');
}
