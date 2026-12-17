/* Xem Word (.docx): dựng trang bằng docx-preview (tải khi cần). File .doc cũ không xem được.
   Bản xem là gần đúng: font thay thế nếu máy không có, ngắt trang chỉ theo ngắt trang đặt sẵn trong file.
   Khung hẹp hơn trang (điện thoại): thu nhỏ trang cho vừa bề ngang, như PDF; nhân thêm cỡ xem (biến CSS --zoom của khung, nút − 100% +). */
import { useEffect, useRef, useState } from 'react';
import { PreviewMessage } from './PreviewMessage';
import styles from './FilePreview.module.css';

/**
 * Thu nhỏ các trang cho vừa bề ngang khung (không phóng to quá cỡ thật), rồi nhân với cỡ xem (--zoom).
 * Chỉ đo lại khi bề ngang khung đổi: đổi cỡ xem (khung cao / thấp đi) thì CSS tự nhân, không phải đo.
 * @param pagesBox   khung chứa các trang
 * @param lastWidth  bề ngang khung lần đo trước (px), cập nhật sau khi đo
 */
function fitPages(pagesBox: HTMLElement, lastWidth: { current: number }) {
  const wrapper = pagesBox.querySelector<HTMLElement>('.docx-wrapper');
  const page = wrapper?.querySelector<HTMLElement>('section.docx');
  if (!wrapper || !page || pagesBox.clientWidth === lastWidth.current) return;
  lastWidth.current = pagesBox.clientWidth;
  wrapper.style.zoom = '1';
  wrapper.style.zoom = `calc(${Math.min(1, pagesBox.clientWidth / page.offsetWidth)} * var(--zoom, 1))`;
}

/**
 * @param blob  nội dung tệp .docx
 * @returns     các trang Word; đang mở thì có chữ chờ; hỏng thì có câu báo
 */
export function WordView({ blob }: { blob: Blob }) {
  const pagesRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;
    const pagesBox = pagesRef.current;
    let resizeObserver: ResizeObserver | null = null;

    /** Dựng các trang vào khung, thu cho vừa bề ngang; hỏng thì báo lỗi. */
    async function render() {
      try {
        const { renderAsync } = await import('docx-preview');
        if (cancelled || !pagesBox) return;
        await renderAsync(await blob.arrayBuffer(), pagesBox, undefined, {
          inWrapper: true,
          breakPages: true,
          renderHeaders: true,
          renderFooters: true,
          useBase64URL: true,
        });
        if (cancelled) return;
        setStatus('ready');
        const lastWidth = { current: -1 };
        resizeObserver = new ResizeObserver(() => fitPages(pagesBox, lastWidth));
        resizeObserver.observe(pagesBox);
      } catch {
        if (!cancelled) setStatus('error');
      }
    }
    void render();

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      pagesBox?.replaceChildren();
    };
  }, [blob]);

  return (
    <>
      {status === 'loading' && <PreviewMessage>Đang mở file Word…</PreviewMessage>}
      {status === 'error' && <PreviewMessage title="Không xem trước được file này">Tải file về máy để mở bằng Word.</PreviewMessage>}
      <div ref={pagesRef} className={styles.word} hidden={status !== 'ready'} />
    </>
  );
}
