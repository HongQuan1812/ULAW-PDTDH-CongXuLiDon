/* Ghép các trang PDF đã đổi thành tấm lớn để xem một lượt: KIND=ngan | dai, 6 trang một tấm, ra /out/sheets. */
import { mkdirSync, readdirSync } from 'node:fs';
import sharp from '/app/api/node_modules/sharp/dist/index.cjs';
const kind = process.env.KIND ?? 'ngan', from = process.env.FROM ?? '/tmp/p', WIDTH = 620, HEIGHT = 877;
mkdirSync('/out/sheets', { recursive: true });
const pages = readdirSync(from).filter((name) => name.includes(`-${kind}-`)).sort();
for (let start = 0; start < pages.length; start += 6) {
  const tiles = await Promise.all(pages.slice(start, start + 6).map(async (name, index) => ({ input: await sharp(`${from}/${name}`).resize(WIDTH, HEIGHT, { fit: 'contain', background: '#fff' }).extend({ bottom: 3, right: 3, background: '#f00' }).toBuffer(), left: (index % 3) * (WIDTH + 3), top: Math.floor(index / 3) * (HEIGHT + 3) })));
  const name = `/out/sheets/${kind}-${String(start / 6).padStart(2, '0')}.png`;
  await sharp({ create: { width: 3 * (WIDTH + 3), height: 2 * (HEIGHT + 3), channels: 3, background: '#fff' } }).composite(tiles).png().toFile(name);
  console.log(name, pages.slice(start, start + 6).join(' '));
}
