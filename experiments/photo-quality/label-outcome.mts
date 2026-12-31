/* Kết quả gắn nhãn từng box đáp án có nhãn giấy → /out/outcome.json: [ảnh, id, tìm thấy ô, nhãn đúng, nhãn máy]. */
import { writeFileSync } from 'node:fs';
import { matchBoxes, readJson, truthFiles, type PageRun, type TruthPage } from './boxes.mts';
import { countSparePieces } from './shared/business-rules/forms--evidence-match';
const rows = truthFiles().flatMap((file) => {
  const truth = readJson<TruthPage>(`/labels/${file}`);
  const run = readJson<PageRun>(`/read/${file}`);
  const matched = matchBoxes(truth, run);
  return truth.o.flatMap((box, index) => {
    if (!box.nhan.length || box.nhan[0]!.startsWith('#')) return [];
    const machine = matched.has(index) ? run.cells[matched.get(index)!]! : null;
    return [[file.slice(0, -5), box.id, !!machine, !!machine && countSparePieces(machine, [box.nhan.join(' ')]) !== null, machine?.labels ?? null]];
  });
});
writeFileSync('/out/outcome.json', JSON.stringify(rows));
