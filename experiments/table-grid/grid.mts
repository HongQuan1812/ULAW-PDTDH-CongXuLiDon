/* Tạo mask hai cách trên cùng ảnh: app (app) và bản nháp (draft), chạy với DRAFT=1. Ghi out/<ảnh>.app.mask.png, .draft.mask.png, .draft.gray.png, .draft.json (mọi thanh, lí do bị loại, khúc đã xóa). WAYS: chỉ chạy cách nào, bỏ trống là cả hai. */
import { writeFileSync } from 'node:fs';
import { eraseRulesWithMasks } from './ocr/clean/erase-table-lines/erase-table-lines';
import { myPhotos, openPage, savePlane } from './page.mts';
const G = globalThis as any;
for (const name of myPhotos()) for (const way of (process.env.WAYS ?? 'app,draft').split(',')) try {
  G.NEW_LETTER = G.LONG_ONLY = G.CHECK_FIRST = G.USE_LETTERS = G.REFINE = G.SMOOTH_DOTS = way === 'draft'; G.MAX_GAP = 1.5;
  const page = await openPage(name);
  const n = '/out/' + name + '.' + way;
  if (way === 'draft') await savePlane(page, 1, n + '.gray.png');
  const r = eraseRulesWithMasks(page);
  await savePlane(r.grid, 255, n + '.mask.png');
  const sum = r.grid.pixels.reduce((s, p) => s + p, 0);
  if (way === 'app') { console.log(name, 'app', sum); continue; }
  // Tim của thanh chỉ ghi mỗi 8 điểm cho nhẹ
  const pack = (list: any[]) => list.map((b) => ({ from: b.from, to: b.to, long: b.long, why: b.why ?? '', over: b.over ?? [], real: b.real ?? [], spans: b.spans, c: Array.from(b.center as Float64Array).filter((_, i) => i % 8 === 0).map((y) => Math.round(y * 10) / 10) }));
  const { horizontal, vertical } = G.BARS;
  writeFileSync(n + '.json', JSON.stringify({ h: pack(horizontal), v: pack(vertical) }));
  const count = (list: any[]) => ['', 'ngan', 'chu', 'ngoai', 'gachchan', 'lacloai'].map((w) => (w || 'giu') + ' ' + list.filter((b) => (b.why ?? '') === w).length).join(' ');
  console.log(name, 'draft', JSON.stringify(G.BLANK), sum, 'ngang:', count(horizontal), 'doc:', count(vertical));
} catch (error) { console.log(name, way, 'LOI', String((error as Error).stack).slice(0, 300)); }
