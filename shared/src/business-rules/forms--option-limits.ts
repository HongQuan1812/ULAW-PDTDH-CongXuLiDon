/* Luật số lượng tối đa của lựa chọn.
   Người soạn đặt số lượng tối đa cho từng lựa chọn của câu Chọn một / Chọn nhiều / Danh sách thả xuống và cột Chọn của bảng.
   - Đếm theo phiên bản loại đơn: mỗi phiên bản đếm riêng, phiên bản mới đếm lại từ 0.
   - Đơn chiếm chỗ: mọi đơn của phiên bản đó trừ đơn Từ chối (Từ chối thì trả chỗ lại).
   - Một lá đơn chọn lựa chọn đó: câu hỏi tính một chỗ; cột Chọn của bảng thì mỗi dòng chọn giá trị đó tính một chỗ.
   - Cột Chọn của bảng có thể "tính riêng theo" một hoặc nhiều cột khác (kiểu nào cũng được): số tối đa áp cho từng bộ giá trị,
     vd cột Lớp tính riêng theo cột Loại thì Lớp A – Loại C tối đa 50, Lớp A – Loại D tối đa 50…
     Giá trị các cột kết hợp được chuẩn hóa trước khi so: bỏ khoảng trắng, bỏ dấu, không phân biệt hoa thường.
   - Lựa chọn đã đủ thì không chọn được nữa; máy chủ kiểm tra lại khi nộp / sửa đơn, vượt số lượng thì báo lỗi, không lưu. */
import type { Question, QuestionOf, TableColumn } from '../aux-schema/form-types--question-types';
import type { FormSection } from '../aux-schema/form-types--sections';
import type { FormAnswers, TableCell } from '../aux-schema/forms--answers';
import type { OptionUsage } from '../aux-schema/forms--option-usage';
import type { FormStatus } from '../aux-schema/forms--statuses';

/** Ngăn cách lựa chọn và giá trị các cột kết hợp trong khóa đếm (kí tự không gõ được). */
const COUNT_KEY_SEPARATOR = '\u001f';

/**
 * Khóa của một câu hỏi, hoặc một cột của bảng, trong OptionUsage.
 * @param questionId   id câu hỏi
 * @param columnIndex  thứ tự cột (cột Chọn của bảng); câu hỏi lựa chọn thì null
 * @returns            vd 'q1', 'q2#3'
 */
export function optionSlotKey(questionId: string, columnIndex: number | null): string {
  return columnIndex === null ? questionId : `${questionId}#${columnIndex}`;
}

/**
 * Đơn ở trạng thái này có chiếm chỗ của lựa chọn đã chọn không.
 * @param status  trạng thái lá đơn
 * @returns       true trừ khi đơn bị Từ chối
 */
export function takesOptionSlots(status: FormStatus): boolean {
  return status !== 'tc';
}

/**
 * Chuẩn hóa giá trị một ô của cột kết hợp để so: số giữ nguyên; chữ bỏ khoảng trắng, bỏ dấu, chữ thường.
 * @param cell  giá trị ô
 * @returns     vd 'Luật  Dân sự ' → 'luatdansu'; ô trống thì ''
 */
export function normalizeGroupCell(cell: TableCell | undefined): string {
  if (cell === null || cell === undefined) return '';
  return String(cell)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/\s+/g, '')
    .toLowerCase();
}

/**
 * Khóa đếm của một lựa chọn trong OptionUsage: chữ lựa chọn, kèm giá trị đã chuẩn hóa của các cột kết hợp (nếu có).
 * @param option      chữ lựa chọn
 * @param groupCells  giá trị các cột kết hợp, theo thứ tự cột; không kết hợp thì []
 * @returns           vd 'Lớp A' hoặc 'Lớp A␟loaic'
 */
export function optionCountKey(option: string, groupCells: readonly (TableCell | undefined)[]): string {
  return [option, ...groupCells.map(normalizeGroupCell)].join(COUNT_KEY_SEPARATOR);
}

