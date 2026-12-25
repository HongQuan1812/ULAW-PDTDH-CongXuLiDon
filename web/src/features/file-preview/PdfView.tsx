/* Xem PDF: dựng từng trang bằng pdf.js (tải khi cần), tối đa MAX_PAGES trang đầu.
   Mỗi trang có lớp chữ (TextLayer của pdf.js: chữ trong suốt nằm đúng chỗ) để bôi đen, chép chữ.
   Đoạn trích: trang có lớp chữ (isPdfTextPage, như máy chủ) là trang chữ, bôi đen để trích, tô trên chữ;
   trang không có chữ là trang scan, kéo khung để trích, khung vẽ trong lớp phủ của trang.
   Cỡ xem (nút − 100% +): trang, lớp chữ, khung đổi cỡ ngay theo biến CSS --zoom của khung; hình vẽ lại cho nét sau khi chốt nấc. */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { PDFPageProxy, RenderTask } from 'pdfjs-dist';
import { isPdfTextPage } from '@ulaw/shared';
import { dragBox, drawBoxMarks } from './boxPick';
import { drawTextHits, type CiteHits } from './citeHits';
import { textPickOf, useSelectionPick, type PickProps } from './citePick';
import { PreviewMessage } from './PreviewMessage';
import styles from './FilePreview.module.css';

/** Số trang tối đa dựng ra. */
const MAX_PAGES = 30;
/** Bề ngang tối đa của một trang (px trên màn hình). */
const MAX_PAGE_WIDTH = 900;
/** Số điểm ảnh tối đa của hình một trang (phóng to nhiều thì không vẽ nét hơn nữa, đỡ tốn bộ nhớ). */
const MAX_CANVAS_PIXELS = 16_000_000;
/** Thôi bấm đổi cỡ bao lâu thì vẽ lại hình (ms). */
const REDRAW_DELAY = 150;

/** Một trang đã dựng: trang của pdf.js, hình, cỡ lúc vừa khung, lần vẽ đang chạy, lớp phủ vẽ khung. */
interface ShownPage {
  page: PDFPageProxy;
  canvas: HTMLCanvasElement;
  scale: number;
  task: RenderTask | null;
  boxLayer: HTMLDivElement;
}

/**
 * Vẽ hình một trang theo cỡ xem, nét theo màn hình; đang vẽ dở lần trước thì hủy lần đó.
 * @param shown  trang đã dựng
 * @param zoom   cỡ xem
 * @returns      xong (kể cả bị hủy giữa chừng)
 */
async function drawPage(shown: ShownPage, zoom: number): Promise<void> {
  shown.task?.cancel();
  const base = shown.page.getViewport({ scale: 1 });
  const wanted = shown.scale * zoom * (window.devicePixelRatio || 1);
  const viewport = shown.page.getViewport({
    scale: Math.min(wanted, Math.sqrt(MAX_CANVAS_PIXELS / (base.width * base.height))),
  });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const task = shown.page.render({ canvas, viewport });
  shown.task = task;
  try {
    await task.promise;
  } catch (error) {
    if ((error as Error)?.name === 'RenderingCancelledException') return;
    throw error;
  }
  // Vẽ xong mới thay hình cũ, không chớp trắng
  shown.canvas.replaceWith(canvas);
  shown.canvas = canvas;
  shown.task = null;
}

/**
 * @param blob      nội dung PDF
 * @param zoom      cỡ xem (1 = vừa khung)
 * @param onMeta    báo thông tin phụ cho menu ⋯, vd "12 trang"
 * @param citeHits  đoạn trích tô trên trang; không có: không tô
 * @param pick      chế độ trích: bôi đen trên trang chữ, kéo khung trên trang scan; không có: không chọn
 * @returns         các trang PDF xếp dọc; đang mở thì có chữ chờ; hỏng thì có câu báo
 */
