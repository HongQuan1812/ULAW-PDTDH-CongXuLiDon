/* Phân loại từng trang PDF: ảnh phủ gần kín → scan · dưới 10 chữ, số → scan · lớp chữ lỗi → scan · còn lại là trang chữ. In các số đo để chọn ngưỡng. */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { isRealWord } from './ocr/quality/vietnamese-syllable';
import { pdfWords } from './words';
const started = performance.now(); let pages = 0;
for (const folder of ['/out/pdf', '/out/random/pdf', '/real']) {
  if (!existsSync(folder)) continue;
  for (const file of readdirSync(folder).filter((name) => name.endsWith('.pdf')).sort()) {
    const truthFile = `${folder.replace('/pdf', '/truth')}/${file.slice(0, -4)}.json`;
    const kind = existsSync(truthFile) ? JSON.parse(readFileSync(truthFile, 'utf8')).kind : '?';
    const images = execFileSync('pdfimages', ['-list', `${folder}/${file}`]).toString().split('\n').slice(2).map((line) => line.trim().split(/\s+/)).filter((parts) => parts.length > 12);
    for (const [index, { size: [width, height], words }] of pdfWords(`${folder}/${file}`).entries()) {
      pages++;
      // Cột: page num type width height color comp bpc enc interp object ID x-ppi y-ppi
      const covered = images.filter((parts) => Number(parts[0]) === index + 1 && (parts[2] === 'image' || parts[2] === 'stencil')).reduce((sum, parts) => sum + (((Number(parts[3]) / Number(parts[12])) * 72) * ((Number(parts[4]) / Number(parts[13])) * 72)) / (width * height), 0);
      const verdicts = words.map(({ text }) => isRealWord(text, 100)).filter((verdict) => verdict !== null);
      const real = verdicts.length ? verdicts.filter(Boolean).length / verdicts.length : 1;
      const letters = words.join ? words.map(({ text }) => text).join('').match(/[\p{L}\p{N}]/gu)?.length ?? 0 : 0;
      console.log([kind, `${file} ${index + 1}`.padEnd(44), 'ảnh phủ', covered.toFixed(2), 'chữ', letters, 'từ đúng', real.toFixed(2), verdicts.length].join(' '));
    }
  }
}
console.log(pages, 'trang,', Math.round((performance.now() - started) / pages), 'ms một trang');
