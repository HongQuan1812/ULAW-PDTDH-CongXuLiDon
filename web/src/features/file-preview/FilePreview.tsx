/* Trình xem tệp toàn màn hình (theo trình xem của Quản lý công việc): ảnh, PDF, Word, Excel.
   Thanh trên (một hàng, máy tính và điện thoại như nhau): loại tệp, tên tệp, nút ⋯ (dòng đầu: cỡ tệp, số trang, ghi chú; mục Tải về), nút ×.
   Thanh nổi dưới tệp (như app camera, tự ẩn): − 100% + (đổi cỡ thì giữ chỗ đang xem ở giữa; điện thoại chụm hai ngón), Xoay, Lật (ảnh).
   Nhiều tệp cùng chỗ (tabs, vd các tệp của một câu trả lời): dải tab tệp; chuyển tệp bằng tab, mũi tên ‹ › ở hai cạnh (máy tính), vuốt ngang (điện thoại).
   Có sẵn nội dung (content) thì xem thẳng, vd file Word vừa xuất từ mẫu; tệp người nộp vừa chọn (id 'local-…') xem từ trình duyệt;
   còn lại là tệp đã lưu, tải nội dung từ máy chủ. Loại tệp chưa xem trước được (vd .doc cũ) thì chỉ có Tải về. Esc hoặc × để đóng.
   Đoạn trích minh chứng (citing: câu tải tệp có thông tin cần xác minh, minh chứng của câu trả lời): bảng các mục cần trích bên trái tệp (≤ 720px: dưới tệp),
   chọn một mục thì kéo khung (ảnh, trang scan) / bôi đen (trang chữ PDF, Word) trên tệp; đang chọn thì vuốt ngang không chuyển tệp.
   Lúc xem đơn, bảng đó chỉ xem: nhãn kết quả so, chữ máy đọc; bấm một mục thì tới chỗ đã trích.
   Nút Đoạn trích ở thanh trên (như Quản lý công việc) ẩn / hiện cả bảng lẫn khung tô. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { fileExtLabel, formatFileSize, previewKindOf, type FileRef } from '@ulaw/shared';
import { useFileContent } from '../../api/files';
import { CloseIcon } from '../../components/CloseIcon';
import { LoadError } from '../../components/LoadError';
import { MoreMenu, type MoreMenuItem } from '../../components/MoreMenu';
import { ZoomButtons } from '../../components/ZoomButtons';
import { NO_TURN, type PictureTurn } from '../../lib/pictureTurn';
import { saveToDevice } from '../../lib/saveToDevice';
import { useCloseOnEscape } from '../../lib/useCloseOnEscape';
import { LOCAL_FILE_ID_PREFIX, readLocalFile } from '../form-renderer/localFiles';
import { CitePanel } from './CitePanel';
import { ExcelView } from './ExcelView';
import { ImageView } from './ImageView';
import { PdfView } from './PdfView';
import { PictureTurnButtons } from './PictureTurnButtons';
import { PreviewMessage } from './PreviewMessage';
import { useAutoHideBar } from './useAutoHideBar';
import { usePreviewZoom } from './usePreviewZoom';
import type { CiteEditing } from './citeTargets';
import { useCiteEditor, type CiteEditor } from './useCiteEditor';
import { useScrollToCite } from './useScrollToCite';
import { useSwipeFiles, type FileStep } from './useSwipeFiles';
import { WordView } from './WordView';
import styles from './FilePreview.module.css';

/** Tệp cần xem: FileRef của câu trả lời, có thể kèm nội dung sẵn và tên mục tải. */
export interface PreviewFile extends FileRef {
  /** Nội dung có sẵn trong trình duyệt (vd file Word vừa xuất); có thì xem thẳng, không gọi máy chủ */
  content?: Blob;
  /** Chữ trên mục tải về ở menu ⋯; mặc định "Tải về", vd "Tải file Word" */
  downloadLabel?: string;
  /** Tiêu đề trên thanh xem; mặc định là tên tệp (tên tệp vẫn dùng khi tải về), vd "XMR-2026-001-00001 · Đơn gửi phòng Đào tạo" */
  title?: string;
  /** Ghi chú thêm sau dung lượng, vd "Xem trước gần đúng · dữ liệu đơn XMR-…" */
  note?: string;
}

