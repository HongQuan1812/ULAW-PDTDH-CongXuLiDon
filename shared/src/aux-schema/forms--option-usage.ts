/* Số chỗ đã dùng của các lựa chọn có giới hạn số lượng (câu Chọn một / Chọn nhiều / Danh sách thả xuống, cột Chọn của bảng).
   Máy chủ đếm từ các đơn khác cùng phiên bản loại đơn, gửi kèm loại đơn (nộp mới) và lá đơn (sửa đơn),
   để trang nộp đơn khóa lựa chọn đã đủ. Cách đếm ở business-rules/forms--option-limits.ts. */
import { z } from 'zod';

/** Số chỗ đã dùng: theo khóa câu hỏi / cột (optionSlotKey) → theo khóa đếm (optionCountKey: chữ lựa chọn, kèm giá trị các cột kết hợp nếu có) → số chỗ.
    Chỉ có các lựa chọn có giới hạn. */
export const OptionUsageSchema = z.record(z.string(), z.record(z.string(), z.number().int().nonnegative()));
export type OptionUsage = z.infer<typeof OptionUsageSchema>;
