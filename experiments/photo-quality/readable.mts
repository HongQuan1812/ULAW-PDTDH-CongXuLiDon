/* Mỗi ảnh đọc được bao nhiêu phần ô, cho từng kiểu chạy có trong out/pages. Mọi ô đều tính, không xét nhãn. Ghi /out/readable.json. */
import { existsSync, writeFileSync } from 'node:fs';
import { matchBoxes, needsExactMatch, readJson, tidy, truthFiles, type PageRun, type TruthBox, type TruthPage } from './boxes.mts';
import { normalizeCiteText } from './shared/business-rules/forms--cite-match';
import { isSameValue } from './shared/business-rules/forms--evidence-match';

/**
 * Chữ máy đọc có đúng cả ô không, theo luật so của app. Ô có in sẵn nhãn ("Họ tên: An") thì bỏ phần nhãn rồi so.
 * @param machineText  chữ máy đọc cả ô
 * @param truthBox     box đáp án
 * @returns            true: đọc được
 */
function isReadRight(machineText: string, { gia_tri: expected, nhan: labels }: TruthBox): boolean {
  const attempts = [machineText, machineText.slice(machineText.indexOf(':') + 1)];
  if (needsExactMatch(expected, normalizeCiteText(expected))) return attempts.some((text) => tidy(text) === tidy(expected));
  const hasPaperLabel = labels.length > 0 && !labels[0]!.startsWith('#');
  return attempts.some((text) => isSameValue(text, expected)) || (hasPaperLabel && normalizeCiteText(machineText) === normalizeCiteText(`${labels.join(' ')} ${expected}`));
}

const readable: Record<string, Record<string, object>> = {};
for (const mode of ['app', 'raw', 'raw-boxes']) {
  const total = { photos: 0, boxes: 0, found: 0, read: 0 };
  for (const fileName of truthFiles()) {
    if (!existsSync(`/out/pages/${mode}/${fileName}`)) continue;
    const truth = readJson<TruthPage>(`/labels/${fileName}`);
    const run = readJson<PageRun>(`/out/pages/${mode}/${fileName}`);
    const matched = [...matchBoxes(truth, run)];
    const readCount = matched.filter(([truthIndex, machineIndex]) => isReadRight(run.cells[machineIndex]!.text, truth.o[truthIndex]!)).length;

    (readable[mode] ??= {})[fileName.slice(0, -5)] = { share: readCount / truth.o.length, ...run.measure };
    total.photos++;
    total.boxes += truth.o.length;
    total.found += matched.length;
    total.read += readCount;
  }
  if (total.photos) console.log(mode.padEnd(10), total.photos, 'ảnh,', total.boxes, 'ô | tìm thấy khung', `${((100 * total.found) / total.boxes).toFixed(1)}% | đọc được`, `${((100 * total.read) / total.boxes).toFixed(1)}%`);
}
writeFileSync('/out/readable.json', JSON.stringify(readable));
