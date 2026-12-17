/* Luật đưa phiên bản đã khóa (Đang mở / Đã đóng) về Nháp: chỉ khi chưa có ai nộp đơn theo phiên bản đó.
   Trình soạn dùng để hiện mục "Chuyển sang Nháp"; API giả và backend dùng để kiểm tra lại lúc lưu. */
import { FORM_TYPE_MESSAGES } from '../api-contract/form-types';
import type { VersionStatusOf } from './form-types--schedule';

/** Lí do không đưa về Nháp được: còn là Nháp · không phải phiên bản mới nhất · đã có đơn nộp theo phiên bản này. */
export type RevertToDraftBlock = 'alreadyDraft' | 'notLatest' | 'hasForms';

/**
 * Xét một phiên bản có đưa về Nháp được không.
 * Chỉ phiên bản mới nhất: bản Nháp luôn là phiên bản mới nhất, nên loại đơn có bản Nháp khác thì phiên bản này không phải mới nhất.
 * @param versions           mọi phiên bản của loại đơn (số phiên bản, trạng thái)
 * @param version            số phiên bản muốn đưa về Nháp
 * @param versionsWithForms  các phiên bản đã có đơn nộp theo
 * @returns                  lí do không được; được thì null
 */
export function revertToDraftBlock(versions: readonly VersionStatusOf[], version: number, versionsWithForms: readonly number[]): RevertToDraftBlock | null {
  // Còn là Nháp thì không có gì để đưa về
  const target = versions.find((candidate) => candidate.version === version);
  if (!target || target.status === 'draft') return 'alreadyDraft';

  // Chỉ phiên bản mới nhất, chưa có đơn nộp theo
  const latestVersion = Math.max(...versions.map((candidate) => candidate.version));
  if (version !== latestVersion) return 'notLatest';
  if (versionsWithForms.includes(version)) return 'hasForms';
  return null;
}

/** Câu báo (409) theo lí do không đưa về Nháp được. */
export const REVERT_TO_DRAFT_BLOCK_MESSAGE: Record<RevertToDraftBlock, string> = {
  alreadyDraft: FORM_TYPE_MESSAGES.draftNotLocked,
  notLatest: FORM_TYPE_MESSAGES.revertNotLatest,
  hasForms: FORM_TYPE_MESSAGES.revertHasForms,
};
