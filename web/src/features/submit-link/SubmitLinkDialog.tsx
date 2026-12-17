/* Hộp "Link nộp đơn" của trình soạn loại đơn (như link Google Form), mở từ menu ⋯ ở đầu trình soạn: link nộp đơn và nút Sao chép.
   Link cố định theo mã loại đơn: <trang web>/#/nop-don/<mã>. Người nộp đơn bấm link thì vào thẳng trang soạn đơn
   (chưa đăng nhập thì đăng nhập, lần đầu thì bổ sung thông tin, xong quay lại đúng trang đó).
   Link chỉ nộp được khi loại đơn có phiên bản Đang mở; đóng phiên bản là link thôi nhận đơn, không cần tắt link riêng. */
import { useRef } from 'react';
import type { FormTypeVersion } from '@ulaw/shared';
import { submitLinkUrl } from '../../app/paths';
import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { useToast } from '../../components/Toast';
import { copyText } from '../../lib/copyText';
import styles from './SubmitLinkDialog.module.css';

/** Chữ trên mục mở hộp và tiêu đề hộp. */
export const SUBMIT_LINK_TITLE = 'Link nộp đơn';

/** Biểu tượng mắt xích của mục "Link nộp đơn". */
export const SUBMIT_LINK_ICON = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
  </svg>
);

/**
 * Hộp Link nộp đơn của một loại đơn đã lưu.
 * @param open        đang mở hay không
 * @param onClose     gọi khi đóng hộp
 * @param formTypeId  mã loại đơn
 * @param versions    các phiên bản đã lưu (để biết có phiên bản Đang mở không)
 * @returns           hộp Link nộp đơn
 */
export function SubmitLinkDialog({
  open,
  onClose,
  formTypeId,
  versions,
}: {
  open: boolean;
  onClose: () => void;
  formTypeId: string;
  versions: readonly FormTypeVersion[];
}) {
  const toast = useToast();
  const urlRef = useRef<HTMLSpanElement>(null);
  const url = submitLinkUrl(formTypeId);
  const openVersion = versions.find((version) => version.status === 'open');

  /** Sao chép link; trình duyệt không cho thì bôi đen link để tự chép. */
  const copy = async () => {
    if (await copyText(url, urlRef.current)) toast('Đã sao chép link nộp đơn.', 'success');
    else toast('Trình duyệt không cho sao chép. Link đã được bôi đen, bấm Ctrl+C để chép.', 'error');
  };

  return (
    <Modal open={open} onClose={onClose} title={SUBMIT_LINK_TITLE} showCloseButton className={styles.dialog}>
      <p className={styles.hint}>
        Gửi link này cho người nộp đơn. Bấm vào là mở thẳng trang soạn đơn; chưa đăng nhập thì đăng nhập xong sẽ quay lại đúng trang này.
      </p>
      <div className={styles.urlRow}>
        <span ref={urlRef} className={styles.url} title={url}>
          {url}
        </span>
        <Button variant="primary" onClick={copy}>
          Sao chép
        </Button>
      </div>
      {openVersion ? (
        <p className={`${styles.status} ${styles.good}`}>Đang nhận đơn theo phiên bản {openVersion.version}. Đóng phiên bản thì link thôi nhận đơn.</p>
      ) : (
        <p className={`${styles.status} ${styles.bad}`}>
          Chưa có phiên bản Đang mở nên link chưa nộp được đơn. Lưu một phiên bản ở trạng thái Đang mở để bắt đầu nhận đơn.
        </p>
      )}
    </Modal>
  );
}
