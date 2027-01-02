/* Đưa loại đơn XMR về bản không cần trích minh chứng trong lúc test, để nộp thử bằng một tệp thường. */
import { MAIN_SEED_FORM_TYPE_ID, SCHOOL_FORM_TYPES_SEED } from '@ulaw/shared';
import type { PrismaService } from '../src/common/prisma.service';
import type { Prisma } from '../src/generated/prisma/client';

/**
 * Đổi nội dung phiên bản đang mở của XMR sang bản theo mẫu Word (chỉ có câu Tải tệp). Seed dev thì bảng học phần bật trích minh chứng.
 * @param prisma  kết nối database của test
 * @returns       hàm trả nội dung cũ, gọi lúc test xong
 */
export async function usePlainMainFormType(prisma: PrismaService): Promise<() => Promise<void>> {
  const { formTypeId, version, sections } = await prisma.formTypeVersion.findFirstOrThrow({ where: { formTypeId: MAIN_SEED_FORM_TYPE_ID, status: 'open' } });
  const save = async (content: Prisma.InputJsonValue) => {
    await prisma.formTypeVersion.update({ where: { formTypeId_version: { formTypeId, version } }, data: { sections: content } });
  };
  await save(SCHOOL_FORM_TYPES_SEED.find(({ id }) => id === formTypeId)!.sections as unknown as Prisma.InputJsonValue);
  return () => save(sections as Prisma.InputJsonValue);
}
