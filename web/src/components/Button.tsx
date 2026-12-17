/* Nút bấm dùng chung. */
import type { ComponentProps, ReactNode } from 'react';
import styles from './Button.module.css';

type ButtonVariant = 'default' | 'primary' | 'ghost' | 'danger';

/** Mọi thuộc tính của thẻ <button> (kể cả ref) và kiểu nút. */
interface ButtonProps extends ComponentProps<'button'> {
  /** Kiểu nút: 'default' viền mảnh · 'primary' nền xanh (việc chính) · 'ghost' không viền (việc phụ) · 'danger' chữ đỏ (việc xóa) */
  variant?: ButtonVariant;
}

/**
 * Nút bấm bo tròn.
 * @param variant  kiểu nút, mặc định 'default'
 * @param type     mặc định 'button' để không vô tình gửi form; nút gửi form truyền type="submit"
 * @returns        thẻ <button>
 */
export function Button({ variant = 'default', type = 'button', className, ...rest }: ButtonProps) {
  const classes = [styles.btn, variant === 'default' ? '' : styles[variant], className].filter(Boolean).join(' ');
  return <button type={type} className={classes} {...rest} />;
}

/**
 * Chữ của nút có icon.
 * @param narrowHidden  điện thoại (dưới 620 px) chỉ còn icon; nút cần aria-label
 * @param children      chữ
 * @returns             thẻ <span>
 */
export function ButtonLabel({ narrowHidden = false, children }: { narrowHidden?: boolean; children: ReactNode }) {
  return <span className={narrowHidden ? styles.narrowHidden : undefined}>{children}</span>;
}

/**
 * Icon + của nút tạo mới (vd "Nộp đơn mới", "Tạo loại đơn", "Tạo tài khoản"); đi cùng ButtonLabel narrowHidden để điện thoại chỉ còn dấu +.
 * @returns  thẻ <svg>
 */
export function AddIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

/**
 * Icon thùng rác của nút, mục menu Xóa (vd "Xóa đơn", "Xóa loại đơn", Xóa khối ở trình soạn chữ).
 * @param size  cỡ icon (px), mặc định 16
 * @returns     thẻ <svg>
 */
export function DeleteIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
    </svg>
  );
}
