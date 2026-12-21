/* Khung "Thông tin đơn" ở trang đơn.
   Dùng chung cho trang nộp đơn mới (người nộp đơn) và trang chi tiết đơn (thêm trạng thái, người tiếp nhận, người xử lí).
   Trình soạn loại đơn dùng lại khung này với tiêu đề khác (khung "Phiên bản").
     - màn hình rộng: nằm bên phải nội dung đơn; bấm › để ẩn, nút "Thông tin đơn" ở đầu trang để hiện lại
       (nhớ lựa chọn trong trình duyệt này)
     - màn hình hẹp (≤ 1100px): bấm "Thông tin đơn" để trượt ra từ bên phải; bấm ra ngoài, × hoặc Esc để đóng
     - một trạng thái mở / đóng cho cả hai cỡ: đang mở mà thu hẹp cửa sổ thì khung trượt ra, đang đóng thì vẫn đóng (và ngược lại);
       riêng lúc mở trang trên màn hình hẹp thì khung đóng sẵn, không tự trượt ra che nội dung */
import { useCallback, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Button } from '../../components/Button';
import { Sheet } from '../../components/Sheet';
import { useMediaQuery } from '../../lib/useMediaQuery';
import styles from './FormInfoPanel.module.css';

/** Điều kiện màn hình hẹp: khung chuyển sang dạng trượt ra. */
const NARROW_SCREEN_QUERY = '(max-width: 1100px)';

/** Khóa localStorage mặc định, nhớ việc người dùng đã ẩn khung "Thông tin đơn". */
const HIDDEN_STORAGE_KEY = 'formInfoPanel.hidden';

/** Tiêu đề mặc định của khung và nút hiện khung. */
const DEFAULT_PANEL_TITLE = 'Thông tin đơn';

/** Trạng thái ẩn / hiện của khung, dùng cho cả nút "Thông tin đơn" và khung. */
export interface FormInfoPanelState {
  /** true: màn hình hẹp (khung trượt ra) */
  isNarrow: boolean;
  /** Khung đang hiện hay không (rộng: nằm bên phải · hẹp: đang trượt ra) */
  isOpen: boolean;
  /** Hiện khung */
  openPanel: () => void;
  /** Ẩn khung */
  closePanel: () => void;
}

/**
 * Đọc lựa chọn "đã ẩn khung" đã nhớ; trình duyệt chặn localStorage thì coi như chưa ẩn.
 * @param storageKey  khóa localStorage của khung
 * @returns           true nếu lần trước người dùng đã ẩn khung
 */
function readHidden(storageKey: string): boolean {
  try {
    return localStorage.getItem(storageKey) === '1';
  } catch {
    return false;
  }
}

/**
 * Nhớ lựa chọn ẩn / hiện khung; trình duyệt chặn localStorage thì bỏ qua.
 * @param storageKey  khóa localStorage của khung
 * @param hidden      true: đã ẩn khung
 */
function saveHidden(storageKey: string, hidden: boolean): void {
  try {
    localStorage.setItem(storageKey, hidden ? '1' : '0');
  } catch {
    // không lưu được thì lần sau khung hiện như mặc định
  }
}

/**
 * Quản lí ẩn / hiện khung "Thông tin đơn" (hoặc khung khác cùng kiểu): một trạng thái dùng chung cho màn hình rộng và hẹp, đổi cỡ cửa sổ thì giữ nguyên.
 * @param storageKey  khóa localStorage nhớ lựa chọn ẩn khung; mỗi loại khung một khóa
 * @returns           trạng thái và lệnh ẩn / hiện khung
 */
