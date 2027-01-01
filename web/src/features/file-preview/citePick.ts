/* Chọn chỗ trích trên tệp (đoạn trích minh chứng, theo chế độ Thêm của trình xem Quản lý công việc): mỗi trình xem báo chỗ vừa chọn.
   Ảnh, PDF: kéo khung (boxPick) · Word .docx: bôi đen chữ (useSelectionPick ở đây). */
import { useEffect, useRef, type RefObject } from 'react';
import type { CiteBox, CiteTurn } from '@ulaw/shared';

/** Chỗ trích trên tệp: khung (ảnh, PDF) hoặc đoạn chữ bôi đen (Word; PDF của đơn cũ). */
export type CitePlace =
  | { kind: 'box'; page: number; box: CiteBox; turn: CiteTurn }
  | { kind: 'text'; page: number; quote: string; occurrence: number };

/** Chỗ vừa chọn và chữ ở đó. */
export interface CitePick {
  place: CitePlace;
  /** chữ bôi đen; khung: '' (máy chủ đọc sau) */
  text: string;
}

/** Trình xem đang ở chế độ chọn: chỗ đang chọn (để vẽ), báo chỗ mới. */
export interface PickProps {
  /** chỗ đang chọn; chưa chọn: null */
  picked: CitePlace | null;
  /** Báo chỗ vừa chọn. */
  onPick: (pick: CitePick) => void;
}

/** Khối chữ: sang khối khác thì xuống dòng (đoạn văn của Word). */
const BLOCK_SELECTOR = 'p, li, td, th, h1, h2, h3, h4, h5, h6';

/**
 * Bỏ mọi khoảng trắng, để so chữ giữa trình xem (ngắt dòng, chèn khoảng trắng tùy chỗ) và đoạn đã lưu.
 * @param text  chữ
 * @returns     chữ không còn khoảng trắng
 */
export const compactText = (text: string) => text.replace(/\s+/g, '');

/**
 * Chữ trong vùng bôi đen, đọc từng nút chữ (range.toString() làm dính chữ ở chỗ xuống dòng, giữa các đoạn):
 * sang khối khác thì xuống dòng; sang dòng khác hoặc cách xa trên cùng dòng thì thêm dấu cách.
 * @param range  vùng bôi đen
 * @returns      chữ gọn (bỏ khoảng trắng thừa, dòng trống)
 */
export function selectedTextOf(range: Range): string {
  const root = range.commonAncestorContainer;
  const walker = document.createTreeWalker(root.nodeType === Node.TEXT_NODE ? root.parentNode! : root, NodeFilter.SHOW_TEXT);
  let text = '';
  let previous: { block: Element | null; rect: DOMRect } | null = null;
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (!range.intersectsNode(node)) continue;
    const piece = node.data.slice(node === range.startContainer ? range.startOffset : 0, node === range.endContainer ? range.endOffset : undefined);
    const element = node.parentElement;
    if (!piece.trim() || !element) continue;

    // Chỗ nối với mẩu trước: khối khác → xuống dòng; dòng khác / cách xa → dấu cách
    const block = element.closest(BLOCK_SELECTOR);
    const rect = element.getBoundingClientRect();
    if (previous) {
      const newLine = Math.abs(rect.top - previous.rect.top) > Math.min(rect.height, previous.rect.height) / 2;
      const gap = rect.left - previous.rect.right > rect.height / 4;
      text += block !== previous.block ? '\n' : newLine || gap ? ' ' : '';
    }
    text += piece;
    previous = { block, rect };
  }
  return text
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

/**
 * Đoạn bôi đen là lần xuất hiện thứ mấy của nó trong cả tệp Word, để tô đúng chỗ khi chữ lặp lại.
 * @param range  vùng bôi đen
 * @param scope  khung chứa cả tệp
 * @param quote  chữ bôi đen
 * @returns      thứ tự, từ 0
 */
function occurrenceOf(range: Range, scope: HTMLElement, quote: string): number {
  const before = document.createRange();
  before.setStart(scope, 0);
  before.setEnd(range.startContainer, range.startOffset);
  const startAt = compactText(before.toString()).length;
  const haystack = compactText(scope.textContent ?? '');
  const needle = compactText(quote);
  let count = 0;
  for (let at = haystack.indexOf(needle); at >= 0 && at < startAt; at = haystack.indexOf(needle, at + 1)) count++;
  return count;
}

/**
 * Chỗ bôi đen trên tệp Word. Word không chia trang chắc chắn nên trang luôn là 1, đếm lần xuất hiện trên cả tệp.
 * @param range  vùng bôi đen
 * @param scope  khung chứa cả tệp
 * @returns      chỗ chọn; không có chữ: null
 */
export function textPickOf(range: Range, scope: HTMLElement): CitePick | null {
  const quote = selectedTextOf(range);
  return quote ? { place: { kind: 'text', page: 1, quote, occurrence: occurrenceOf(range, scope, quote) }, text: quote } : null;
}

/**
 * Bôi đen chữ trong một khung thì báo chỗ chọn: chờ thả chuột (máy tính) hoặc ngừng kéo tay cầm (điện thoại).
 * Bôi đen ngoài khung, bỏ bôi đen (bấm chỗ khác): giữ chỗ đã chọn.
 * @param boxRef  khung chứa chữ
 * @param pickOf  đọc chỗ chọn từ vùng bôi đen; không ở chế độ chọn: undefined
 * @param onPick  báo chỗ chọn
 */
export function useSelectionPick(
  boxRef: RefObject<HTMLElement | null>,
  pickOf: ((range: Range) => CitePick | null) | undefined,
  onPick: PickProps['onPick'] | undefined,
) {
  const pickOfRef = useRef(pickOf);
  const onPickRef = useRef(onPick);
  pickOfRef.current = pickOf;
  onPickRef.current = onPick;
  const enabled = !!pickOf && !!onPick;

  useEffect(() => {
    if (!enabled) return;
    let timer = 0;
    let pressing = false;

    /** Đọc vùng bôi đen hiện tại; nằm trong khung, có chữ thì báo. */
    const report = () => {
      const selection = window.getSelection();
      const box = boxRef.current;
      if (!selection || selection.isCollapsed || !selection.rangeCount || !box) return;
      const range = selection.getRangeAt(0);
      if (!box.contains(range.commonAncestorContainer)) return;
      const pick = pickOfRef.current?.(range);
      if (pick) onPickRef.current?.(pick);
    };

    // Đang nhấn chuột (kéo bôi đen): chờ thả; điện thoại: chờ ngừng kéo tay cầm một lúc
    const schedule = () => {
      window.clearTimeout(timer);
      if (!pressing) timer = window.setTimeout(report, 300);
    };
    const press = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') pressing = true;
    };
    const release = () => {
      if (!pressing) return;
      pressing = false;
      schedule();
    };
    document.addEventListener('selectionchange', schedule);
    document.addEventListener('pointerdown', press, true);
    document.addEventListener('pointerup', release, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('selectionchange', schedule);
      document.removeEventListener('pointerdown', press, true);
      document.removeEventListener('pointerup', release, true);
    };
  }, [enabled, boxRef]);
}
