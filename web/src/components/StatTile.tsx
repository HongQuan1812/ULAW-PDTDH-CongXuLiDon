/* Thẻ số liệu nhỏ bấm được (chép từ app Quản lý công việc): tên + tổng, thanh chia đoạn theo từng phần, danh sách số từng phần.
   Dùng cho thẻ tháng của lịch năm (Lịch học). */
import styles from './StatTile.module.css';

/** Một phần của thẻ (chỉ phần có số > 0). */
export interface StatTilePart {
  key: string;
  label: string;
  color: string;
  count: number;
}

interface StatTileProps {
  name: string;
  /** chữ phụ nhỏ dưới tên, vd học kỳ ở thẻ tháng của lịch năm */
  nameNote?: string;
  /** chữ tổng bên phải tên, vd '12 buổi' */
  countText: string;
  parts: readonly StatTilePart[];
  /** chữ khi không có phần nào */
  empty: string;
  /** title của nút, vd 'Xem lịch tháng 9/2026' */
  title: string;
  onClick: () => void;
}

/**
 * Thẻ số liệu.
 * @param props  xem StatTileProps
 * @returns      <button>
 */
export function StatTile({ name, nameNote, countText, parts, empty, title, onClick }: StatTileProps) {
  const zero = !parts.length;
  return (
    <button type="button" className={`${styles.tile} ${zero ? styles.zero : ''}`} title={title} onClick={onClick}>
      <span className={styles.head}>
        <b className={styles.name}>
          {name}
          {nameNote && <small className={styles.nameNote}>{nameNote}</small>}
        </b>
        <span>{countText}</span>
      </span>
      {zero ? (
        <>
          <span className={`${styles.bar} ${styles.emptyBar}`} aria-hidden="true" />
          <span className={styles.empty}>{empty}</span>
        </>
      ) : (
        <>
          <span className={styles.bar} aria-hidden="true">
            {parts.map((part) => (
              <i key={part.key} style={{ flex: part.count, background: part.color }} />
            ))}
          </span>
          <span className={styles.list}>
            {parts.map((part) => (
              <span key={part.key} className={styles.row}>
                <i className={styles.dot} style={{ background: part.color }} />
                <span>{part.label}</span>
                <b>{part.count}</b>
              </span>
            ))}
          </span>
        </>
      )}
    </button>
  );
}
