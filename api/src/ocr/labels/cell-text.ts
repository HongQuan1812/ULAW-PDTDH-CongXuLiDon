/* Nhìn chữ của một ô đoán nó là giá trị hay tên cột, để tìm header. Chỉ dùng các tên cột thường gặp để nhận ra hàng header, không dùng để sửa chữ đọc sai. */

/** Giá trị: số, mã môn, điểm chữ, kết quả. */
const NUMBER = /^\d{1,3}([.,]\d{1,3})?$/;
const CODE = /^(?=(.*\d){3})[A-Z\d][A-Z\d.\-_]{3,}$/;
const GRADE = /^([A-DF][+-]?|[MPR])$/;
const RESULT = /^(mien|dat|dau|vang|hong|\d+[.,]\d+ ?- ?\d+[.,]\d+)$/;
/** Chữ hay gặp ở đầu tên cột. */
export const COLUMN_NAME = /^(so )?(stt|tt|ma|ten|mon|hoc phan|tin|tc|stc|dvht|diem|thang|he|chu|so|ket qua|ghi chu|xep loai|danh gia|lt|th|hp|phan|chi|lan|dtk|d\.|no|code|credit|grade|subject|course)\b/;
/** Số có thể là tên cột ("10", "4" dưới "Điểm"). */
export const SCALE = /^(10|0?4|100)$/;

/**
 * Bỏ dấu, chữ thường, chỉ giữ chữ số và vài dấu.
 * @param text  chữ gốc
 * @returns     chữ đã gọn
 */
export const plainOf = (text: string) => text.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9.,+\- ]/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Chữ trông như giá trị: số, mã môn, điểm chữ, kết quả.
 * @param text  chữ gốc
 * @returns     true: giống giá trị
 */
export const looksLikeValue = (text: string) => {
  const trimmed = text.trim().replace(/[.*]+$/, '');
  return NUMBER.test(trimmed) || CODE.test(trimmed) || GRADE.test(trimmed) || RESULT.test(plainOf(trimmed));
};
