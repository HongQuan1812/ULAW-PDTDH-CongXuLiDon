/* HỢP ĐỒNG nhóm API Gợi ý nhãn câu hỏi: lúc soạn loại đơn, gõ nhãn cho một key thì gợi ý các nhãn có sẵn và nhãn đã dùng ở loại đơn đã lưu.
   Không cần biết key thuộc loại câu hỏi nào: mọi key dùng chung một kho. Cần quyền manageFormTypes.
   Frontend và backend cùng theo file này. */
import { z } from 'zod';

/* ---------- Đường dẫn (phần sau /api) ---------- */

export const LABEL_SUGGESTION_ENDPOINTS = {
  /** POST LabelSuggestionsRequest → LabelSuggestionsResponse (200). Chỉ đọc; dùng POST vì list nhãn có thể dài hơn một đường dẫn */
  search: '/label-suggestions',
} as const;

/* ---------- Câu thông báo ---------- */

export const LABEL_SUGGESTION_MESSAGES = {
  401: 'Bạn chưa đăng nhập.',
  403: 'Bạn không có quyền quản lí loại đơn.',
  /** Body sai dạng */
  422: 'Dữ liệu tìm nhãn không hợp lệ.',
} as const;

/* ---------- Dữ liệu gửi / nhận ---------- */

/** Đủ chừng này nhãn thì không lấy thêm nhóm nữa; nhóm đã lấy thì luôn trả đủ nhãn. */
export const LABEL_SUGGESTIONS_MAX = 100;

/** Body của POST /label-suggestions. */
export const LabelSuggestionsRequestSchema = z.object({
  /** Chữ đang gõ; trống: tìm theo các nhãn key đang có */
  typed: z.string().max(200),
  /** Các nhãn key đang có: nhóm nào key đã có đủ nhãn thì không gợi ý */
  labels: z.array(z.string().max(500)).max(200),
});
export type LabelSuggestionsRequest = z.infer<typeof LabelSuggestionsRequestSchema>;

/** Trả về: các nhóm nhãn cùng nghĩa, nhóm hợp nhất trước, trong nhóm nhãn hợp nhất trước; gồm cả nhãn key đã có. */
export const LabelSuggestionsResponseSchema = z.object({ groups: z.array(z.array(z.string())) });
export type LabelSuggestionsResponse = z.infer<typeof LabelSuggestionsResponseSchema>;