/** Dải tab tệp: các tệp cùng một chỗ, tệp đang mở ở vị trí nào. */
export interface PreviewTabs {
  /** tên dải tab cho trình đọc màn hình, vd "Tệp của câu trả lời" */
  label: string;
  /** các tệp, theo thứ tự hiện trên trang */
  files: readonly PreviewFile[];
  /** vị trí tệp đang mở trong files */
  index: number;
  /** bấm tab, vuốt, ‹ › sang tệp khác: vị trí tệp đó */
  onSelect: (index: number) => void;
}

interface FilePreviewProps {
  /** tệp đang xem; đóng: null */
  file: PreviewFile | null;
  /** các tệp cùng chỗ (file là tệp ở vị trí index); không có: chỉ một tệp */
  tabs?: PreviewTabs;
  /** gọi khi người dùng muốn đóng */
  onClose: () => void;
  /** đoạn trích minh chứng trên các tệp của dải tab: trích (nộp đơn, sửa đơn) hoặc chỉ xem (xem đơn); không có: chỉ xem tệp */
  citing?: CiteEditing;
  /** mở ở mục trích này; không có: mục đầu tiên chưa trích (chỉ xem: không chọn mục nào) */
  startTargetId?: string;
}

/** Vị trí cuộn của dải tab lần trước, theo bộ tệp: chuyển tệp thì trình xem dựng lại, dải tab tiếp từ chỗ cũ thay vì về đầu. */
let lastTabsScroll: { filesKey: string; left: number } | null = null;

/**
 * Trình xem tệp; không có tệp thì không vẽ gì.
 * Vẽ thẳng ra document.body (portal): đặt trong khối có backdrop-filter / transform (vd thanh đầu trình soạn) thì
 * position: fixed bị nhốt theo khối đó, khung xem không còn phủ toàn màn hình.
 * @param props  xem FilePreviewProps
 * @returns      lớp phủ toàn màn hình, hoặc không gì cả
 */
export function FilePreview({ file, tabs, onClose, citing, startTargetId }: FilePreviewProps) {
  return file ? createPortal(<FilePreviewWithCites file={file} tabs={tabs} onClose={onClose} citing={citing} startTargetId={startTargetId} />, document.body) : null;
}

/**
 * Giữ trạng thái trích qua các lần chuyển tệp (phần xem một tệp dựng lại theo tệp).
 * @param props  xem FilePreviewProps (đang mở một tệp)
 * @returns      phần xem tệp đang mở
 */
function FilePreviewWithCites({ file, tabs, onClose, citing, startTargetId }: FilePreviewProps & { file: PreviewFile }) {
  const citeEditor = useCiteEditor(citing, startTargetId, (index) => tabs?.onSelect(index));
  return <OpenFilePreview key={file.id} file={file} tabs={tabs} onClose={onClose} citeEditor={citeEditor} />;
}

/**
 * Trình xem đang mở một tệp: lấy nội dung, chọn cách xem theo đuôi tệp.
 * @param props  xem FilePreviewProps (tệp đang mở)
 * @returns      lớp phủ có thanh trên, dải tab (nhiều tệp), phần xem tệp và thanh nổi đổi cỡ
 */
