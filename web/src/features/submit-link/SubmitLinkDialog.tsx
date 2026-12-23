/* Hộp "Link nộp đơn" của trình soạn loại đơn (như link Google Form; chép cách làm link mời nhóm của app Quản lý công việc), mở từ menu ⋯.
   Hàng trên: chọn hạn (1 ngày, 7 ngày, 30 ngày, Không hết hạn), Tạo link (có link thì Tạo link mới, link cũ thôi dùng; Tắt link).
   Có link thì dưới là link, Sao chép, hạn. Tạo, tắt lưu ngay.
   Mã trong link ngẫu nhiên: <trang web>/#/link-nop-don/<mã>. Người nộp đơn bấm link thì vào thẳng trang soạn đơn
   (chưa đăng nhập thì đăng nhập, lần đầu thì bổ sung thông tin, xong quay lại đúng link đó).
   Link chỉ nộp được khi loại đơn có phiên bản Đang mở; đóng phiên bản là link thôi nhận đơn. */
import { useRef, useState } from 'react';
import { SUBMIT_LINK_DURATIONS, SUBMIT_LINK_DURATION_LABEL, SUBMIT_LINK_MESSAGES, formatDateTime, type FormTypeVersion, type SubmitLinkDuration } from '@ulaw/shared';
import { useCreateSubmitLink, useDeleteSubmitLink, useFormTypeSubmitLink } from '../../api/submit-links';
import { submitLinkUrl } from '../../app/paths';
import { Button } from '../../components/Button';
import { LoadError, loadErrorMessage } from '../../components/LoadError';
import { Modal } from '../../components/Modal';
import { Segmented } from '../../components/Segmented';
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

const DURATION_OPTIONS = SUBMIT_LINK_DURATIONS.map((duration) => [duration, SUBMIT_LINK_DURATION_LABEL[duration]] as const);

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
  const linkQuery = useFormTypeSubmitLink(formTypeId, open);
  const createLink = useCreateSubmitLink(formTypeId);
  const deleteLink = useDeleteSubmitLink(formTypeId);
  const [duration, setDuration] = useState<SubmitLinkDuration>('never');
  const urlRef = useRef<HTMLSpanElement>(null);
  const busy = createLink.isPending || deleteLink.isPending;
  const link = linkQuery.data?.link ?? null;
  const url = link ? submitLinkUrl(link.code) : '';
  const openVersion = versions.find((version) => version.status === 'open');

  /** Tạo link mới với hạn đang chọn; lỗi thì báo bằng toast đỏ. */
  const create = () =>
    createLink.mutate(duration, { onSuccess: () => toast(SUBMIT_LINK_MESSAGES.created, 'success'), onError: (error) => toast(error.message, 'error') });

  /** Tắt link; lỗi thì báo bằng toast đỏ. */
  const turnOff = () =>
    deleteLink.mutate(undefined, { onSuccess: () => toast(SUBMIT_LINK_MESSAGES.turnedOff, 'success'), onError: (error) => toast(error.message, 'error') });

  /** Sao chép link; trình duyệt không cho thì bôi đen link để tự chép. */
  const copy = async () => {
    if (await copyText(url, urlRef.current)) toast(SUBMIT_LINK_MESSAGES.copied, 'success');
    else toast(SUBMIT_LINK_MESSAGES.copyBlocked, 'error');
  };

  // Nội dung theo tình trạng: lỗi · đang tải · có link / chưa có link
  let body;
  if (linkQuery.isError) body = <LoadError message={loadErrorMessage(linkQuery) ?? ''} />;
  else if (linkQuery.isPending) body = <p className={styles.hint}>Đang tải…</p>;
  else
    body = (
      <>
        <div className={styles.createRow}>
          <Segmented fill name={`submit-link-duration-${formTypeId}`} label="Hạn của link" options={DURATION_OPTIONS} value={duration} onChange={setDuration} />
          <div className={styles.actions}>
            <Button variant={link ? 'default' : 'primary'} disabled={busy} onClick={create}>
              {link ? 'Tạo link mới' : 'Tạo link'}
            </Button>
            {link && (
              <Button variant="danger" disabled={busy} onClick={turnOff}>
                Tắt link
              </Button>
            )}
          </div>
        </div>
        {link ? (
          <>
            <div className={styles.urlRow}>
              <span ref={urlRef} className={styles.url} title={url}>
                {url}
              </span>
              <Button variant="primary" onClick={copy}>
                Sao chép
              </Button>
            </div>
            <p className={styles.expiry}>{link.expiresAt ? `Hết hạn ${formatDateTime(link.expiresAt)}` : 'Không hết hạn'}</p>
          </>
        ) : (
          <p className={styles.expiry}>Chưa có link. Chọn hạn rồi bấm Tạo link.</p>
        )}
      </>
    );

  return (
    <Modal open={open} onClose={onClose} title={SUBMIT_LINK_TITLE} className={styles.dialog}>
      <p className={styles.hint}>
        Gửi link này cho người nộp đơn. Bấm vào là mở thẳng trang soạn đơn; chưa đăng nhập thì đăng nhập xong sẽ quay lại đúng trang này. Tạo link mới
        hoặc tắt link thì link cũ thôi dùng.
      </p>
      {body}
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
