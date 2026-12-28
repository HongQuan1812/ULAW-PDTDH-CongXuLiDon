/* Luật theo trạng thái lá đơn: trạng thái nào thì sửa được, tiếp nhận được, chuyển giao được, ra quyết định được, xóa được. */
import type { FormStatus } from '../aux-schema/forms--statuses';

/** Người nộp sửa được đơn. */
export const EDITABLE: readonly FormStatus[] = ['nop', 'bs', 'bsg'];
/** Nộp xong, chưa ai tiếp nhận lần nào: người nộp xóa được đơn. */
export const UNRECEIVED: readonly FormStatus[] = ['nop'];
/** Phòng Đào tạo bấm được "Tiếp nhận". */
export const RECEIVABLE: readonly FormStatus[] = ['nop', 'bsg'];
/** Chuyển giao được: đã tiếp nhận, chưa có kết quả. */
export const TRANSFERABLE: readonly FormStatus[] = ['xet', 'bs', 'bsg'];
/** Cán bộ bấm được Yêu cầu bổ sung / Duyệt / Từ chối. */
export const DECIDABLE: readonly FormStatus[] = ['xet'];
/** Đã có kết quả, coi như xong: xóa được đơn; loại đơn chỉ còn đơn ở các trạng thái này thì xóa được loại đơn. */
export const FINISHED: readonly FormStatus[] = ['duyet', 'tc'];

/**
 * Đơn ở trạng thái này người nộp còn sửa được không.
 * @param status  trạng thái lá đơn
 * @returns       true nếu status thuộc EDITABLE
 */
export function isEditable(status: FormStatus): boolean {
  return EDITABLE.includes(status);
}

/**
 * Đơn ở trạng thái này có phải chưa được tiếp nhận lần nào không (Đã bổ sung thì đã qua một lần tiếp nhận).
 * @param status  trạng thái lá đơn
 * @returns       true nếu status thuộc UNRECEIVED
 */
export function isUnreceived(status: FormStatus): boolean {
  return UNRECEIVED.includes(status);
}

/**
 * Đơn ở trạng thái này Phòng Đào tạo bấm "Tiếp nhận" được không.
 * @param status  trạng thái lá đơn
 * @returns       true nếu status thuộc RECEIVABLE
 */
export function isReceivable(status: FormStatus): boolean {
  return RECEIVABLE.includes(status);
}

/**
 * Đơn ở trạng thái này chuyển giao cho người xử lí khác được không.
 * @param status  trạng thái lá đơn
 * @returns       true nếu status thuộc TRANSFERABLE
 */
export function isTransferable(status: FormStatus): boolean {
  return TRANSFERABLE.includes(status);
}

/**
 * Đơn ở trạng thái này ra quyết định (Yêu cầu bổ sung / Duyệt / Từ chối) được không.
 * @param status  trạng thái lá đơn
 * @returns       true nếu status thuộc DECIDABLE
 */
export function isDecidable(status: FormStatus): boolean {
  return DECIDABLE.includes(status);
}

/**
 * Đơn ở trạng thái này đã có kết quả (Đã duyệt / Từ chối) chưa.
 * @param status  trạng thái lá đơn
 * @returns       true nếu status thuộc FINISHED
 */
export function isFinished(status: FormStatus): boolean {
  return FINISHED.includes(status);
}
