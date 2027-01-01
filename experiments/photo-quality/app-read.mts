/* Đọc cả bộ ảnh bằng OcrService thật của app với ai-vietocr thật (VIETOCR_URL), chạy bằng app-check.sh, chạy tiếp được:
   MODE=clean: bắt đầu từ ảnh sạch có sẵn (app-clean.mts đã kiểm là y hệt app tự làm): tách ô, nhận trang ngược đầu, đọc, gắn nhãn → /out/read/<ảnh>.json như app lưu.
   MODE=photo: từ ảnh gốc như lúc người nộp tải lên, EVERY ảnh lấy một, so với kết quả của MODE=clean. */
import 'reflect-metadata';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { AiVietocrClientService } from './ocr/frame/ai-vietocr-client.service';
import { OcrService } from './ocr/ocr.service';
sharp.concurrency(1);
const [part, parts, every] = [Number(process.env.PART), Number(process.env.JOBS), Number(process.env.EVERY ?? 30)];
const photos = readdirSync('/images').filter((file) => /\.(jpe?g|png)$/i.test(file));
/** ONLY='ảnh 1|ảnh 2': chỉ chạy các ảnh này (MODE=photo) */
const only = process.env.ONLY?.split('|');
const saved = new Map<string, object>();
const storage = { read: async (name: string) => readFileSync(`/images/${name}`), exists: async () => true };
const pageReads = { read: async () => null, readAll: async () => [], remove: async () => {}, save: async (name: string, _page: number, pageRead: object) => void saved.set(name, pageRead) };
const ocr: any = new OcrService(storage as any, pageReads as any, new AiVietocrClientService({ vietocrUrl: process.env.VIETOCR_URL } as any));
mkdirSync('/out/read', { recursive: true });
const isMine = (_: string, index: number) => index % parts === part;
if (process.env.MODE === 'photo') {
  for (const name of photos.filter((name, index) => (only ? only.includes(name) : index % every === 0)).filter(isMine)) {
    const started = performance.now();
    const check = await ocr.check(name, async () => {});
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    if (!saved.has(name)) console.log(name, 'không nhận', check.pages[0].issues.join(), seconds, 'giây');
    else console.log(JSON.stringify(saved.get(name)) === readFileSync(`/out/read/${name}.json`, 'utf8') ? 'GIỐNG' : 'KHÁC', name, check.pages[0].warnings.join(), seconds, 'giây');
  }
} else {
  for (const name of photos.filter(isMine)) {
    if (existsSync(`/out/read/${name}.json`)) continue;
    const split = await ocr.splitPage({ clean: readFileSync(`/clean/${name}.clean.png`), grid: readFileSync(`/clean/${name}.grid.png`) });
    const page = await ocr.readWholePage(await ocr.turnUpright(split));
    writeFileSync(`/out/read/${name}.json`, JSON.stringify(page));
    if (page.upsideDown) console.log('NGƯỢC', name);
  }
  console.log('XONG');
}