function OpenFilePreview({ file, tabs, onClose, citeEditor }: Omit<FilePreviewProps, 'citing' | 'startTargetId'> & { file: PreviewFile; citeEditor: CiteEditor }) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const [extraMeta, setExtraMeta] = useState('');
  const showExtraMeta = useCallback((metaText: string) => setExtraMeta(metaText), []);

  // Nội dung có sẵn, hoặc tệp vừa chọn lấy từ trình duyệt; tệp đã lưu tải từ máy chủ
  const isLocal = !file.content && file.id.startsWith(LOCAL_FILE_ID_PREFIX);
  const needsServer = !file.content && !isLocal;
  const contentQuery = useFileContent(file.id, needsServer);
  const content: Blob | undefined = file.content ?? (isLocal ? readLocalFile(file.id) : undefined) ?? contentQuery.data;

  // Mở: khóa cuộn trang, đưa con trỏ vào nút ×; đóng: trả lại. Esc để đóng
  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus({ preventScroll: true });
    };
  }, []);
  useCloseOnEscape(true, onClose);

  // Cỡ xem (1 = vừa khung) đổi bằng nút − + và chụm ngón; ảnh thêm Xoay, Lật. Thanh nổi tự ẩn, có tương tác trên tệp thì hiện
  const kind = previewKindOf(file.name);
  const zoomable = !!content && kind !== 'none';
  const [turn, setTurn] = useState<PictureTurn>(NO_TURN);
  const { zoom, atMin, atMax, zoomIn, zoomOut, reset } = usePreviewZoom(bodyRef, zoomable, 1);
  const viewBar = useAutoHideBar(`${zoom}|${turn.rotation}|${turn.flipped}`);

  // Tệp trước / sau trong dải tab (đầu, cuối: không có); vuốt ngang trên tệp để chuyển
  const fileTabs: PreviewTabs = tabs ?? {
    label: '',
    files: [file],
    index: 0,
    onSelect: () => undefined,
  };
  const tabIndex = fileTabs.index;
  const stepFile = (step: FileStep) => fileTabs.files[tabIndex + step];
  const goToFile = (step: FileStep) => {
    if (stepFile(step)) fileTabs.onSelect(tabIndex + step);
  };
  // Đoạn trích: tô trên tệp đang mở; có mục đang trích thì trình xem nhận kéo khung / bôi đen
  const citeHits = citeEditor.hitsFor(tabIndex);
  const pick = citeEditor.pickFor({ index: tabIndex, name: file.name });
  useScrollToCite(bodyRef, citeEditor.readOnly && citeEditor.panelOpen ? citeEditor.activeId : null, citeEditor.chooseTurn);
  // Số trên nút Đoạn trích: đang trích thì đã trích / tổng, chỉ xem thì tổng số mục
  const citeCountText = citeEditor.readOnly ? `${citeEditor.targets.length}` : `${citeEditor.citedCount}/${citeEditor.targets.length}`;
  const swipe = useSwipeFiles(goToFile, fileTabs.files.length > 1 && !pick);

  // Dải tab: tiếp vị trí cuộn cũ (cùng bộ tệp), rồi trượt cho tab đang mở vào giữa; mở lần đầu thì đặt thẳng, không trượt
  const filesKey = fileTabs.files.map((tabFile) => tabFile.id).join('|');
  useLayoutEffect(() => {
    const strip = tabsRef.current;
    const tab = strip?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!strip || !tab) return;
    const continues = lastTabsScroll?.filesKey === filesKey;
    if (continues) strip.scrollLeft = lastTabsScroll!.left;
    strip.scrollTo({
      left: tab.offsetLeft - (strip.clientWidth - tab.offsetWidth) / 2,
      behavior: continues ? 'smooth' : 'auto',
    });
    if (!continues) lastTabsScroll = { filesKey, left: strip.scrollLeft };
  }, [filesKey]);

  // Menu ⋯: dòng đầu là cỡ tệp, số trang, ghi chú; mục Tải về khi đã có nội dung
  const metaText = [formatFileSize(file.sizeBytes), extraMeta, file.note].filter(Boolean).join(' · ');
  const menuItems: MoreMenuItem[] = content
    ? [
        {
          key: 'download',
          label: file.downloadLabel ?? 'Tải về',
          icon: (
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
            </svg>
          ),
          onSelect: () => saveToDevice(content, file.name),
        },
      ]
    : [];

  /** Phần xem tệp theo trạng thái: đang tải, lỗi, hoặc cách xem theo loại tệp. */
  const renderBody = () => {
    if (!content) {
      if (isLocal) {
        return <PreviewMessage title="Không còn tệp này trong trình duyệt">Trang đã được tải lại. Hãy chọn lại tệp để xem.</PreviewMessage>;
      }
      return contentQuery.isError ? <LoadError message={contentQuery.error.message} /> : <PreviewMessage>Đang tải tệp…</PreviewMessage>;
    }
    if (kind === 'image') return <ImageView blob={content} fileName={file.name} turn={turn} citeHits={citeHits} pick={pick} />;
    if (kind === 'pdf') return <PdfView blob={content} zoom={zoom} onMeta={showExtraMeta} citeHits={citeHits} pick={pick} />;
    if (kind === 'word') return <WordView blob={content} citeHits={citeHits} pick={pick} />;
    if (kind === 'excel') return <ExcelView blob={content} />;
    return <PreviewMessage title="Chưa xem trước được loại tệp này">Tải tệp về máy để mở (menu ⋯).</PreviewMessage>;
  };

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="file-preview-name">
      <div className={styles.bar}>
        <span className={styles.kind} data-kind={kind}>
          {fileExtLabel(file.name)}
        </span>
        <span id="file-preview-name" className={styles.name} title={file.title ?? file.name}>
          {file.title ?? file.name}
        </span>
        <span className={styles.barGap} />
        {citeEditor.enabled && (
          <button
            type="button"
            className={styles.citeToggle}
            aria-label={`Đoạn trích ${citeCountText}`}
            aria-pressed={citeEditor.panelOpen}
            title="Đoạn trích: ẩn / hiện bảng và khung tô trên tệp"
            onClick={citeEditor.togglePanel}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 6h16M4 12h10M4 18h7" />
            </svg>
            <span className={styles.citeToggleText}>Đoạn trích</span>
            <b className={styles.citeToggleCount}>{citeCountText}</b>
          </button>
        )}
        <span className={styles.more}>
          <MoreMenu label="Thêm thao tác với tệp" note={metaText} items={menuItems} />
        </span>
        <button ref={closeButtonRef} type="button" className={styles.close} aria-label="Đóng" title="Đóng (Esc)" onClick={onClose}>
          <CloseIcon strokeWidth={1.8} />
        </button>
      </div>
      <div className={styles.main}>
        {citeEditor.enabled && citeEditor.panelOpen && <CitePanel editor={citeEditor} currentFile={file.name} />}
        <div className={styles.stage}>
          {fileTabs.files.length > 1 && (
            <div
              ref={tabsRef}
              className={styles.fileTabs}
              role="tablist"
              aria-label={fileTabs.label}
              onScroll={(event) =>
                (lastTabsScroll = {
                  filesKey,
                  left: event.currentTarget.scrollLeft,
                })
              }
            >
              {fileTabs.files.map((tabFile, index) => (
                <button
                  key={tabFile.id}
                  type="button"
                  role="tab"
                  className={styles.fileTab}
                  aria-selected={index === tabIndex}
                  onClick={() => index !== tabIndex && fileTabs.onSelect(index)}
                >
                  <span className={styles.fileTabExt}>{fileExtLabel(tabFile.name)}</span>
                  <span className={styles.fileTabName}>{tabFile.title ?? tabFile.name}</span>
                </button>
              ))}
            </div>
          )}
          <div className={styles.bodyWrap} onPointerMove={zoomable ? viewBar.poke : undefined} onPointerDown={zoomable ? viewBar.poke : undefined}>
            <div ref={bodyRef} className={`${styles.body} ${pick ? styles.picking : ''}`} {...swipe}>
              {renderBody()}
            </div>
            {([-1, 1] as const).map((step) => {
              const target = stepFile(step);
              const text = `${step < 0 ? 'Tệp trước' : 'Tệp sau'}: ${target?.title ?? target?.name}`;
              return (
                target && (
                  <button
                    key={step}
                    type="button"
                    className={`${styles.fileNav} ${step < 0 ? styles.fileNavPrev : styles.fileNavNext}`}
                    aria-label={text}
                    title={text}
                    onClick={() => goToFile(step)}
                  >
                    <svg
                      width="22"
                      height="22"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d={step < 0 ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'} />
                    </svg>
                  </button>
                )
              );
            })}
            {zoomable && (
              <div
                className={`${styles.viewBar} ${viewBar.shown ? '' : styles.viewBarHidden}`}
                role="toolbar"
                aria-label="Kiểu xem"
                onPointerEnter={(event) => event.pointerType === 'mouse' && viewBar.hold(true)}
                onPointerLeave={(event) => event.pointerType === 'mouse' && viewBar.hold(false)}
              >
                <ZoomButtons
                  className={styles.viewGroup}
                  text={`${Math.round(zoom * 100)}%`}
                  resetTitle="Về vừa khung"
                  atMin={atMin}
                  atMax={atMax}
                  atDefault={zoom === 1}
                  onZoomOut={zoomOut}
                  onZoomIn={zoomIn}
                  onReset={reset}
                />
                {kind === 'image' && <PictureTurnButtons className={styles.viewGroup} turn={turn} onChange={setTurn} />}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
