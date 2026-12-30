/* Dòng bảng bấm được (mở trang chi tiết): một cách cho mọi bảng của app. */
import type { KeyboardEvent } from 'react';
import tableStyles from './table.module.css';

/**
 * Thuộc tính cho <tr> bấm được: bấm chuột, hoặc chọn dòng bằng Tab rồi nhấn Enter, đều mở.
 * Enter trên nút nằm trong dòng (vd nút Sửa) thì để nút đó xử lí, không mở dòng.
 * @param onOpen     mở trang chi tiết của dòng
 * @param className  lớp thêm cho dòng (vd lớp nháy, dòng phiên bản khác); bỏ trống nếu không có
 * @returns          className, tabIndex, onClick, onKeyDown để rải vào <tr>
 */
export function rowLinkProps(onOpen: () => void, className?: string) {
  return {
    className: className ? `${tableStyles.rowLink} ${className}` : tableStyles.rowLink,
    tabIndex: 0,
    onClick: onOpen,
    onKeyDown: (event: KeyboardEvent<HTMLTableRowElement>) => {
      if (event.target !== event.currentTarget || event.key !== 'Enter') return;
      event.preventDefault();
      onOpen();
    },
  };
}
