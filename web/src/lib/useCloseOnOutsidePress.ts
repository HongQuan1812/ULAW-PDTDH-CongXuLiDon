/* Nhấn ra ngoài để đóng popup không có nền mờ (menu, bảng lọc, khung nổi, bảng chọn giờ…), một cách cho mọi popup.
   Hộp thoại, ngăn kéo bên có nền mờ thì bấm nền mờ là đóng (Modal, Sheet), không dùng tệp này. */
import { useEffect, useRef, type RefObject } from 'react';

/**
 * Popup đóng khi nhấn chuột / chạm ra ngoài.
 * Nghe lúc nhấn xuống (pointerdown), khi phần tử được bấm còn nằm trong trang, chưa bị vẽ lại.
 * Nhấn trong một hộp thoại có nền mờ mở sau popup (aria-modal không chứa popup, vd xem tệp, hộp xác nhận mở từ popup) không tính là ra ngoài;
 * popup nằm sẵn trong hộp thoại đó (vd menu ⋯ của khung xem tệp) thì nhấn chỗ khác trong hộp thoại vẫn đóng popup.
 * @param open        popup đang mở
 * @param insideRefs  các phần tử tính là "bên trong" (popup, nút mở popup…)
 * @param onClose     đóng popup
 */
export function useCloseOnOutsidePress(open: boolean, insideRefs: readonly RefObject<Element | null>[], onClose: () => void): void {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const refsRef = useRef(insideRefs);
  refsRef.current = insideRefs;

  useEffect(() => {
    if (!open) return;
    const closeOnOutsidePress = (event: PointerEvent) => {
      const target = event.target as Element;
      const refs = refsRef.current;
      if (refs.some((ref) => ref.current?.contains(target))) return;

      // Hộp thoại mở sau popup (không chứa popup) thì bỏ qua
      const dialog = target.closest?.('[aria-modal="true"]');
      if (dialog && !refs.some((ref) => ref.current && dialog.contains(ref.current))) return;

      closeRef.current();
    };
    document.addEventListener('pointerdown', closeOnOutsidePress);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress);
  }, [open]);
}
