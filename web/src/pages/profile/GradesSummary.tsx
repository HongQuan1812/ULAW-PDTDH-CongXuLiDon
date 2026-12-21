/* Thẻ Điểm ở lưới thẻ của trang thông tin: GPA tích lũy tới hiện tại do trường tính (thang 4 chữ lớn, thang 10 bên dưới),
   tổng bên phải tên là số tín chỉ tích lũy.
   Tổng và phần thân cùng dùng một lần tải điểm (useGradesOf), cùng lần tải với trang Điểm.
   Dùng ở trang của mình và trang xem người khác (userId). */
import { markLabel } from '@ulaw/shared';
import { useGradesOf } from '../../api/grades';
import styles from './ProfilePage.module.css';

/**
 * Tổng bên phải tên thẻ.
 * @param userId  id người đang xem; bỏ trống = của mình
 * @returns       "N tín chỉ"; chưa tải xong, lỗi, chưa có GPA hoặc trường không ghi số tín chỉ thì để trống
 */
export function GradesSummaryTotal({ userId }: { userId?: string }) {
  const credits = useGradesOf(userId).data?.overall?.credits;
  return credits === null || credits === undefined ? null : <>{credits} tín chỉ</>;
}

/**
 * Phần thân thẻ: GPA tích lũy thang 4 chữ lớn, dưới là thang 10.
 * @param userId  id người đang xem; bỏ trống = của mình
 * @returns       khối GPA; đang tải / lỗi / chưa có GPA thì một câu
 */
export function GradesSummaryBody({ userId }: { userId?: string }) {
  const { data, isPending, isError } = useGradesOf(userId);
  const overall = data?.overall;

  // chưa có GPA: một câu, lỗi thì đỏ
  if (!overall || overall.gpa4 === null) {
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
        <b>{markLabel(overall.gpa4)}</b> / 4
      </span>
      {overall.gpa10 !== null && <span className={styles.gpaSub}>{markLabel(overall.gpa10)} / 10</span>}
    </span>
  );
}
