/* Xem Word (.docx): dựng trang bằng docx-preview (tải khi cần). File .doc cũ không xem được.
   Bản xem là gần đúng: font thay thế nếu máy không có, ngắt trang chỉ theo ngắt trang đặt sẵn trong file.
   Khung hẹp hơn trang (điện thoại): thu nhỏ trang cho vừa bề ngang, như PDF; nhân thêm cỡ xem (biến CSS --zoom của khung, nút − 100% +).
   Đoạn trích: bôi đen chữ để trích, tô trên chữ; Word không chia trang chắc chắn nên đoạn trích luôn ở trang 1, đếm lần xuất hiện trên cả tệp. */
import { useEffect, useRef, useState } from 'react';
import { drawTextHits, type CiteHits } from './citeHits';
import { textPickOf, useSelectionPick, type PickProps } from './citePick';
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
 * @param blob      nội dung tệp .docx
 * @param citeHits  đoạn trích tô trên chữ; không có: không tô
 * @param pick      chế độ trích: bôi đen để chọn; không có: không chọn
 * @returns         các trang Word; đang mở thì có chữ chờ; hỏng thì có câu báo
 */
export function WordView({ blob, citeHits, pick }: { blob: Blob; citeHits?: CiteHits; pick?: PickProps }) {
  const pagesRef = useRef<HTMLDivElement>(null);
  const hitLayerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  useSelectionPick(
    pagesRef,
    pick && ((range) => textPickOf(range, [...(pagesRef.current?.querySelectorAll<HTMLElement>('section.docx') ?? [])], pagesRef.current ?? undefined)),
    pick?.onPick,
  );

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

  // Tô đoạn trích trên chữ (tìm trên cả tệp); đổi cỡ khung (thu nhỏ trang) thì vẽ lại
  useEffect(() => {
    const pagesBox = pagesRef.current;
    const layer = hitLayerRef.current;
    if (status !== 'ready' || !pagesBox || !layer) return;
    const shownHits: CiteHits = citeHits ?? { hits: [], currentId: null };
    const draw = () =>
      drawTextHits(layer, () => pagesBox, shownHits, {
        hit: styles.hit!,
        current: styles.hitCurrent!,
        shape: styles.hitShape!,
        shapeFill: styles.hitShapeFill!,
        shapeEdge: styles.hitShapeEdge!,
      });
    draw();
    const resizeObserver = new ResizeObserver(draw);
    resizeObserver.observe(pagesBox);
    return () => resizeObserver.disconnect();
  }, [citeHits, status]);

  return (
    <>
      {status === 'loading' && <PreviewMessage>Đang mở file Word…</PreviewMessage>}
      {status === 'error' && <PreviewMessage title="Không xem trước được file này">Tải file về máy để mở bằng Word.</PreviewMessage>}
      <div className={styles.hitFrame} hidden={status !== 'ready'}>
        <div ref={pagesRef} className={styles.word} />
        <div ref={hitLayerRef} className={styles.hitLayer} />
      </div>
    </>
  );
}