export function useFormInfoPanel(storageKey: string = HIDDEN_STORAGE_KEY): FormInfoPanelState {
  const isNarrow = useMediaQuery(NARROW_SCREEN_QUERY);
  // Mở trang: màn hình rộng theo lựa chọn đã nhớ; màn hình hẹp đóng sẵn
  const [isOpen, setIsOpen] = useState(() => !matchMedia(NARROW_SCREEN_QUERY).matches && !readHidden(storageKey));

  // Bấm mở / đóng: đổi trạng thái và nhớ lại
  const setPanelOpen = useCallback(
    (open: boolean) => {
      setIsOpen(open);
      saveHidden(storageKey, !open);
    },
    [storageKey],
  );
  const openPanel = useCallback(() => setPanelOpen(true), [setPanelOpen]);
  const closePanel = useCallback(() => setPanelOpen(false), [setPanelOpen]);

  return { isNarrow, isOpen, openPanel, closePanel };
}

/**
 * Nút "Thông tin đơn" ở đầu trang: hiện khi khung đang ẩn (màn hình rộng) hoặc luôn hiện (màn hình hẹp).
 * @param panel  trạng thái khung (useFormInfoPanel)
 * @param label  chữ trên nút, mặc định "Thông tin đơn"
 * @returns      nút, hoặc không gì khi khung đang nằm bên phải
 */
export function FormInfoPanelToggle({ panel, label = DEFAULT_PANEL_TITLE }: { panel: FormInfoPanelState; label?: string }) {
  if (!canOpenPanel(panel)) return null;
  return (
    <Button className={styles.toggle} aria-haspopup={panel.isNarrow ? 'dialog' : undefined} onClick={panel.openPanel}>
      {PANEL_TOGGLE_ICON}
      {label}
    </Button>
  );
}

/** Biểu tượng khung bên phải của nút hiện khung (cũng dùng ở mục menu hiện khung, vd khung Phiên bản của trình soạn). */
export const PANEL_TOGGLE_ICON = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M15 4v16" />
  </svg>
);

/**
 * Nút hiện khung có cần không: màn hình rộng mà khung đang nằm bên phải thì không.
 * @param panel  trạng thái khung (useFormInfoPanel)
 * @returns      true nếu nên cho người dùng mở khung
 */
export function canOpenPanel(panel: FormInfoPanelState): boolean {
  return panel.isNarrow || !panel.isOpen;
}

/**
 * Khung "Thông tin đơn": màn hình rộng là thẻ bên phải (có nút › để ẩn); màn hình hẹp là khung trượt (Sheet).
 * Thẻ cao bằng tiêu đề cộng các mục: vừa màn hình thì dính ở trên khi cuộn trang; dài hơn thì không dính, cuộn theo trang.
 * @param panel        trạng thái khung (useFormInfoPanel)
 * @param title        tiêu đề khung, mặc định "Thông tin đơn"
 * @param titleAction  nút nhỏ ngay bên phải tiêu đề (vd ↻ tải lại); bỏ trống = không có
 * @param children     các mục thông tin (FormInfoSection)
 * @returns            khung, hoặc không gì khi đang ẩn ở màn hình rộng
 */
