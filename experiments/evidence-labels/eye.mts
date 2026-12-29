/* Box mà máy chọn cho điểm và tên môn, cách cũ (commit 24d5e1e) và cách mới (code app), khoanh từng dòng; để chấm mắt (README, Kết quả 7).
   Ra /out/eye/picks/<ảnh>.json {old, new: [{box, kind, spare}]}; cách cũ không đếm mảnh thừa nên spare = 0. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { labelCells } from './ocr/labels/label-cells';
import { countSparePieces } from './shared/business-rules/forms--evidence-match';
import { labelCells as oldLabelCells } from '../old/api/src/ocr/labels/label-cells';
import { isLabelMatched } from '../old/shared/src/business-rules/forms--evidence-match';
const lists = /const LISTS = (\{[\s\S]*?\n\});/.exec(readFileSync('/code/app.mts', 'utf8'))![1]!;
const LISTS = new Function(`return ${lists}`)() as Record<string, string[]>;
mkdirSync('/out/eye/picks', { recursive: true });
const queue = (JSON.parse(readFileSync('/out/eye/rounds.json', 'utf8')) as string[][]).flat();
let done = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let file = queue.shift(); file; file = queue.shift()) {
    const saved = JSON.parse(readFileSync(`/out/eye/pages/${file}.json`, 'utf8'));
    const { data, info } = await sharp(`/read/clean/${file}.grid.png`).rotate(saved.turned ? 270 : 0).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
    const plane = { pixels: data, width: info.width, height: info.height } as any;
    const fresh = labelCells(saved.cells, plane, saved.letter), old = oldLabelCells(saved.cells, plane, saved.letter);
    const isHeader = (box: number[]) => saved.tables.some((t: any) => { const x = (box[0]! + box[2]!) / 2, y = (box[1]! + box[3]!) / 2, u = x + t.slope * y, v = y - t.slope * x; return u > t.u0 && u < t.u1 && v > t.v0 && v < t.v1 && y - t.headSlope * x < t.headerBottom; });
    const picks = (way: 'old' | 'new') => Object.entries(LISTS).flatMap(([kind, list]) => {
      const rows = new Map<number, { box: number[]; kind: string; spare: number }[]>();
      saved.cells.forEach((cell: any, at: number) => {
        if (!fresh[at]!.inTable || !cell.text.trim() || isHeader(cell.box)) return;
        const spare = way === 'new' ? countSparePieces(fresh[at]!, list) : isLabelMatched(old[at] as any, list) ? 0 : null;
        if (spare !== null) rows.set(cell.row, [...(rows.get(cell.row) ?? []), { box: cell.box, kind, spare }]);
      });
      return [...rows.values()].flatMap((row) => { const least = Math.min(...row.map(({ spare }) => spare)); return row.filter(({ spare }) => spare === least); });
    });
    writeFileSync(`/out/eye/picks/${file}.json`, JSON.stringify({ old: picks('old'), new: picks('new') }));
    done++;
  }
}));
console.log('XONG', done);
process.exit(0);
