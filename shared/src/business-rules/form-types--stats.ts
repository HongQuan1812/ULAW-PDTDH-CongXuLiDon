/* Phiên bản đại diện cho cả loại đơn: dòng của bảng Quản lí loại đơn, tên và màu ở các biểu đồ "Theo loại đơn". */
import type { FormTypeStatus } from '../aux-schema/form-types--statuses';

/**
 * Phiên bản chính của một loại đơn: phiên bản đang mở (còn nhận đơn); không có thì phiên bản mới nhất.
 * @param versions  mọi phiên bản của loại đơn, ít nhất một, thứ tự nào cũng được
 * @returns         phiên bản chính (đúng phần tử trong danh sách)
 */
export function mainVersionOf<Version extends { version: number; status: FormTypeStatus }>(versions: readonly Version[]): Version {
  return versions.find((version) => version.status === 'open') ?? versions.reduce((newest, version) => (version.version > newest.version ? version : newest));
}
