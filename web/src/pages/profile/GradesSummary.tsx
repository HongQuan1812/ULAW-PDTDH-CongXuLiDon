/* Thẻ Điểm ở lưới thẻ của trang thông tin: GPA tích lũy tới hiện tại do trường tính, chữ lớn, theo thang đang chọn
   (nút Thang 4 / Thang 10 ở góc phải trên thẻ: GpaScaleSwitch, dùng chung lựa chọn với trang Điểm); dưới là số tín chỉ tích lũy.
   Phần thân dùng cùng lần tải điểm với trang Điểm (useGradesOf). Dùng ở trang của mình và trang xem người khác (userId). */
import { markLabel } from '@ulaw/shared';
import { useGradesOf } from '../../api/grades';
import { useGpaScale } from './GpaScale';
import styles from './ProfilePage.module.css';

/**
 * Phần thân thẻ: GPA tích lũy theo thang đang chọn, chữ lớn; dưới là số tín chỉ tích lũy.
 * @param userId  id người đang xem; bỏ trống = của mình
 * @returns       khối GPA; đang tải / lỗi / chưa có GPA thì một câu
 */
export function GradesSummaryBody({ userId }: { userId?: string }) {
  const { data, isPending, isError } = useGradesOf(userId);
  const [scale] = useGpaScale();
  const overall = data?.overall;
  const gpa = overall ? (scale === '10' ? overall.gpa10 : overall.gpa4) : null;

  // chưa có GPA: một câu, lỗi thì đỏ
  if (!overall || gpa === null) {
    const emptyText = isPending ? 'Đang tải…' : isError ? 'Không tải được điểm' : 'Chưa có điểm tích lũy';
    return (
      <span className={styles.todayList}>
        <span className={isError ? styles.galleryError : styles.galleryEmpty} role={isError ? 'alert' : undefined}>
          {emptyText}
        </span>
      </span>
    );
  }

  return (
    <span className={styles.gpaSummary}>
      <span className={styles.gpaLabel}>GPA tích lũy</span>
      <span className={styles.gpaMain}>
        <b>{markLabel(gpa)}</b> / {scale}
      </span>
      {overall.credits !== null && <span className={styles.gpaSub}>{overall.credits} tín chỉ tích lũy</span>}
    </span>
  );
}
