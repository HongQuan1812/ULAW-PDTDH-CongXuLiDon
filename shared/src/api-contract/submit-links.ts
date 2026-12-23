/* HỢP ĐỒNG nhóm API Link nộp đơn (chép cách làm link mời nhóm của app Quản lý công việc): mỗi loại đơn nhiều nhất một link,
   mã trong link ngẫu nhiên, không theo mã đơn. Người có quyền manageFormTypes xem, tạo (thay link cũ, link cũ thôi dùng), tắt link
   ở hộp Link nộp đơn của trình soạn; lưu ngay. Ai đăng nhập cũng mở được link: máy chủ trả mã loại đơn để mở trang nộp đơn.
   Link chỉ dẫn tới trang nộp đơn; nộp được hay không vẫn theo phiên bản Đang mở của loại đơn. */
import { z } from 'zod';

/* ---------- Đường dẫn (phần sau /api) ---------- */

export const SUBMIT_LINK_ENDPOINTS = {
  /** GET → FormTypeSubmitLinkResponse: link đang dùng của loại đơn · POST FormTypeSubmitLinkRequest → FormTypeSubmitLinkResponse: tạo link mới
      (link cũ thôi dùng) · DELETE → 204: tắt link. Cần quyền manageFormTypes; loại đơn không có thì 404 */
  formTypeLink: '/form-types/:formTypeId/submit-link',
  /** GET → OpenSubmitLinkResponse: loại đơn của link (người đã đăng nhập); không có, hết hạn, bị tắt: 404 */
  open: '/submit-links/:code',
} as const;

/**
 * Đường dẫn API link nộp đơn của một loại đơn.
 * @param formTypeId  mã loại đơn
 * @returns           vd '/form-types/xmr/submit-link'
 */
export function formTypeSubmitLinkPath(formTypeId: string): string {
  return SUBMIT_LINK_ENDPOINTS.formTypeLink.replace(':formTypeId', encodeURIComponent(formTypeId));
}

/**
 * Đường dẫn API mở link nộp đơn.
 * @param code  mã ngẫu nhiên trong link
 * @returns     vd '/submit-links/Ab3x…'
 */
export function openSubmitLinkPath(code: string): string {
  return SUBMIT_LINK_ENDPOINTS.open.replace(':code', encodeURIComponent(code));
}

/* ---------- Luật ---------- */

/** Hạn chọn khi tạo link, theo thứ tự hiện ở hộp Link nộp đơn. */
export const SUBMIT_LINK_DURATIONS = ['1d', '7d', '30d', 'never'] as const;
export type SubmitLinkDuration = (typeof SUBMIT_LINK_DURATIONS)[number];

export const SUBMIT_LINK_DURATION_LABEL: Record<SubmitLinkDuration, string> = {
  '1d': '1 ngày',
  '7d': '7 ngày',
  '30d': '30 ngày',
  never: 'Không hết hạn',
};

/** Số ngày của từng hạn; Không hết hạn: null. */
export const SUBMIT_LINK_DURATION_DAYS: Record<SubmitLinkDuration, number | null> = { '1d': 1, '7d': 7, '30d': 30, never: null };

/* ---------- Dữ liệu gửi / nhận ---------- */

/** Body của POST /form-types/:formTypeId/submit-link. */
export const FormTypeSubmitLinkRequestSchema = z.object({ duration: z.enum(SUBMIT_LINK_DURATIONS) });
export type FormTypeSubmitLinkRequest = z.infer<typeof FormTypeSubmitLinkRequestSchema>;

/** Link nộp đơn đang dùng; giao diện tự ghép thành đường dẫn đầy đủ (submitLinkUrl). */
export const SubmitLinkSchema = z.object({
  code: z.string(),
  /** giờ hết hạn (giờ Việt Nam 'YYYY-MM-DDTHH:mm'); Không hết hạn: null */
  expiresAt: z.string().nullable(),
});
export type SubmitLink = z.infer<typeof SubmitLinkSchema>;

/** Trả về từ GET, POST /form-types/:formTypeId/submit-link; chưa có link (hoặc đã hết hạn): link null. */
export const FormTypeSubmitLinkResponseSchema = z.object({ link: SubmitLinkSchema.nullable() });
export type FormTypeSubmitLinkResponse = z.infer<typeof FormTypeSubmitLinkResponseSchema>;

/** Trả về từ GET /submit-links/:code. */
export const OpenSubmitLinkResponseSchema = z.object({ formTypeId: z.string() });
export type OpenSubmitLinkResponse = z.infer<typeof OpenSubmitLinkResponseSchema>;

export const SUBMIT_LINK_MESSAGES = {
  /** POST, DELETE, sao chép */
  created: 'Đã tạo link nộp đơn.',
  turnedOff: 'Đã tắt link nộp đơn.',
  copied: 'Đã sao chép link nộp đơn.',
  copyBlocked: 'Trình duyệt không cho sao chép. Link đã được bôi đen, bấm Ctrl+C để chép.',
  /** GET /submit-links/:code: không có, hết hạn, bị tắt, loại đơn đã xóa (404) */
  expired: 'Link nộp đơn đã hết hạn hoặc bị tắt.',
  /** Mở thẳng đường dẫn trang nộp đơn kiểu cũ #/nop-don/<mã loại đơn> (không qua app, không qua link nộp đơn) */
  oldLink: 'Link này không còn dùng. Hãy xin link nộp đơn mới, hoặc chọn loại đơn ở trang Thông tin cá nhân.',
  /** Body sai định dạng (422) */
  422: 'Hạn của link chưa hợp lệ.',
} as const;
