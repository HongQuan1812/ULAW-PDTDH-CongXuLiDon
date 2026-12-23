/* Trang mở link nộp đơn: #/link-nop-don/<mã ngẫu nhiên>. Hỏi máy chủ loại đơn của link rồi thay bằng trang nộp đơn của loại đơn đó
   (thay trong lịch sử, bấm Back không quay lại trang này). Link hết hạn, bị tắt thì báo lỗi.
   Có nút "‹ Quay lại" như trang nộp đơn (mở thẳng link thì về trang chính của vai trò).
   Chưa đăng nhập thì AppLayout đưa sang Đăng nhập, xong quay lại đúng link này. */
import { Navigate, useParams } from 'react-router';
import { useOpenSubmitLink } from '../../api/submit-links';
import { newFormPath, type NewFormState } from '../../app/paths';
import { BackButton } from '../../components/BackButton';
import { LoadError, loadErrorMessage } from '../../components/LoadError';
import styles from './FormPage.module.css';
import { useLeavePage } from './useLeavePage';

/**
 * Trang mở link nộp đơn.
 * @returns  đang mở link / chuyển sang trang nộp đơn / câu báo lỗi
 */
export function SubmitLinkPage() {
  const { code = '' } = useParams();
  const linkQuery = useOpenSubmitLink(code);
  const { backLabel, goBack } = useLeavePage();

  if (linkQuery.data) return <Navigate to={newFormPath(linkQuery.data.formTypeId)} replace state={{ openedInApp: true } satisfies NewFormState} />;
  return (
    <div className={styles.page}>
      <BackButton label={backLabel} onClick={goBack} />
      {linkQuery.isPending ? (
        <p className={styles.muted}>Đang mở link nộp đơn…</p>
      ) : (
        <section className={styles.errorCard}>
          <LoadError message={loadErrorMessage(linkQuery) ?? ''} />
        </section>
      )}
    </div>
  );
}
