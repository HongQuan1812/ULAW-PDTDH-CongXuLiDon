/* Gom nhãn câu hỏi thành các nhóm cùng nghĩa. Các nhãn của một key là một nhóm; hai key có chung một nhãn thì gom làm một.
   Nhóm tính lại từ các loại đơn đang lưu mỗi lần hỏi, không lưu riêng: sửa nhãn nhập nhầm rồi lưu thì nhóm tự đúng lại. */
import { TITLE_LABEL, normalizeCiteText } from '@ulaw/shared';

/** Một nhãn trong nhóm. */
export interface GroupedLabel {
  /** Chữ hiện ra: cách viết được nhiều key dùng nhất */
  label: string;
  /** Chữ đã chuẩn hóa (không dấu, chữ thường), để so */
  normalized: string;
  /** Số key đang dùng nhãn này */
  useCount: number;
}

/**
 * Gom nhãn của các key thành nhóm. Trùng nhãn: giống cả nhãn sau khi chuẩn hóa, như lúc máy ghép nhãn.
 * Nhãn có sẵn '#tiêu đề' không tính: key nào cũng dùng được nên sẽ dính các nhóm khác nghĩa vào nhau.
 * @param keyLabels  list nhãn của từng key
 * @returns          các nhóm; một nhãn chỉ nằm trong một nhóm
 */
export function groupLabels(keyLabels: readonly (readonly string[])[]): GroupedLabel[][] {
  // Nhãn đã chuẩn hóa → số key dùng từng cách viết
  const spellingCounts = new Map<string, Map<string, number>>();
  let groups: Set<string>[] = [];

  for (const labels of keyLabels) {
    const keyGroup = new Set<string>();
    for (const label of labels) {
      const normalized = normalizeCiteText(label);
      if (!normalized || label === TITLE_LABEL || keyGroup.has(normalized)) continue;
      keyGroup.add(normalized);
      const counts = spellingCounts.get(normalized) ?? new Map<string, number>();
      spellingCounts.set(normalized, counts.set(label, (counts.get(label) ?? 0) + 1));
    }
    if (!keyGroup.size) continue;

    // Nhóm nào có chung nhãn với key này thì nhập hết vào một nhóm
    const isShared = (group: Set<string>) => [...keyGroup].some((normalized) => group.has(normalized));
    const merged = new Set([...groups.filter(isShared).flatMap((group) => [...group]), ...keyGroup]);
    groups = [...groups.filter((group) => !isShared(group)), merged];
  }

  return groups.map((group) =>
    [...group].map((normalized) => {
      const spellings = [...spellingCounts.get(normalized)!].sort((a, b) => b[1] - a[1]);
      return { label: spellings[0]![0], normalized, useCount: spellings.reduce((total, [, count]) => total + count, 0) };
    }),
  );
}

/**
 * Xếp các nhóm gợi ý: nhóm có nhãn giống nhất trước, đưa ra cả nhóm; trong nhóm thì nhãn giống hơn trước, rồi tới nhãn nhiều key dùng.
 * @param groups     các nhóm nhãn
 * @param closeness  độ giống (0–1) theo nhãn đã chuẩn hóa; nhãn không giống thì không có
 * @param ownLabels  các nhãn key đang có; nhóm không còn nhãn nào ngoài các nhãn này thì bỏ
 * @param enough     đủ bao nhiêu nhãn thì không lấy thêm nhóm
 * @returns          các nhóm nhãn; không nhóm nào giống: []
 */
export function rankGroups(groups: readonly GroupedLabel[][], closeness: ReadonlyMap<string, number>, ownLabels: readonly string[], enough: number): string[][] {
  const own = new Set(ownLabels.map(normalizeCiteText));
  const closenessOf = ({ normalized }: GroupedLabel) => closeness.get(normalized) ?? 0;
  const ranked = groups
    .map((group) => ({ group, best: Math.max(...group.map(closenessOf)) }))
    .filter(({ group, best }) => best > 0 && group.some(({ normalized }) => !own.has(normalized)))
    .sort((a, b) => b.best - a.best)
    .map(({ group }) => [...group].sort((a, b) => closenessOf(b) - closenessOf(a) || b.useCount - a.useCount).map(({ label }) => label));

  const picked: string[][] = [];
  for (const labels of ranked) {
    if (picked.flat().length >= enough) break;
    picked.push(labels);
  }
  return picked;
}
