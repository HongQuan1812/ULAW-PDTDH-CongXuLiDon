/* Luật số lượng tối đa của lựa chọn.
   Người soạn đặt số lượng tối đa cho từng lựa chọn của câu Chọn một / Chọn nhiều / Danh sách thả xuống và cột Chọn của bảng.
   - Đếm theo phiên bản loại đơn: mỗi phiên bản đếm riêng, phiên bản mới đếm lại từ 0.
   - Đơn chiếm chỗ: mọi đơn của phiên bản đó trừ đơn Từ chối (Từ chối thì trả chỗ lại).
   - Một lá đơn chọn lựa chọn đó: câu hỏi tính một chỗ; cột Chọn của bảng thì mỗi dòng chọn giá trị đó tính một chỗ.
   - Lựa chọn đã đủ thì không chọn được nữa; máy chủ kiểm tra lại khi nộp / sửa đơn, vượt số lượng thì báo lỗi, không lưu. */
import type { Question } from '../aux-schema/form-types--question-types';
import type { FormSection } from '../aux-schema/form-types--sections';
import type { FormAnswers } from '../aux-schema/forms--answers';
import type { OptionUsage } from '../aux-schema/forms--option-usage';
import type { FormStatus } from '../aux-schema/forms--statuses';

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

/** Một câu hỏi (hoặc cột Chọn của bảng) có lựa chọn giới hạn số lượng. */
interface LimitedSlot {
  /** optionSlotKey */
  key: string;
  /** Nội dung câu hỏi, để ghi câu báo lỗi */
  questionLabel: string;
  /** Số lượng tối đa theo chữ của lựa chọn (chỉ lựa chọn có trong danh sách) */
  limits: Record<string, number>;
  /**
   * Các lựa chọn một lá đơn đã chọn ở chỗ này, mỗi lần chọn một phần tử (cột của bảng: mỗi dòng một phần tử).
   * @param answers  câu trả lời của lá đơn
   * @returns        chữ các lựa chọn đã chọn
   */
  chosenIn: (answers: FormAnswers) => string[];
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
 * Các chỗ (câu hỏi / cột Chọn) có lựa chọn giới hạn số lượng.
 * @param question  một câu hỏi
 * @returns         các chỗ của câu hỏi đó; không có giới hạn nào thì []
 */
function limitedSlotsOfQuestion(question: Question): LimitedSlot[] {
  // Câu Chọn một / Danh sách thả xuống: một chuỗi · Chọn nhiều: mảng chuỗi
  if (question.type === 'radio' || question.type === 'select' || question.type === 'check') {
    const limits = limitsOf(question.options, question.optionLimits);
    if (!Object.keys(limits).length) return [];
    const chosenIn = (answers: FormAnswers): string[] => {
      const answer = answers[question.id];
      if (typeof answer === 'string') return answer ? [answer] : [];
      return Array.isArray(answer) ? answer.filter((choice): choice is string => typeof choice === 'string') : [];
    };
    return [{ key: optionSlotKey(question.id, null), questionLabel: question.label, limits, chosenIn }];
  }

  // Bảng: mỗi cột Chọn có giới hạn là một chỗ, mỗi dòng một lần chọn
  if (question.type === 'table') {
    return question.columns.flatMap((column, columnIndex) => {
      const limits = column.type === 'select' ? limitsOf(column.options, column.optionLimits) : {};
      if (!Object.keys(limits).length) return [];
      const chosenIn = (answers: FormAnswers): string[] => {
        const rows = answers[question.id];
        if (!Array.isArray(rows)) return [];
        return rows.flatMap((row) => {
          const cell = Array.isArray(row) ? (row as unknown[])[columnIndex] : undefined;
          return typeof cell === 'string' && cell ? [cell] : [];
        });
      };
      return [{ key: optionSlotKey(question.id, columnIndex), questionLabel: question.label, limits, chosenIn }];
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
 * @returns         số chỗ theo khóa câu hỏi / cột → lựa chọn; lựa chọn không giới hạn thì không đếm
 */
export function countLimitedChoices(sections: readonly FormSection[], answers: FormAnswers): OptionUsage {
  const usage: OptionUsage = {};
  for (const slot of limitedSlotsOf(sections)) {
    for (const choice of slot.chosenIn(answers)) {
      if (!slot.limits[choice]) continue;
      const counts = (usage[slot.key] ??= {});
      counts[choice] = (counts[choice] ?? 0) + 1;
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
      for (const [option, count] of Object.entries(counts)) totalCounts[option] = (totalCounts[option] ?? 0) + count;
    }
  }
  return total;
}

/**
 * Số chỗ các đơn khác đã dùng của một lựa chọn.
 * @param usage   số chỗ đã dùng (máy chủ gửi)
 * @param key     optionSlotKey
 * @param option  chữ của lựa chọn
 * @returns       số chỗ; không có thì 0
 */
export function usedOptionSlots(usage: OptionUsage | undefined, key: string, option: string): number {
  return usage?.[key]?.[option] ?? 0;
}

/**
 * Lựa chọn còn chọn thêm được không (trang nộp đơn dùng để khóa lựa chọn đã đủ).
 * @param limit        số lượng tối đa; undefined = không giới hạn
 * @param usedByOthers số chỗ các đơn khác đã dùng
 * @param usedHere     số chỗ chính lá đơn này đã dùng ở chỗ khác (dòng khác của bảng); câu hỏi lựa chọn thì 0
 * @returns            true nếu đã đủ, không chọn thêm được
 */
export function isOptionFull(limit: number | undefined, usedByOthers: number, usedHere = 0): boolean {
  return limit !== undefined && usedByOthers + usedHere >= limit;
}

/** Một lựa chọn vượt số lượng tối đa. */
export interface OverLimitChoice {
  questionLabel: string;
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
  const usedHere = countLimitedChoices(sections, answers);
  for (const slot of limitedSlotsOf(sections)) {
    const counts = usedHere[slot.key] ?? {};
    for (const [option, count] of Object.entries(counts)) {
      if (usedOptionSlots(usedByOthers, slot.key, option) + count > slot.limits[option]!) return { questionLabel: slot.questionLabel, option };
    }
  }
  return null;
}