export function PdfView({ blob, zoom, onMeta, citeHits, pick }: { blob: Blob; zoom: number; onMeta: (metaText: string) => void; citeHits?: CiteHits; pick?: PickProps }) {
  const pagesRef = useRef<HTMLDivElement>(null);
  const shownPagesRef = useRef<ShownPage[]>([]);
  const hitLayerRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [shownNote, setShownNote] = useState('');
  const [renderedPages, setRenderedPages] = useState(0);
  // Khung đang kéo trên trang scan: trang, khung
  const [dragging, setDragging] = useState<{ page: number; box: [number, number, number, number] } | null>(null);

  const pageBoxes = () => [...(pagesRef.current?.children ?? [])] as HTMLElement[];
  useSelectionPick(pagesRef, pick && ((range) => textPickOf(range, pageBoxes())), pick?.onPick);

  useEffect(() => {
    let cancelled = false;
    const pagesBox = pagesRef.current;

    /** Mở PDF rồi dựng lần lượt từng trang (hình + lớp chữ + lớp phủ khung); dừng ngay khi đóng. */
    async function render() {
      try {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
        const pdfDocument = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
        if (cancelled || !pagesBox) return;
        setStatus('ready');
        onMeta(`${pdfDocument.numPages} trang`);

        const pageWidth = Math.min(pagesBox.clientWidth || MAX_PAGE_WIDTH, MAX_PAGE_WIDTH);
        const lastPage = Math.min(pdfDocument.numPages, MAX_PAGES);
        for (let pageNumber = 1; pageNumber <= lastPage; pageNumber++) {
          const page = await pdfDocument.getPage(pageNumber);
          const scale = pageWidth / page.getViewport({ scale: 1 }).width;
          const viewport = page.getViewport({ scale });

          // Trang: hình (canvas nét theo màn hình), lớp chữ, lớp phủ khung cùng cỡ; cỡ nhân với --zoom của khung
          const pageBox = document.createElement('div');
          pageBox.className = styles.pdfPage!;
          pageBox.style.width = `calc(${viewport.width}px * var(--zoom, 1))`;
          pageBox.style.height = `calc(${viewport.height}px * var(--zoom, 1))`;
          pageBox.style.setProperty('--total-scale-factor', `calc(${scale} * var(--zoom, 1))`);
          pageBox.setAttribute('aria-label', `Trang ${pageNumber}`);
          const textBox = document.createElement('div');
          textBox.className = styles.textLayer!;
          const boxLayer = document.createElement('div');
          boxLayer.className = styles.boxLayer!;
          const shown: ShownPage = { page, canvas: document.createElement('canvas'), scale, task: null, boxLayer };
          pageBox.append(shown.canvas, textBox, boxLayer);
          pagesBox.appendChild(pageBox);
          shownPagesRef.current.push(shown);
          await drawPage(shown, zoomRef.current);
          if (cancelled) return;

          // Trang chữ hay trang scan, theo cùng luật với máy chủ
          const textContent = await page.getTextContent();
          if (cancelled) return;
          const pageText = textContent.items.map((item) => ('str' in item ? item.str : '')).join(' ');
          pageBox.dataset.kind = isPdfTextPage(pageText) ? 'text' : 'scan';
          await new pdfjs.TextLayer({ textContentSource: textContent, container: textBox, viewport }).render();
          if (cancelled) return;
          setRenderedPages(pageNumber);
        }
        if (pdfDocument.numPages > lastPage) setShownNote(`Đang hiển thị ${lastPage} trang đầu trong ${pdfDocument.numPages} trang.`);
      } catch {
        if (!cancelled) setStatus('error');
      }
    }
    void render();

    return () => {
      cancelled = true;
      shownPagesRef.current.forEach((shown) => shown.task?.cancel());
      shownPagesRef.current = [];
      pagesBox?.replaceChildren();
    };
  }, [blob, onMeta]);

  // Đổi cỡ xem: thôi bấm một lúc thì vẽ lại hình các trang đã dựng cho nét (trang, chữ, khung đã đổi cỡ ngay theo --zoom)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      shownPagesRef.current.forEach((shown) => void drawPage(shown, zoom).catch(() => undefined));
    }, REDRAW_DELAY);
    return () => window.clearTimeout(timer);
  }, [zoom]);

  // Khung trên trang scan: khung đoạn trích, khung đang kéo / vừa chọn
  const picked = pick?.picked ?? null;
  useEffect(() => {
    shownPagesRef.current.forEach((shown, index) => {
      const page = index + 1;
      const pickedBox = dragging?.page === page ? dragging.box : picked?.kind === 'box' && picked.page === page ? picked.box : null;
      const pageHits = (citeHits?.hits ?? []).filter((hit) => hit.place.kind === 'box' && hit.place.page === page);
      drawBoxMarks(shown.boxLayer, pageHits, citeHits?.currentId ?? null, pickedBox);
    });
  }, [citeHits, picked, dragging, renderedPages]);

  // Khối tô trên chữ của trang chữ: khi dựng thêm trang, đổi đoạn trích; đổi cỡ khung thì vẽ lại
  useEffect(() => {
    const pagesBox = pagesRef.current;
    const layer = hitLayerRef.current;
    if (!pagesBox || !layer) return;
    const shownHits: CiteHits = citeHits ?? { hits: [], currentId: null };
    const draw = () =>
      drawTextHits(layer, (page) => pageBoxes()[page - 1], shownHits, {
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
  }, [citeHits, renderedPages]);

  /**
   * Nhấn trên trang scan ở chế độ trích: kéo khung trên trang đó.
   * @param event  sự kiện con trỏ trên khung các trang
   */
  const startBox = (event: ReactPointerEvent<HTMLDivElement>) => {
    const pageBox = (event.target as Element).closest<HTMLElement>(`.${styles.pdfPage}`);
    if (!pick || !pageBox || pageBox.dataset.kind !== 'scan') return;
    const page = pageBoxes().indexOf(pageBox) + 1;
    dragBox(
      pageBox,
      event.nativeEvent,
      (box) => setDragging({ page, box }),
      (box) => {
        setDragging(null);
        if (box) pick.onPick({ place: { kind: 'box', page, box, turn: 0 }, text: '' });
      },
    );
  };

  return (
    <>
      {status === 'loading' && <PreviewMessage>Đang mở tệp PDF…</PreviewMessage>}
      {status === 'error' && (
        <PreviewMessage title="Không mở được tệp PDF này">Tệp có thể bị hỏng hoặc có mật khẩu. Hãy kiểm tra lại tệp trên máy rồi tải lên lại.</PreviewMessage>
      )}
      <div className={styles.hitFrame} hidden={status === 'error'}>
        <div ref={pagesRef} className={`${styles.pdfPages} ${pick ? styles.pdfPicking : ''}`} onPointerDown={pick ? startBox : undefined} />
        <div ref={hitLayerRef} className={styles.hitLayer} />
      </div>
      {shownNote && <PreviewMessage>{shownNote}</PreviewMessage>}
    </>
  );
}
