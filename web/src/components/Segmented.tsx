/* Nút chọn một trong vài lựa chọn ngắn nằm liền nhau (chép từ app Quản lý công việc), vd kiểu xem Năm / Tháng / Tuần của Lịch học.
   fill: hết bề ngang, các nút chia đều.
   Là nhóm nút tròn (radio) để bàn phím, trình đọc màn hình dùng được. */
import styles from './Segmented.module.css';

/**
 * Nút chọn liền nhau.
 * @param name      tên nhóm nút tròn (riêng cho từng chỗ dùng)
 * @param label     tên cả nhóm cho trình đọc màn hình, vd "Nguồn giá trị: SĐT"
 * @param options   các lựa chọn [giá trị, chữ hiện]
 * @param value     giá trị đang chọn
 * @param onChange  gọi với giá trị mới
 * @param fill      hết bề ngang, các nút chia đều
 * @returns         nhóm nút
 */
export function Segmented<Value extends string>({
  name,
  label,
  options,
  value,
  onChange,
  fill = false,
}: {
  name: string;
  label: string;
  options: readonly (readonly [Value, string])[];
  value: Value;
  onChange: (nextValue: Value) => void;
  fill?: boolean;
}) {
  return (
    <div className={`${styles.seg} ${fill ? styles.fill : ''}`} role="radiogroup" aria-label={label}>
      {options.map(([optionValue, text]) => (
        <label key={optionValue}>
          <input type="radio" className="sr-only" name={name} value={optionValue} checked={optionValue === value} onChange={() => onChange(optionValue)} />
          {text}
        </label>
      ))}
    </div>
  );
}
