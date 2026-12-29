/* HỢP ĐỒNG nhóm API tệp tạm (docs/business-rules.md, mục Gửi tệp): chọn tệp là tải lên chỗ tạm ngay; bấm gửi, hết 10 giây Hoàn tác (Hoàn tác giữ tệp tạm)
   form chỉ gửi nội dung kèm mã tệp tạm (UploadIdsSchema). Tệp tạm chỉ người tải gắn, xóa được; gắn rồi thì thành tệp thật; quá 10 phút không dùng tới thì máy chủ tự xóa.
   Làm như Quản lí công việc. Frontend và backend cùng theo file này. */
import { z } from 'zod';

/* ---------- Đường dẫn (phần sau /api) ---------- */

export const UPLOAD_ENDPOINTS = {
  /** POST multipart (một tệp ở trường UPLOAD_FORM_PARTS.file) → TempUpload. Lưu ngay, không chờ 10 giây (giao diện chờ ở thứ chứa tệp).
      Chỉ kiểm có tệp (422) và không quá UPLOAD_FILE_MAX_MB (413); đuôi tệp, cỡ theo câu hỏi, file mẫu đúng loại thì kiểm lúc gắn */
  uploads: '/uploads',
  /** DELETE → 204: bỏ tệp tạm của mình (gỡ tệp, Bỏ thay đổi). Không có, của người khác, đã gắn: vẫn 204 (không lộ tệp của người khác) */
  upload: '/uploads/:uploadId',
} as const;

/** Trường multipart của POST /uploads. */
export const UPLOAD_FORM_PARTS = { file: 'file' } as const;

/** Tệp tạm lớn nhất (MB): bằng mức chặn chung khi nộp, sửa đơn (cỡ theo từng câu hỏi kiểm lúc gắn). */
export const UPLOAD_FILE_MAX_MB = 200;

/** Tệp tạm (và kết quả máy đọc của tệp) không ai dùng tới thì máy chủ xóa sau chừng này (mili giây), tính theo giờ máy chủ từ lần dùng cuối: tải lên, đo, đọc khung, gửi form. */
export const TEMP_UPLOAD_TTL_MS = 10 * 60 * 1000;

/**
 * Đường dẫn API bỏ một tệp tạm.
 * @param uploadId  mã tệp tạm
 * @returns         vd '/uploads/3f2c…'
 */
export function uploadPath(uploadId: string): string {
  return UPLOAD_ENDPOINTS.upload.replace(':uploadId', encodeURIComponent(uploadId));
}

/* ---------- Schema ---------- */

/** POST /uploads: tệp tạm vừa lưu. */
export const TempUploadSchema = z.object({
  /** mã tệp tạm, gửi kèm form */
  id: z.string(),
  name: z.string(),
  /** số byte */
  size: z.number().int().min(0),
});
export type TempUpload = z.infer<typeof TempUploadSchema>;

/** Mã tệp tạm (POST /uploads) theo id tạm của tệp mới (id do trình duyệt đặt). Không có tệp mới: {}. */
export const UploadIdsSchema = z.record(z.string(), z.string().min(1)).default({});

/* ---------- Câu thông báo ---------- */

export const UPLOAD_MESSAGES = {
  /** Gọi API khi chưa đăng nhập */
  401: 'Bạn chưa đăng nhập.',
  /** POST /uploads không có tệp (422) */
  fileRequired: 'Chọn tệp để tải lên.',
  /** Gắn tệp tạm không có, của người khác, đã gắn hoặc quá hạn đã xóa (422) */
  gone: 'Tệp tải lên đã hết hạn. Chọn lại tệp rồi gửi lại.',
  /** Tải lên lỗi mạng (giao diện) */
  failed: 'Chưa tải được tệp lên. Kiểm tra kết nối mạng rồi thử lại.',
  /** Dòng tệp chưa tới lượt tải lên */
  waiting: 'Đang chờ',
  /** Dòng tệp đang tải lên */
  progress: (percent: number) => `Đang tải lên ${percent}%`,
} as const;
