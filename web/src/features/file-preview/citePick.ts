/* Chọn chỗ trích trên tệp (đoạn trích minh chứng, theo chế độ Thêm của trình xem Quản lý công việc): trình xem ảnh, PDF báo khung vừa kéo (boxPick). */
import type { CiteBox, CiteTurn } from '@ulaw/shared';

/** Chỗ trích trên tệp: khung (ảnh, PDF), hoặc đoạn chữ bôi đen của đơn cũ (Word, PDF; chỉ để tô lại, không chọn mới được). */
export type CitePlace =
  | { kind: 'box'; page: number; box: CiteBox; turn: CiteTurn }
  | { kind: 'text'; page: number; quote: string; occurrence: number };

/** Khung vừa kéo; chữ trong khung do máy chủ đọc sau. */
export type BoxPlace = Extract<CitePlace, { kind: 'box' }>;

/** Trình xem đang ở chế độ chọn: chỗ đang chọn (để vẽ), báo chỗ mới. */
export interface PickProps {
  /** chỗ đang chọn; chưa chọn: null */
  picked: CitePlace | null;
  /** Báo chỗ vừa chọn. */
  onPick: (place: BoxPlace) => void;
}

/**
 * Bỏ mọi khoảng trắng, để so chữ giữa trình xem (ngắt dòng, chèn khoảng trắng tùy chỗ) và đoạn đã lưu.
 * @param text  chữ
 * @returns     chữ không còn khoảng trắng
 */
export const compactText = (text: string) => text.replace(/\s+/g, '');
