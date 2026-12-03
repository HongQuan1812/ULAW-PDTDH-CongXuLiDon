/* Ô tìm kiếm chung (thanh công cụ của bảng, hộp chọn loại đơn): kính lúp bên trái, có chữ thì hiện nút × để xóa.
   Nút × là nút của app, cùng kiểu nút × bỏ dòng ở bảng Sắp xếp / Lọc; nút × mặc định của trình duyệt bị ẩn. */
import { useRef, type InputHTMLAttributes } from 'react';
import { SearchIcon } from './icons';
import styles from './table.module.css';

interface SearchFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  value: string;
  /** Nhận chữ mới trong ô (gõ, hoặc '' khi bấm nút ×) */
  onValueChange: (value: string) => void;
}

/**
 * Ô tìm kiếm có nút × xóa chữ.
 * @param props  value, onValueChange và các thuộc tính khác của <input> (placeholder, aria-label, onKeyDown…)
 * @returns      ô tìm kiếm; bấm × thì xóa chữ và đưa con trỏ về ô
 */
export function SearchField({ value, onValueChange, ...inputProps }: SearchFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className={styles.search}>
      <SearchIcon />
      <input {...inputProps} ref={inputRef} type="search" value={value} onChange={(event) => onValueChange(event.target.value)} />
      {value && (
        <button
          type="button"
          className={`${styles.iconButton} ${styles.removeButton} ${styles.searchClear}`}
          aria-label="Xóa chữ tìm kiếm"
          onClick={() => {
            onValueChange('');
            inputRef.current?.focus();
          }}
        >
          ×
        </button>
      )}
    </div>
  );
}
