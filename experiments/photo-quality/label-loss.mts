/* Ô có nhãn trên giấy, chữ đã đọc đúng mà nhãn sai thì sai vì đâu (out/pages/app). Ghi /out/loss.json: từng ảnh, số ô theo từng lí do; wrong: [nhãn đúng, nhãn máy] của ô sai tên cột. */
import { existsSync, writeFileSync } from 'node:fs';
import { matchBoxes, readJson, truthFiles, type PageRun, type TruthPage } from './boxes.mts';
import { countSparePieces } from './shared/business-rules/forms--evidence-match';
const pages = truthFiles().filter((file) => existsSync(`/out/pages/app/${file}`)).map((file) => {
  const truth = readJson<TruthPage>(`/labels/${file}`);
  const run = readJson<PageRun>(`/out/pages/app/${file}`);
  const matched = matchBoxes(truth, run);
  const headerTexts = new Set(truth.o.filter(({ nhan }) => nhan[0] === '#header').map(({ gia_tri }) => gia_tri));
  const counts: Record<string, number> = {};
  const wrong: [string, string][] = [];
  truth.o.forEach((box, index) => {
    const isEmpty = box.nhan.length === 0;
    if (!isEmpty && box.nhan[0]!.startsWith('#')) return;
    const machine = matched.has(index) ? run.cells[matched.get(index)!]! : null;
    // Nhãn lấy từ header hay từ chữ cạnh ô, theo đáp án
    const where = isEmpty ? 'không tên cột' : box.nhan.some((label) => headerTexts.has(label)) ? 'cột' : 'ngoài';
    const isRight = !!machine && (isEmpty ? !machine.labels.length : countSparePieces(machine, [box.nhan.join(' ')]) !== null);
    const reason = !machine ? 'mất khung' : isRight ? 'đúng' : !machine.inTable ? 'không nằm trong bảng' : !machine.labels.length ? 'để trống' : 'sai tên';
    if (where === 'cột' && reason === 'sai tên') wrong.push([box.nhan.join(' / '), machine!.labels.join(' / ')]);
    counts[`${where} | ${reason}`] = (counts[`${where} | ${reason}`] ?? 0) + 1;
  });
  return { file: file.slice(0, -5), counts, wrong };
});
const total: Record<string, number> = {};
for (const { counts } of pages) for (const [key, count] of Object.entries(counts)) total[key] = (total[key] ?? 0) + count;
for (const key of Object.keys(total).sort()) console.log(key.padEnd(40), total[key]);
writeFileSync('/out/loss.json', JSON.stringify(pages));
