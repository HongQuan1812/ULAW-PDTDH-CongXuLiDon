/* Ô nhập giờ luôn hiện dạng 24 giờ HH:mm, mọi máy như nhau (không như <input type="time">: có máy hiện SA / CH, AM / PM bị cắt chữ, Safari trên Mac không có bảng chọn giờ).
   Gõ tay được (tự chèn ":"), hoặc bấm biểu tượng đồng hồ để chọn trên bảng tự vẽ: cột giờ 00–23 và cột phút 00–59, mỗi cột trượt riêng.
   Chép từ Quản lý công việc (components/TimeInput.tsx); bấm ra ngoài thì đóng bằng useCloseOnOutsidePress như các popup khác.
   Bấm giờ thì giữ phút đang có, bấm phút thì giữ giờ đang có rồi đóng bảng. Giờ gõ dở hoặc sai thì chưa đổi giá trị; rời ô thì hiện lại giờ đang có. */
import { useEffect, useRef, useState, type FocusEvent, type InputHTMLAttributes } from 'react';
import { useCloseOnOutsidePress } from '../lib/useCloseOnOutsidePress';
import dateStyles from './DateInput.module.css';
import styles from './TimeInput.module.css';

/** Các số hai chữ số từ 0 tới count − 1, vd '00', '01', … */
const twoDigits = (count: number) => Array.from({ length: count }, (_, index) => String(index).padStart(2, '0'));

/** Cột giờ, cột phút. */
const HOURS = twoDigits(24);
const MINUTES = twoDigits(60);

/**
 * Chữ đang gõ thành dạng HH:mm: chỉ giữ chữ số (tối đa 4), tự chèn ":" sau hai số đầu.
 * @param inputText  chữ trong ô
 * @returns          vd '9' → '9', '093' → '09:3', '0930' → '09:30'
 */
export function maskTimeInput(inputText: string): string {
  const digits = inputText.replace(/\D/g, '').slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
}

/**
 * Giờ hợp lệ.
 * @param text  vd '09:30'
 * @returns     true nếu đúng HH:mm, giờ 00–23, phút 00–59
 */
export function isTimeText(text: string): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(text);
  return !!match && Number(match[1]) < 24 && Number(match[2]) < 60;
}

interface TimeInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  /** giờ 'HH:mm' */
  value: string;
  onValueChange: (nextValue: string) => void;
}

/**
 * Ô nhập giờ.
 * @param props  value 'HH:mm', onValueChange; các thuộc tính khác chuyển cho <input>
 * @returns      ô nhập, nút đồng hồ, bảng chọn giờ
 */
export function TimeInput({ value, onValueChange, disabled, onBlur, ...inputProps }: TimeInputProps) {
  const [typedText, setTypedText] = useState(value);
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const [hour = '', minute = ''] = isTimeText(value) ? value.split(':') : [];

  // Đang mở: bấm ra ngoài ô thì đóng (Safari không đưa con trỏ vào nút khi bấm, nên không dựa vào rời ô)
  useCloseOnOutsidePress(open, [wrapRef], () => setOpen(false));

  // Giá trị đổi từ bên ngoài (chọn trên bảng…) thì hiện lại cho khớp
  useEffect(() => setTypedText(value), [value]);

  // Mở bảng: ô nằm trong khung cuộn (vd khung Cấu hình thời gian) mà bảng bị che thì cuộn khung vừa đủ để thấy hết bảng;
  // mỗi cột cuộn tới số đang chọn, đặt giữa cột
  useEffect(() => {
    if (!open || !panelRef.current) return;
    panelRef.current.scrollIntoView({ block: 'nearest' });
    for (const column of panelRef.current.querySelectorAll<HTMLElement>('[role="listbox"]')) {
      const selected = column.querySelector<HTMLElement>('[aria-selected="true"]');
      if (selected) column.scrollTop = selected.offsetTop - column.clientHeight / 2 + selected.clientHeight / 2;
    }
  }, [open]);

  /**
   * Gõ: hiện chữ đã chuẩn, đủ giờ hợp lệ thì đổi giá trị.
   * @param inputText  chữ trong ô
   */
  const changeTypedText = (inputText: string) => {
    const maskedText = maskTimeInput(inputText);
    setTypedText(maskedText);
    if (isTimeText(maskedText)) onValueChange(maskedText);
  };

  /**
   * Chọn giờ hoặc phút trên bảng: phần còn lại giữ như đang có (chưa có: 00); chọn phút thì đóng bảng.
   * @param part    'hour' | 'minute'
   * @param digits  số đã chọn, vd '09'
   */
  const pick = (part: 'hour' | 'minute', digits: string) => {
    onValueChange(part === 'hour' ? `${digits}:${minute || '00'}` : `${hour || '00'}:${digits}`);
    if (part === 'minute') setOpen(false);
  };

  /**
   * Rời cả ô (ô nhập, nút, bảng) bằng bàn phím: đóng bảng, giờ gõ dở thì hiện lại giờ đang có.
   * @param event  sự kiện rời
   */
  const leave = (event: FocusEvent<HTMLSpanElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setOpen(false);
    setTypedText(value);
  };

  /**
   * Một cột số trượt riêng.
   * @param part     'hour' | 'minute'
   * @param numbers  các số của cột
   * @param current  số đang chọn
   * @returns        cột
   */
  const column = (part: 'hour' | 'minute', numbers: readonly string[], current: string) => (
    <div className={styles.column} role="listbox" aria-label={part === 'hour' ? 'Giờ' : 'Phút'}>
      {numbers.map((digits) => (
        <button
          key={digits}
          type="button"
          role="option"
          aria-selected={digits === current}
          className={styles.cell}
          // giữ con trỏ trong ô khi bấm chọn
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => pick(part, digits)}
        >
          {digits}
        </button>
      ))}
    </div>
  );

  return (
    <span
      ref={wrapRef}
      className={dateStyles.wrap}
      onBlur={leave}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.preventDefault();
          setOpen(false);
        }
      }}
    >
      <input
        {...inputProps}
        disabled={disabled}
        inputMode="numeric"
        placeholder="hh:mm"
        autoComplete="off"
        value={typedText}
        onChange={(event) => changeTypedText(event.target.value)}
        onBlur={onBlur}
      />
      <button
        type="button"
        className={dateStyles.calendarButton}
        aria-label="Chọn giờ"
        title="Chọn giờ"
        aria-expanded={open}
        disabled={disabled}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setOpen(!open)}
      >
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      </button>
      {open && (
        <div ref={panelRef} className={styles.panel}>
          {column('hour', HOURS, hour)}
          {column('minute', MINUTES, minute)}
        </div>
      )}
    </span>
  );
}