/** Một lần chọn lựa chọn có giới hạn trong lá đơn. */
interface LimitedChoice {
  /** Chữ lựa chọn (để tra số lượng tối đa) */
  option: string;
  /** Khóa đếm (optionCountKey) */
  countKey: string;
  /** Chữ ghi trong câu báo lỗi, vd 'Lớp A' hoặc 'Lớp A – Loại C' */
  label: string;
}

/** Một câu hỏi (hoặc cột Chọn của bảng) có lựa chọn giới hạn số lượng. */
interface LimitedSlot {
  /** optionSlotKey */
  key: string;
  /** Nội dung câu hỏi, để ghi câu báo lỗi */
  questionLabel: string;
  /** Số lượng tối đa theo chữ của lựa chọn (chỉ lựa chọn có trong danh sách) */
  limits: Record<string, number>;
  /**
   * Các lần chọn lựa chọn có giới hạn trong một lá đơn (cột của bảng: mỗi dòng một lần).
   * @param answers  câu trả lời của lá đơn
   * @returns        các lần chọn
   */
  choicesIn: (answers: FormAnswers) => LimitedChoice[];
}

/**
 * Số lượng tối đa của các lựa chọn còn có trong danh sách (bỏ giới hạn của lựa chọn đã bị đổi tên / xóa).
 * @param options  các lựa chọn
 * @param limits   số lượng tối đa người soạn đặt
 * @returns        số lượng tối đa theo chữ lựa chọn; không có thì {}
 */
function limitsOf(options: readonly string[] | undefined, limits: Record<string, number> | undefined): Record<string, number> {
  return Object.fromEntries((options ?? []).flatMap((option) => (limits?.[option] ? [[option, limits[option]]] : [])));
}

/**
 * Các cột kết hợp còn dùng được của một cột Chọn: có trong bảng, không phải chính nó, không lặp.
 * @param question     câu hỏi bảng
 * @param columnIndex  thứ tự cột Chọn
 * @returns            thứ tự các cột kết hợp, tăng dần
 */
export function limitGroupColumnsOf(question: QuestionOf<'table'>, columnIndex: number): number[] {
  const group = question.columns[columnIndex]?.limitGroupColumns ?? [];
  return [...new Set(group)].filter((index) => index !== columnIndex && index < question.columns.length).sort((a, b) => a - b);
}

/**
 * Một lần chọn ở một dòng của bảng.
 * @param question     câu hỏi bảng
 * @param columnIndex  thứ tự cột Chọn
 * @param row          các ô của dòng
 * @returns            lần chọn; ô chưa chọn thì null
 */
function tableRowChoice(question: QuestionOf<'table'>, columnIndex: number, row: readonly (TableCell | undefined)[]): LimitedChoice | null {
  const option = row[columnIndex];
  if (typeof option !== 'string' || !option) return null;
  const groupColumns = limitGroupColumnsOf(question, columnIndex);
  const groupCells = groupColumns.map((index) => row[index]);
  const groupText = groupColumns.map((index) => `${question.columns[index]!.label} ${String(row[index] ?? '').trim()}`);
  return { option, countKey: optionCountKey(option, groupCells), label: [option, ...groupText].join(' – ') };
}

/**
 * Các dòng của câu trả lời bảng.
 * @param answer  câu trả lời
 * @returns       mỗi dòng một mảng ô; không phải bảng thì []
 */
function tableRows(answer: unknown): (TableCell | undefined)[][] {
  return Array.isArray(answer) ? answer.filter((row): row is TableCell[] => Array.isArray(row)) : [];
}

/**
 * Các chỗ (câu hỏi / cột Chọn) có lựa chọn giới hạn số lượng.
 * @param question  một câu hỏi
 * @returns         các chỗ của câu hỏi đó; không có giới hạn nào thì []
 */
