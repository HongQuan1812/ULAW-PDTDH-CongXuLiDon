/* Nút tròn "Lên đầu trang" ở góc phải dưới: chỉ hiện khi đã cuộn xuống sâu (quá một màn hình), bấm thì trang cuộn mượt lên đầu.
   Đặt một lần trong khung ứng dụng nên trang nào cũng có.
   Nút tròn nổi khác (đánh dấu FLOATING_BUTTON_ATTRIBUTE, vd Ghi chú nội bộ, các nút của trình soạn) nằm ở góc thì đứng bên trái chúng;
   thanh dính đáy (Duyệt, Lưu…) thì đứng lên trên (useFloatingButtonBottom). */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useFloatingButtonBottom } from '../lib/useFloatingButtonBottom';
import styles from './ScrollToTopButton.module.css';

/** Thuộc tính đánh dấu nút tròn nổi khác ở góc phải dưới; nút Lên đầu trang đứng bên trái nút đó. */
export const FLOATING_BUTTON_ATTRIBUTE = 'data-floating-button';

/** Khoảng cách mặc định tới đáy màn hình (px): màn hình rộng, màn hình hẹp. */
const SCROLL_TOP_BUTTON_BOTTOM = { wide: 24, narrow: 16 };

/** Khoảng cách mặc định tới mép phải màn hình (px): màn hình rộng, màn hình hẹp (như CSS). */
const SCROLL_TOP_BUTTON_RIGHT = { wide: 28, narrow: 20 };

/** Khoảng cách giữa nút này và nút tròn bên phải nó (px). */
const BUTTON_GAP = 12;

/**
 * Khoảng cách tới mép phải màn hình: nút tròn nổi khác cùng hàng (chồng theo chiều dọc) thì đứng bên trái nút đó.
 * Tính lại khi cuộn, đổi cỡ màn hình, trang đổi, nút khác vừa di chuyển xong.
 * @param buttonRef  nút Lên đầu trang
 * @returns          khoảng cách tới mép phải (px); chưa tính xong thì null (dùng chỗ mặc định của CSS)
 */
function useLeftOfFloatingButtons(buttonRef: React.RefObject<HTMLElement | null>): number | null {
  const [buttonRight, setButtonRight] = useState<number | null>(null);

  useEffect(() => {
    let frame = 0;

    /** Tính lại chỗ đứng, gộp nhiều lần gọi trong cùng một khung hình. */
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const button = buttonRef.current;
        if (!button) return;
        const { top, bottom } = button.getBoundingClientRect();

        // Chỗ mặc định ở góc phải; nút tròn nào cùng hàng thì lùi sang trái nút đó
        let nextRight = window.matchMedia('(max-width:560px)').matches ? SCROLL_TOP_BUTTON_RIGHT.narrow : SCROLL_TOP_BUTTON_RIGHT.wide;
        document.querySelectorAll<HTMLElement>(`[${FLOATING_BUTTON_ATTRIBUTE}]`).forEach((other) => {
          const rect = other.getBoundingClientRect();
          if (rect.width === 0 || rect.top >= bottom || rect.bottom <= top) return;
          nextRight = Math.max(nextRight, window.innerWidth - rect.left + BUTTON_GAP);
        });
        setButtonRight(nextRight);
      });
    };

    // Tính ngay, rồi theo dõi cuộn, đổi cỡ, trang đổi, nút khác nâng lên / hạ xuống xong
    update();
    window.addEventListener('scroll', update, { passive: true, capture: true });
    window.addEventListener('resize', update);
    document.addEventListener('transitionend', update);
    const pageObserver = new MutationObserver(update);
    pageObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', update, { capture: true });
      window.removeEventListener('resize', update);
      document.removeEventListener('transitionend', update);
      pageObserver.disconnect();
    };
  }, [buttonRef]);

  return buttonRight;
}

/**
 * Nút lên đầu trang.
 * @returns  nút tròn cố định ở góc phải dưới, ẩn khi trang còn ở gần đầu
 */
export function ScrollToTopButton() {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [scrolledDeep, setScrolledDeep] = useState(false);

  // Chỗ đứng: trên thanh dính đáy, bên trái nút tròn nổi khác
  const buttonBottom = useFloatingButtonBottom(buttonRef, SCROLL_TOP_BUTTON_BOTTOM);
  const buttonRight = useLeftOfFloatingButtons(buttonRef);
  const positionStyle = {
    ...(buttonBottom === null ? {} : { '--scroll-top-bottom': `${buttonBottom}px` }),
    ...(buttonRight === null ? {} : { '--scroll-top-right': `${buttonRight}px` }),
  } as CSSProperties;

  // Cuộn quá một màn hình thì hiện nút
  useEffect(() => {
    const check = () => setScrolledDeep(window.scrollY > window.innerHeight);
    check();
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    return () => {
      window.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
    };
  }, []);

  /** Cuộn mượt lên đầu trang (người dùng tắt hiệu ứng chuyển động thì nhảy thẳng). */
  const scrollToTop = () => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      className={styles.button}
      data-shown={scrolledDeep}
      style={positionStyle}
      aria-label="Lên đầu trang"
      title="Lên đầu trang"
      tabIndex={scrolledDeep ? 0 : -1}
      aria-hidden={!scrolledDeep}
      onClick={scrollToTop}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 19V5M5 12l7-7 7 7" />
      </svg>
    </button>
  );
}
