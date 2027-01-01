/* Đóng gói backend thành dist/main.mjs để chạy bằng Node, kèm lệnh dist/backups/backup-before-update.mjs (docker/deploy.sh gọi)
   và ba luồng tính ảnh (ocr/run-in-worker.ts mở): dist/ocr/clean/erase-table-lines/erase-table-lines.worker.mjs, dist/ocr/split/split-page.worker.mjs, dist/ocr/photo/measure-photo.worker.mjs.
   Gói luôn cả @ulaw/shared (mã nguồn TypeScript), các thư viện khác trong node_modules thì để nguyên. */
import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/main.ts', 'src/backups/backup-before-update.ts', 'src/ocr/clean/erase-table-lines/erase-table-lines.worker.ts', 'src/ocr/split/split-page.worker.ts', 'src/ocr/photo/measure-photo.worker.ts'],
  format: 'esm',
  platform: 'node',
  target: 'node24',
  outDir: 'dist',
  sourcemap: true,
  dts: false,
  // Dev trên Windows: container không được báo khi tệp đổi nên tự dò mỗi giây (docker/watch-mode.sh)
  ...(process.env['WATCH_POLLING'] === 'true' && { inputOptions: { watch: { watcher: { usePolling: true, pollInterval: 1000 } } } }),
  deps: { alwaysBundle: ['@ulaw/shared'] },
});