function limitedSlotsOfQuestion(question: Question): LimitedSlot[] {
  // Câu Chọn một / Danh sách thả xuống: một chuỗi · Chọn nhiều: mảng chuỗi
  if (question.type === 'radio' || question.type === 'select' || question.type === 'check') {
    const limits = limitsOf(question.options, question.optionLimits);
    if (!Object.keys(limits).length) return [];
    const choicesIn = (answers: FormAnswers): LimitedChoice[] => {
      const answer = answers[question.id];
      const chosen = typeof answer === 'string' ? [answer] : Array.isArray(answer) ? answer : [];
      return chosen.flatMap((option) => (typeof option === 'string' && option ? [{ option, countKey: optionCountKey(option, []), label: option }] : []));
    };
    return [{ key: optionSlotKey(question.id, null), questionLabel: question.label, limits, choicesIn }];
  }

  // Bảng: mỗi cột Chọn có giới hạn là một chỗ, mỗi dòng một lần chọn
  if (question.type === 'table') {
    return question.columns.flatMap((column: TableColumn, columnIndex) => {
      const limits = column.type === 'select' ? limitsOf(column.options, column.optionLimits) : {};
      if (!Object.keys(limits).length) return [];
      const choicesIn = (answers: FormAnswers): LimitedChoice[] =>
        tableRows(answers[question.id]).flatMap((row) => tableRowChoice(question, columnIndex, row) ?? []);
      return [{ key: optionSlotKey(question.id, columnIndex), questionLabel: question.label, limits, choicesIn }];
    });
  }
  return [];
}

/**
 * Mọi chỗ có lựa chọn giới hạn số lượng của loại đơn.
 * @param sections  các phần của loại đơn
 * @returns         các chỗ, theo thứ tự câu hỏi
 */
function limitedSlotsOf(sections: readonly FormSection[]): LimitedSlot[] {
  return sections.flatMap((section) => section.questions.flatMap(limitedSlotsOfQuestion));
}

/**
 * Loại đơn có lựa chọn nào giới hạn số lượng không (không có thì máy chủ khỏi đếm).
 * @param sections  các phần của loại đơn
 * @returns         true nếu có
 */
export function hasOptionLimits(sections: readonly FormSection[]): boolean {
  return limitedSlotsOf(sections).length > 0;
}

/**
 * Số chỗ một lá đơn chiếm của các lựa chọn có giới hạn.
 * @param sections  các phần của loại đơn
 * @param answers   câu trả lời của lá đơn
 * @returns         số chỗ theo khóa câu hỏi / cột → khóa đếm; lựa chọn không giới hạn thì không đếm
 */
export function countLimitedChoices(sections: readonly FormSection[], answers: FormAnswers): OptionUsage {
  const usage: OptionUsage = {};
  for (const slot of limitedSlotsOf(sections)) {
    for (const choice of slot.choicesIn(answers)) {
      if (!slot.limits[choice.option]) continue;
      const counts = (usage[slot.key] ??= {});
      counts[choice.countKey] = (counts[choice.countKey] ?? 0) + 1;
    }
  }
  return usage;
}

/**
 * Cộng số chỗ của nhiều lá đơn.
 * @param usages  số chỗ từng lá đơn (countLimitedChoices)
 * @returns       tổng
 */
export function sumOptionUsage(usages: readonly OptionUsage[]): OptionUsage {
  const total: OptionUsage = {};
  for (const usage of usages) {
    for (const [key, counts] of Object.entries(usage)) {
      const totalCounts = (total[key] ??= {});
      for (const [countKey, count] of Object.entries(counts)) totalCounts[countKey] = (totalCounts[countKey] ?? 0) + count;
    }
  }
  return total;
}

/**
 * Số chỗ các đơn khác đã dùng.
 * @param usage     số chỗ đã dùng (máy chủ gửi)
 * @param key       optionSlotKey
 * @param countKey  khóa đếm (optionCountKey); câu hỏi lựa chọn thì chính là chữ lựa chọn
 * @returns         số chỗ; không có thì 0
 */
export function usedOptionSlots(usage: OptionUsage | undefined, key: string, countKey: string): number {
  return usage?.[key]?.[countKey] ?? 0;
}

