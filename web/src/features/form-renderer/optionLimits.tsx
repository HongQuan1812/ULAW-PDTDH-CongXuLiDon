/* Lựa chọn có giới hạn số lượng ở trang nộp / sửa đơn: lựa chọn đã đủ thì hiện mờ, ghi "(đã đủ)", không chọn được.
   Số chỗ đã dùng (máy chủ đếm từ các đơn khác cùng phiên bản) đi qua context từ FormSections xuống các ô trả lời.
   Máy chủ vẫn kiểm tra lại khi gửi (người khác có thể lấy chỗ cuối trong lúc đang điền). */
import { createContext, useContext } from 'react';
import { ANSWER_MESSAGES, isOptionFull, optionSlotKey, usedOptionSlots, type OptionLimits, type OptionUsage } from '@ulaw/shared';
import { SelectPlaceholder } from '../../components/SelectPlaceholder';

/** Số chỗ đã dùng; không có (xem trước ở trình soạn, chỉ xem) thì không khóa lựa chọn nào. */
const OptionUsageContext = createContext<OptionUsage | undefined>(undefined);
export const OptionUsageProvider = OptionUsageContext.Provider;

/**
 * Số chỗ các đơn khác đã dùng, máy chủ gửi.
 * @returns  số chỗ; xem trước ở trình soạn, chỉ xem thì undefined
 */
export function useOptionUsage(): OptionUsage | undefined {
  return useContext(OptionUsageContext);
}

/**
 * Cách biết một lựa chọn của câu hỏi lựa chọn đã đủ chưa (cột Chọn của bảng xét theo dòng: isTableCellValueFull).
 * @param questionId  id câu hỏi
 * @param limits      số lượng tối đa của từng lựa chọn (bỏ trống = không giới hạn)
 * @returns           hàm (lựa chọn) → true nếu đã đủ
 */
export function useOptionFull(questionId: string, limits: OptionLimits | undefined) {
  const usage = useOptionUsage();
  const key = optionSlotKey(questionId, null);
  return (option: string): boolean => isOptionFull(limits?.[option], usedOptionSlots(usage, key, option));
}

/**
 * Chữ hiện cho một lựa chọn.
 * @param option  chữ của lựa chọn
 * @param full    đã đủ số lượng chưa
 * @returns       vd 'Lớp A (đã đủ)'
 */
export function optionText(option: string, full: boolean): string {
  return full ? `${option} (${ANSWER_MESSAGES.optionFullMark})` : option;
}

interface SelectOptionsProps {
  options: readonly string[];
  /** Giá trị đang chọn ("" = chưa chọn) */
  selected: string;
  /** Chọn lựa chọn này thì có vượt số lượng tối đa không */
  isFull: (option: string) => boolean;
}

/**
 * Các mục của ô thả xuống (câu Danh sách thả xuống, cột Chọn của bảng): "— Chọn —" rồi các lựa chọn;
 * lựa chọn đã đủ thì khóa, trừ lựa chọn đang được chọn ở chính ô này.
 * Giá trị cũ không còn trong danh sách (người soạn đã sửa lựa chọn) vẫn hiện để người nộp thấy mà chọn lại.
 * @returns  các thẻ option
 */
export function SelectOptions({ options, selected, isFull }: SelectOptionsProps) {
  return (
    <>
      <SelectPlaceholder />
      {selected && !options.includes(selected) && <option value={selected}>{selected}</option>}
      {options.map((option) => {
        const full = option !== selected && isFull(option);
        return (
          <option key={option} value={option} disabled={full}>
            {optionText(option, full)}
          </option>
        );
      })}
    </>
  );
}
