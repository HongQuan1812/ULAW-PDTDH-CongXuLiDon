/* Số chỗ đã dùng của các lựa chọn có giới hạn số lượng, đếm từ các đơn cùng phiên bản loại đơn (luật ở shared: forms--option-limits.ts).
   Trang nộp đơn dùng để khóa lựa chọn đã đủ; nộp / sửa đơn dùng để kiểm tra lại trong transaction. */
import {
  ANSWER_MESSAGES,
  FORM_STATUSES,
  countLimitedChoices,
  findOverLimitChoice,
  hasOptionLimits,
  sumOptionUsage,
  takesOptionSlots,
  type FormAnswers,
  type FormSection,
  type OptionUsage,
} from '@ulaw/shared';
import { ApiException } from '../common/api-exception';
import type { Prisma } from '../generated/prisma/client';

/** Phiên bản loại đơn cần đếm. */
export interface FormTypeVersionRef {
  formTypeId: string;
  version: number;
  /** Các phần của phiên bản đó (mọi đơn cùng phiên bản có cùng cấu trúc) */
  sections: readonly FormSection[];
}

/**
 * Đếm số chỗ các đơn cùng phiên bản đã dùng (trừ đơn Từ chối).
 * @param db           kết nối database, hoặc transaction đang chạy
 * @param target       phiên bản loại đơn
 * @param excludeCode  mã đơn không tính (đơn đang sửa); nộp mới thì null
 * @returns            số chỗ đã dùng; loại đơn không có lựa chọn giới hạn thì {} (không đọc database)
 */
export async function countOptionUsage(db: Prisma.TransactionClient, target: FormTypeVersionRef, excludeCode: string | null): Promise<OptionUsage> {
  if (!hasOptionLimits(target.sections)) return {};
  const rows = await db.form.findMany({
    where: {
      formTypeId: target.formTypeId,
      formTypeVersion: target.version,
      status: { in: FORM_STATUSES.filter(takesOptionSlots) },
      ...(excludeCode ? { code: { not: excludeCode } } : {}),
    },
    select: { answers: true },
  });
  return sumOptionUsage(rows.map((row) => countLimitedChoices(target.sections, row.answers as unknown as FormAnswers)));
}

/**
 * Kiểm tra lá đơn không vượt số lượng tối đa của lựa chọn nào. Gọi trong transaction lưu đơn:
 * khóa theo phiên bản loại đơn tới hết transaction, để hai đơn lưu cùng lúc không cùng lấy chỗ cuối.
 * @param transaction  transaction đang lưu đơn
 * @param target       phiên bản loại đơn của lá đơn
 * @param answers      câu trả lời sẽ lưu
 * @param excludeCode  mã đơn đang sửa (không đếm câu trả lời cũ của nó); nộp mới thì null
 * @throws             409 với ANSWER_MESSAGES.optionFull khi có lựa chọn đã đủ
 */
export async function assertOptionSlotsFree(
  transaction: Prisma.TransactionClient,
  target: FormTypeVersionRef,
  answers: FormAnswers,
  excludeCode: string | null,
): Promise<void> {
  if (!hasOptionLimits(target.sections)) return;
  await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`option-slots:${target.formTypeId}-${target.version}`}))`;
  const usedByOthers = await countOptionUsage(transaction, target, excludeCode);
  const overLimit = findOverLimitChoice(target.sections, answers, usedByOthers);
  if (overLimit) throw new ApiException(409, ANSWER_MESSAGES.optionFull(overLimit.questionLabel, overLimit.option));
}