export function FormInfoPanel({
  panel,
  title = DEFAULT_PANEL_TITLE,
  titleAction,
  children,
}: {
  panel: FormInfoPanelState;
  title?: string;
  titleAction?: ReactNode;
  children: ReactNode;
}) {
  const titleId = useId();
  const sideRef = useRef<HTMLElement>(null);

  // Màn hình rộng: thẻ dài hơn phần màn hình dưới chỗ dính thì đặt data-tall (CSS bỏ dính, thẻ cuộn theo trang)
  useLayoutEffect(() => {
    const side = sideRef.current;
    if (panel.isNarrow || !panel.isOpen || !side) return;
    // khoảng đẩy thẻ xuống khi dài (margin-top), để thẻ đứng yên chỗ đang thấy thay vì bay lên đầu trang
    let tallOffset = 0;
    const setTallOffset = (offset: number) => {
      tallOffset = offset;
      side.style.setProperty('--tall-offset', `${offset}px`);
    };

    // Đo khi thẻ đổi cỡ (mở / thu gọn mục) hoặc cửa sổ đổi cỡ:
    // vừa chuyển sang dài thì giữ thẻ đúng chỗ đang thấy; vừa màn hình lại thì dính như cũ
    const measure = () => {
      const stickyTop = parseFloat(getComputedStyle(side).top) || 0;
      const isTall = side.offsetHeight > window.innerHeight - stickyTop - 24;
      const wasTall = side.dataset.tall === 'true';
      if (isTall && !wasTall) {
        const shownTop = side.getBoundingClientRect().top;
        side.dataset.tall = 'true';
        setTallOffset(0);
        setTallOffset(Math.max(0, shownTop - side.getBoundingClientRect().top));
      } else if (!isTall && wasTall) {
        side.dataset.tall = 'false';
        setTallOffset(0);
      } else {
        side.dataset.tall = String(isTall);
      }
    };

    // Thẻ dài, cuộn ngược lên mà phía trên thẻ hở ra: kéo thẻ lên theo (bớt khoảng đẩy), không bao giờ đẩy xuống lại
    const followScrollUp = () => {
      if (side.dataset.tall !== 'true' || tallOffset === 0) return;
      const stickyTop = parseFloat(getComputedStyle(side).top) || 0;
      const gap = side.getBoundingClientRect().top - stickyTop;
      if (gap > 0) setTallOffset(Math.max(0, tallOffset - gap));
    };

    // Đo lại khi thẻ, cửa sổ, đầu trang dính đổi cỡ (đầu trang đổi cỡ thì chỗ dính đổi theo);
    // đợi một khung hình để đầu trang ghi xong chiều cao mới (--sticky-head-h) rồi mới đo
    let frame = 0;
    const measureNextFrame = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    measure();
    const observer = new ResizeObserver(measureNextFrame);
    observer.observe(side);
    const stickyHead = document.querySelector('[data-sticky-head]');
    if (stickyHead) observer.observe(stickyHead);
    window.addEventListener('resize', measureNextFrame);
    window.addEventListener('scroll', followScrollUp, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', measureNextFrame);
      window.removeEventListener('scroll', followScrollUp);
    };
  }, [panel.isNarrow, panel.isOpen]);

  if (panel.isNarrow) {
    return (
      <PanelSheet open={panel.isOpen} onClose={panel.closePanel} title={title} titleAction={titleAction}>
        {children}
      </PanelSheet>
    );
  }
  if (!panel.isOpen) return null;
  return (
    <aside ref={sideRef} className={styles.side} aria-labelledby={titleId}>
      <section className={styles.card}>
        <div className={styles.head}>
          <div className={styles.titleGroup}>
            <h2 id={titleId}>{title}</h2>
            {titleAction}
          </div>
          <button type="button" className={styles.hide} aria-label={`Ẩn khung ${title.toLowerCase()}`} title="Ẩn" onClick={panel.closePanel}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m9 6 6 6-6 6" />
            </svg>
          </button>
        </div>
        <div className={styles.sections}>{children}</div>
      </section>
    </aside>
  );
}

/**
 * Khung trượt chứa các mục thu gọn được (PanelSection): tiêu đề khung đứng yên, các mục cuộn bên dưới.
 * Dùng cho khung "Thông tin đơn" ở màn hình hẹp và khung "Thông tin" ở trang thông tin cá nhân.
 * @param open      đang mở hay không
 * @param onClose   đóng khung
 * @param title        tiêu đề khung
 * @param titleAction  nút nhỏ ngay bên phải tiêu đề (vd ↻ tải lại); bỏ trống = không có
 * @param children     các mục (PanelSection / FormInfoSection)
 * @returns            khung trượt
 */
export function PanelSheet({
  open,
  onClose,
  title,
  titleAction,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  titleAction?: ReactNode;
  children: ReactNode;
}) {
  const sectionsRef = useRef<HTMLDivElement>(null);
  useFillSpareSpace(sectionsRef, open);

  return (
    <Sheet open={open} onClose={onClose} title={title} titleAction={titleAction}>
      <div ref={sectionsRef} className={`${styles.sections} ${styles.sheetSections}`}>{children}</div>
    </Sheet>
  );
}

