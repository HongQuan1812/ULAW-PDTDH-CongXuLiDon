/* Làm sạch ảnh bằng bản nháp (bản 12), chạy với DRAFT=1: ghi /out/<ảnh>.clean.png, .grid.png cho photo-quality/read-clean.mts đọc OCR. Mọi ảnh trong IMAGES, có rồi thì bỏ qua. */
import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { normalizeImage, prepareImage } from './ocr/clean/clean-page';
import { blankBorder, myPhotos } from './page.mts';
const G = globalThis as any;
G.NEW_LETTER = G.LONG_ONLY = G.CHECK_FIRST = G.USE_LETTERS = G.REFINE = G.SMOOTH_DOTS = true; G.MAX_GAP = 1.5; G.BLANK_OF = blankBorder;
for (const name of myPhotos(readdirSync('/images').filter((file) => /\.(jpe?g|png)$/i.test(file)))) try {
  if (existsSync(`/out/${name}.grid.png`)) continue;
  const { clean, grid } = await prepareImage(await normalizeImage(readFileSync(`/images/${name}`)));
  writeFileSync(`/out/${name}.clean.png`, clean);
  // Ghi tạm rồi đổi tên: bị ngắt giữa chừng thì không để lại tệp dở
  writeFileSync(`/out/${name}.tmp`, grid);
  renameSync(`/out/${name}.tmp`, `/out/${name}.grid.png`);
} catch (error) { console.log(name, 'LOI', String((error as Error).stack).slice(0, 300)); }
