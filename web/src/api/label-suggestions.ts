/* Hook gọi API Gợi ý nhãn câu hỏi (trình soạn loại đơn). */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ENDPOINTS, type LabelSuggestionsRequest, type LabelSuggestionsResponse } from '@ulaw/shared';
import { apiFetch } from './client';

/** Khóa lưu tạm nhãn gợi ý; lưu, xóa loại đơn thì tải lại. */
export const LABEL_SUGGESTIONS_KEY = ['labelSuggestions'] as const;

/**
 * Các nhóm nhãn gợi ý cho một key.
 * @param search   chữ đang gõ, các nhãn key đang có
 * @param enabled  true thì tải (con trỏ đang ở ô nhãn)
 * @returns        kết quả useQuery; data = các nhóm nhãn, hợp nhất trước; đang tải chữ mới thì giữ kết quả cũ
 */
export function useLabelSuggestions(search: LabelSuggestionsRequest, enabled: boolean) {
  return useQuery({
    queryKey: [...LABEL_SUGGESTIONS_KEY, search],
    queryFn: () => apiFetch<LabelSuggestionsResponse>(ENDPOINTS.labelSuggestions.search, { method: 'POST', body: JSON.stringify(search) }),
    select: (response) => response.groups,
    placeholderData: keepPreviousData,
    enabled,
  });
}
