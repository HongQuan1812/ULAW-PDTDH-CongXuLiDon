/* Kéo xuống để tải lại, chỉ khi mở app từ màn hình chính (trình duyệt đã có sẵn cử chỉ này).
   Trang đang ở trên cùng, kéo xuống đủ xa rồi thả: tải lại dữ liệu mọi khung đang hiện, không tải lại cả trang,
   nên thao tác đang chờ Hoàn tác vẫn chờ tiếp. Đặt một lần trong khung ứng dụng nên trang nào cũng có. */
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { isStandalone } from '../lib/standalone';
import styles from './PullToRefresh.module.css';

/** Kéo quá khoảng này (px, sau khi đã giảm lực kéo) thì thả ra là tải lại. */
const PULL_THRESHOLD = 70;

/** Vòng xoay xuống tối đa (px). */
const PULL_MAX = 100;

/** Ngón tay đi 1 px thì vòng xoay đi bấy nhiêu px (kéo nặng tay như trình duyệt). */
const PULL_RESISTANCE = 0.5;

/** @returns true = đang có hộp thoại mở (Modal, Sheet, xem tệp đều gắn aria-modal; Sheet đóng thì inert) */
const hasOpenModal = () => document.querySelector('[aria-modal="true"]:not([inert])') !== null;

/**
 * Chạm bắt đầu trong vùng tự cuộn đang không ở đầu (vd danh sách việc cuộn riêng) thì để vùng đó cuộn, không kéo tải lại.
 * @param target  chỗ ngón tay chạm
 * @returns       true = có vùng cuộn phía trên chỗ chạm chưa về đầu
 */
function insideScrolledArea(target: EventTarget | null): boolean {
  for (let node = target instanceof Element ? target : null; node && node !== document.body; node = node.parentElement) {
    if (node.scrollTop > 0) return true;
  }
  return false;
}

/**
 * Vòng kéo xuống để tải lại.
 * @returns  vòng xoay ở giữa đầu màn hình khi đang kéo / đang tải; mở trong trình duyệt thì không có gì
 */
export function PullToRefresh() {
  const queryClient = useQueryClient();
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startY = useRef<number | null>(null);
  const pullRef = useRef(0);
  const refreshingRef = useRef(false);

  useEffect(() => {
    if (!isStandalone()) return;

    /** Đổi khoảng kéo, giữ bản trong ref để touchend đọc. */
    const setPullDistance = (distance: number) => {
      pullRef.current = distance;
      setPull(distance);
    };

    // Chạm: chỉ nhận khi trang ở trên cùng, không có hộp thoại, không đang tải
    const onTouchStart = (event: TouchEvent) => {
      const canPull = event.touches.length === 1 && window.scrollY <= 0 && !hasOpenModal() && !refreshingRef.current && !insideScrolledArea(event.target);
      startY.current = canPull ? event.touches[0]!.clientY : null;
    };

    // Kéo xuống: vòng xoay đi theo, chặn trang nảy; kéo ngược lên thì thôi
    const onTouchMove = (event: TouchEvent) => {
      if (startY.current === null) return;
      const distance = (event.touches[0]!.clientY - startY.current) * PULL_RESISTANCE;
      if (distance <= 0 || window.scrollY > 0) {
        if (pullRef.current) setPullDistance(0);
        return;
      }
      event.preventDefault();
      setPullDistance(Math.min(distance, PULL_MAX));
    };

    // Thả: đủ xa thì tải lại dữ liệu các khung đang hiện, xong thì vòng xoay biến mất
    const onTouchEnd = async () => {
      if (startY.current === null) return;
      startY.current = null;
      const reached = pullRef.current >= PULL_THRESHOLD;
      setPullDistance(0);
      if (!reached) return;
      refreshingRef.current = true;
      setRefreshing(true);
      await queryClient.refetchQueries({ type: 'active' });
      refreshingRef.current = false;
      setRefreshing(false);
    };

    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchmove', onTouchMove, { passive: false });
    document.addEventListener('touchend', onTouchEnd);
    document.addEventListener('touchcancel', onTouchEnd);
    return () => {
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('touchend', onTouchEnd);
      document.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [queryClient]);

  if (!pull && !refreshing) return null;
  const offset = refreshing ? PULL_THRESHOLD : pull;
  return (
    <div
      className={styles.spinner}
      data-ready={pull >= PULL_THRESHOLD}
      data-refreshing={refreshing}
      style={{ transform: `translate(-50%, ${offset}px) rotate(${refreshing ? 0 : pull * 3}deg)` }}
      role="status"
      aria-label={refreshing ? 'Đang tải lại' : 'Kéo xuống để tải lại'}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 12a9 9 0 1 1-9-9c2.5 0 4.9 1 6.7 2.7L21 8" />
        <path d="M21 3v5h-5" />
      </svg>
    </div>
  );
}
