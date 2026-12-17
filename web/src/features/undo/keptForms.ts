/* Các hộp form của thao tác chờ 10 giây (docs/business-rules.md). Bấm lưu thì hộp ẩn đi chứ chưa bỏ; gửi xong hoặc hoàn tác thì bỏ,
   gửi lỗi thì hiện lại đúng như lúc bấm, ghi lí do. Hộp vẽ ở khung ứng dụng (FormModalHost) nên sang trang khác vẫn còn.
   FormModal thêm, đổi hộp · useSendForm đánh dấu hộp đang gửi · UndoProvider báo kết quả. */
import { useSyncExternalStore, type ReactNode } from 'react';

/** Một hộp form. */
export interface KeptForm {
  id: number;
  title: string;
  className: string | undefined;
  /** true: không có nút × (hộp bắt buộc điền) */
  hideCloseButton: boolean;
  children: ReactNode;
  /** nơi mở hộp đóng hộp */
  onClose: () => void;
  /** nơi mở hộp còn đang mở nó; false: hộp đã bấm lưu, tự bỏ lấy */
  attached: boolean;
  /** đang soạn · đã bấm lưu, đang chờ 10 giây hoặc đang gửi (ẩn) · gửi lỗi (hiện lại) */
  state: 'editing' | 'sending' | 'failed';
  /** vì sao gửi lỗi; chưa lỗi: null */
  problem: string | null;
}

let forms: readonly KeptForm[] = [];
let lastId = 0;
const listeners = new Set<() => void>();

/** Đổi danh sách hộp rồi báo cho nơi vẽ. */
function setForms(next: readonly KeptForm[]) {
  forms = next;
  listeners.forEach((listener) => listener());
}
const change = (id: number, changes: Partial<KeptForm>) => setForms(forms.map((form) => (form.id === id ? { ...form, ...changes } : form)));

/** Nghe danh sách hộp đổi (useSyncExternalStore). */
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** @returns các hộp đang có, mở trước ở đầu */
export const useKeptForms = () => useSyncExternalStore(subscribe, () => forms);

/** @returns số hộp đang có; chỉ vẽ lại khi thêm hoặc bỏ hộp (không vẽ lại khi nội dung hộp đổi) */
export const useKeptFormCount = () => useSyncExternalStore(subscribe, () => forms.length);

/** @returns id cho một hộp mới */
export const nextFormId = () => (lastId += 1);

/**
 * Thêm một hộp, hoặc đổi nội dung khi nơi mở hộp vẽ lại.
 * @param id       id hộp
 * @param content  tiêu đề, nội dung, cách đóng
 */
export function showForm(id: number, content: Pick<KeptForm, 'title' | 'className' | 'hideCloseButton' | 'children' | 'onClose'>) {
  if (forms.some((form) => form.id === id)) change(id, content);
  else setForms([...forms, { id, ...content, attached: true, state: 'editing', problem: null }]);
}

/** Bỏ hẳn một hộp. */
export const dropForm = (id: number) => setForms(forms.filter((form) => form.id !== id));

/** Nơi mở hộp đã đóng hộp (hoặc rời trang): hộp đã bấm lưu thì giữ, còn lại thì bỏ. */
export function detachForm(id: number) {
  if (forms.find((form) => form.id === id)?.state === 'editing') dropForm(id);
  else change(id, { attached: false });
}

/** Bấm Hủy, ×, nền mờ, Esc. */
export function closeForm(id: number) {
  const form = forms.find((one) => one.id === id);
  if (form?.attached) form.onClose();
  else dropForm(id);
}

/** Bỏ mọi hộp (rời khung ứng dụng, vd đăng xuất). */
export const dropAllForms = () => setForms([]);

/* ---------- Gửi ---------- */

/** Hộp đang bấm lưu: thao tác hẹn giờ ngay trong lúc này là của hộp đó. */
let submitting: { id: number; result: 'none' | 'sending' | 'refused' } | null = null;

/**
 * Bấm lưu: gọi phần hẹn giờ; thao tác được nhận thì hộp ẩn chờ kết quả. Mục đang chờ thao tác khác (không được nhận) thì hộp vẫn mở.
 * Không hẹn giờ gì (hộp con chỉ ghi vào form đang soạn) thì đóng như thường.
 * @param id      hộp
 * @param submit  phần hẹn giờ, chạy đồng bộ
 */
export function submitForm(id: number, submit: () => void) {
  submitting = { id, result: 'none' };
  try {
    submit();
  } finally {
    const { result } = submitting;
    submitting = null;
    const form = forms.find((one) => one.id === id);
    if (result === 'sending') {
      change(id, { state: 'sending' });
      if (form?.attached) form.onClose();
    } else if (result === 'none') closeForm(id);
  }
}

/**
 * Một thao tác vừa được hẹn giờ, hoặc bị từ chối: ghi cho hộp đang bấm lưu.
 * @param accepted  được nhận không
 * @returns         id hộp của thao tác; không phải từ hộp nào: null
 */
export function claimSubmittingForm(accepted: boolean): number | null {
  if (!submitting) return null;
  submitting.result = accepted ? 'sending' : 'refused';
  return submitting.id;
}

/** Gửi lỗi: hiện lại hộp, ghi lí do. */
export const failForm = (id: number, problem: string) => change(id, { state: 'failed', problem });