/**
 * Lựa chọn còn chọn thêm được không.
 * @param limit        số lượng tối đa; undefined = không giới hạn
 * @param usedByOthers số chỗ các đơn khác đã dùng
 * @param usedHere     số chỗ chính lá đơn này đã dùng ở chỗ khác (dòng khác của bảng); câu hỏi lựa chọn thì 0
 * @returns            true nếu đã đủ, không chọn thêm được
 */
export function isOptionFull(limit: number | undefined, usedByOthers: number, usedHere = 0): boolean {
  return limit !== undefined && usedByOthers + usedHere >= limit;
}

/**
 * Một ô của bảng chọn giá trị này thì có làm vượt số lượng tối đa không (trang nộp đơn dùng để khóa mục trong ô thả xuống).
 * Xét mọi cột Chọn có giới hạn mà ô này thuộc về: chính cột đó, hoặc là cột kết hợp của nó.
 * Dòng chưa chọn cột có giới hạn thì chưa khóa gì (máy chủ vẫn kiểm tra khi gửi).
 * @param question      câu hỏi bảng
 * @param rows          các dòng hiện tại
 * @param rowIndex      dòng của ô
 * @param columnIndex   cột của ô
 * @param value         giá trị định chọn
 * @param usedByOthers  số chỗ các đơn khác đã dùng (máy chủ gửi)
 * @returns             true nếu đã đủ
 */
export function isTableCellValueFull(
  question: QuestionOf<'table'>,
  rows: readonly (readonly (TableCell | undefined)[])[],
  rowIndex: number,
  columnIndex: number,
  value: TableCell,
  usedByOthers: OptionUsage | undefined,
): boolean {
  const nextRow = (rows[rowIndex] ?? []).map((cell, index) => (index === columnIndex ? value : cell));
  return question.columns.some((column, limitedIndex) => {
    if (column.type !== 'select' || (limitedIndex !== columnIndex && !limitGroupColumnsOf(question, limitedIndex).includes(columnIndex))) return false;
    const choice = tableRowChoice(question, limitedIndex, nextRow);
    const limit = choice ? limitsOf(column.options, column.optionLimits)[choice.option] : undefined;
    if (!choice || limit === undefined) return false;

    // Các dòng khác của chính bảng này cùng khóa đếm
    const usedHere = rows.filter((row, index) => index !== rowIndex && tableRowChoice(question, limitedIndex, row)?.countKey === choice.countKey).length;
    return isOptionFull(limit, usedOptionSlots(usedByOthers, optionSlotKey(question.id, limitedIndex), choice.countKey), usedHere);
  });
}

/** Một lựa chọn vượt số lượng tối đa. */
export interface OverLimitChoice {
  questionLabel: string;
  /** Lựa chọn, kèm giá trị các cột kết hợp nếu có, vd 'Lớp A – Loại C' */
  option: string;
}

/**
 * Tìm lựa chọn vượt số lượng tối đa khi nộp / sửa một lá đơn (máy chủ dùng).
 * @param sections      các phần của loại đơn
 * @param answers       câu trả lời của lá đơn
 * @param usedByOthers  số chỗ các đơn khác cùng phiên bản đã dùng (không tính chính đơn này)
 * @returns             lựa chọn vượt đầu tiên theo thứ tự câu hỏi; không có thì null
 */
export function findOverLimitChoice(sections: readonly FormSection[], answers: FormAnswers, usedByOthers: OptionUsage): OverLimitChoice | null {
  for (const slot of limitedSlotsOf(sections)) {
    const usedHere = new Map<string, number>();
    for (const choice of slot.choicesIn(answers)) {
      const limit = slot.limits[choice.option];
      if (!limit) continue;
      const count = (usedHere.get(choice.countKey) ?? 0) + 1;
      usedHere.set(choice.countKey, count);
      if (usedOptionSlots(usedByOthers, slot.key, choice.countKey) + count > limit) return { questionLabel: slot.questionLabel, option: choice.label };
    }
  }
  return null;
}