/**
 * Đo xem các mục (cao như thường, mục cuộn riêng cao tối đa) cộng lại còn dư chỗ trong khung không, đặt data-fill cho khối chứa:
 * dư thì CSS cho mục cuộn riêng giãn lấp chỗ dư; không dư thì giữ nguyên như thường.
 * Đo lại khi khung, nội dung mục đổi cỡ, thêm / bớt dòng, thu gọn / mở mục.
 * @param sectionsRef  khối chứa các mục
 * @param open         khung đang mở (đóng thì không đo)
 */
function useFillSpareSpace(sectionsRef: RefObject<HTMLDivElement | null>, open: boolean): void {
  useLayoutEffect(() => {
    const container = sectionsRef.current;
    if (!open || !container) return;

    // Bỏ data-fill để các mục về cao như thường, cộng chiều cao lại, so với chiều cao khối chứa
    const resizeObserver = new ResizeObserver(() => measureNextFrame());
    const measure = () => {
      delete container.dataset.fill;
      const sections = Array.from(container.children) as HTMLElement[];
      const usedHeight = sections.reduce((total, section) => total + section.offsetHeight, 0);
      container.dataset.fill = String(usedHeight < container.clientHeight);

      // khung đổi cỡ, nội dung trong mục đổi cỡ (vd bấm Hiện CCCD, tải xong) thì đo lại
      resizeObserver.disconnect();
      resizeObserver.observe(container);
      for (const body of container.querySelectorAll(`.${styles.panelSectionBody}`)) {
        for (const child of Array.from(body.children)) resizeObserver.observe(child);
      }
    };

    // Đo sau một khung hình; thêm / bớt mục, dòng, hoặc thu gọn / mở mục thì đo lại
    let frame = 0;
    const measureNextFrame = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    measure();
    const mutationObserver = new MutationObserver(measureNextFrame);
    mutationObserver.observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, [sectionsRef, open]);
}

/**
 * Đọc lựa chọn thu gọn mục đã nhớ; trình duyệt chặn localStorage thì coi như đang mở.
 * @param storageKey  khóa localStorage của mục
 * @returns           true khi lần trước người dùng đã thu gọn
 */
function readCollapsed(storageKey: string): boolean {
  try {
    return localStorage.getItem(storageKey) === '1';
  } catch {
    return false;
  }
}

/**
 * Nhớ lựa chọn thu gọn mục; trình duyệt chặn localStorage thì bỏ qua.
 * @param storageKey  khóa localStorage của mục
 * @param collapsed   true: đang thu gọn
 */
function saveCollapsed(storageKey: string, collapsed: boolean): void {
  try {
    localStorage.setItem(storageKey, collapsed ? '1' : '0');
  } catch {
    // không lưu được thì lần sau mục mở như mặc định
  }
}

interface PanelSectionProps {
  /** Tên mục, vd "Người nộp đơn", "Lịch định kì" (hiện chữ hoa) */
  title: string;
  /** Số mục con, hiện cạnh tên (không có thì không hiện) */
  count?: number;
  /** Nút hoặc liên kết chữ bên phải hàng tiêu đề, vd "Xem hồ sơ ›", "Chuyển giao" */
  action?: ReactNode;
  /** Nút + bên phải hàng tiêu đề: chữ cho trình đọc màn hình và khi rê chuột (vd "Thêm lịch"), lệnh khi bấm */
  add?: { label: string; onClick: () => void };
  /** Khóa localStorage nhớ việc thu gọn */
  storageKey: string;
  /** true: lề nội dung hẹp hơn, cho danh sách có viền từng mục (vd lịch, nơi lưu) */
  tightBody?: boolean;
  /** true: nội dung cao tối đa một khoảng cố định, dài hơn thì chỉ cuộn trong mục này (vd Lịch sử, có thể rất dài); mặc định hiện đủ nội dung */
  limitHeight?: boolean;
  children: ReactNode;
}

/**
 * Mục thu gọn được trong khung, kiểu các mục OUTLINE / TIMELINE của VS Code:
 * hàng tiêu đề nền xám, chữ hoa nhỏ, mũi tên ▸ / ▾ (bấm để thu gọn / mở), số mục, nút bên phải. Trình duyệt nhớ mục nào đang thu gọn.
 * @param props  xem PanelSectionProps
 * @returns      khối mục: hàng tiêu đề, nội dung (ẩn khi thu gọn)
 */
export function PanelSection({ title, count, action, add, storageKey, tightBody = false, limitHeight = false, children }: PanelSectionProps) {
  const bodyId = useId();
  const [collapsed, setCollapsed] = useState(() => readCollapsed(storageKey));

  /** Bấm hàng tiêu đề: thu gọn / mở, nhớ lại. */
  const toggle = () => {
    setCollapsed(!collapsed);
    saveCollapsed(storageKey, !collapsed);
  };

  return (
    <section
      className={`${styles.panelSection} ${limitHeight ? styles.panelSectionLimited : ''}`}
      data-collapsed={collapsed}
    >
      <div className={styles.panelSectionHead}>
        <button type="button" className={styles.panelSectionToggle} aria-expanded={!collapsed} aria-controls={bodyId} onClick={toggle}>
          <svg className={styles.chevron} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m9 6 6 6-6 6" />
          </svg>
          <h3>{title}</h3>
          {count !== undefined && <span className={styles.panelSectionCount}>{count}</span>}
        </button>
        {action && <span className={styles.panelSectionAction}>{action}</span>}
        {add && (
          <button type="button" className={styles.panelSectionAdd} aria-label={add.label} title={add.label} onClick={add.onClick}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        )}
      </div>
      <div id={bodyId} className={`${styles.panelSectionBody} ${tightBody ? styles.panelSectionBodyTight : ''}`} hidden={collapsed}>
        {children}
      </div>
    </section>
  );
}

/** Khóa localStorage nhớ việc thu gọn các mục của khung "Thông tin đơn"; trang nộp đơn mới và trang chi tiết đơn dùng chung. */
export const INFO_SECTION_STORAGE_KEY = {
  general: 'formInfoPanel.general.collapsed',
  applicant: 'formInfoPanel.applicant.collapsed',
  receiver: 'formInfoPanel.receiver.collapsed',
  handler: 'formInfoPanel.handler.collapsed',
  history: 'formInfoPanel.history.collapsed',
} as const;

/** Các dòng [nhãn, giá trị] của một mục thông tin. */
type InfoRows = readonly (readonly [label: string, content: ReactNode])[];

/**
 * Các dòng nhãn – giá trị.
 * @param rows  các dòng [nhãn, giá trị]
 * @returns     danh sách <dl>
 */
function InfoRowList({ rows }: { rows: InfoRows }) {
  return (
    <dl className={styles.meta}>
      {rows.map(([label, content]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{content}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Một mục thông tin thu gọn được, vd "Người nộp đơn": tiêu đề, nút / liên kết bên phải (nếu có), các dòng nhãn – giá trị.
 * @param title       tiêu đề mục
 * @param action      nút hoặc liên kết bên phải tiêu đề, vd "Xem hồ sơ ›"
 * @param storageKey  khóa localStorage nhớ việc thu gọn
 * @param rows        các dòng [nhãn, giá trị]
 * @returns           khối mục, luôn hiện đủ dòng, không cuộn riêng
 */
export function FormInfoSection({ title, action, storageKey, rows }: { title: string; action?: ReactNode; storageKey: string; rows: InfoRows }) {
  return (
    <PanelSection title={title} action={action} storageKey={storageKey}>
      <InfoRowList rows={rows} />
    </PanelSection>
  );
}
