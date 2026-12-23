/* Link nộp đơn của loại đơn (shared/src/api-contract/submit-links.ts): mỗi loại đơn nhiều nhất một link, mã ngẫu nhiên;
   tạo link mới thì thay mã, link cũ thôi dùng; tắt link thì xóa dòng. Mở link chỉ trả mã loại đơn để giao diện mở trang nộp đơn. */
import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  FORM_TYPE_MESSAGES,
  SUBMIT_LINK_DURATION_DAYS,
  SUBMIT_LINK_MESSAGES,
  toVietnamTime,
  type FormTypeSubmitLinkResponse,
  type OpenSubmitLinkResponse,
  type SubmitLinkDuration,
} from '@ulaw/shared';
import { ApiException } from '../common/api-exception';
import { PrismaService } from '../common/prisma.service';

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class SubmitLinksService {
  /** @param prisma  đọc, ghi link nộp đơn */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Link đang dùng của loại đơn (guard đã kiểm quyền manageFormTypes).
   * @param formTypeId  mã loại đơn
   * @returns           link; chưa có hoặc đã hết hạn: null
   * @throws            404 không có loại đơn
   */
  async findLink(formTypeId: string): Promise<FormTypeSubmitLinkResponse> {
    await this.assertFormTypeExists(formTypeId);
    const link = await this.prisma.formTypeSubmitLink.findUnique({ where: { formTypeId } });
    if (!link || isExpired(link.expiresAt)) return { link: null };
    return { link: { code: link.code, expiresAt: link.expiresAt ? toVietnamTime(link.expiresAt) : null } };
  }

  /**
   * Tạo link mới cho loại đơn, thay link cũ (guard đã kiểm quyền manageFormTypes).
   * @param formTypeId  mã loại đơn
   * @param duration    hạn chọn ở hộp Link nộp đơn
   * @returns           link vừa tạo
   * @throws            404 không có loại đơn
   */
  async createLink(formTypeId: string, duration: SubmitLinkDuration): Promise<FormTypeSubmitLinkResponse> {
    await this.assertFormTypeExists(formTypeId);

    // Mã ngẫu nhiên dài, không đoán được; hạn tính từ lúc tạo
    const code = randomBytes(18).toString('base64url');
    const days = SUBMIT_LINK_DURATION_DAYS[duration];
    const expiresAt = days === null ? null : new Date(Date.now() + days * DAY_MS);
    const columns = { code, expiresAt, createdAt: new Date() };

    await this.prisma.formTypeSubmitLink.upsert({ where: { formTypeId }, create: { formTypeId, ...columns }, update: columns });
    return this.findLink(formTypeId);
  }

  /**
   * Tắt link của loại đơn (guard đã kiểm quyền manageFormTypes). Không có link thì thôi.
   * @param formTypeId  mã loại đơn
   */
  async deleteLink(formTypeId: string): Promise<void> {
    await this.prisma.formTypeSubmitLink.deleteMany({ where: { formTypeId } });
  }

  /**
   * Mở link: loại đơn của link, để giao diện mở trang nộp đơn.
   * @param code  mã trong link
   * @returns     mã loại đơn
   * @throws      404 không có, hết hạn, bị tắt
   */
  async openLink(code: string): Promise<OpenSubmitLinkResponse> {
    const link = await this.prisma.formTypeSubmitLink.findUnique({ where: { code } });
    if (!link || isExpired(link.expiresAt)) throw new ApiException(404, SUBMIT_LINK_MESSAGES.expired);
    return { formTypeId: link.formTypeId };
  }

  /**
   * Báo 404 khi loại đơn không còn (vd người khác vừa xóa).
   * @param formTypeId  mã loại đơn
   * @throws            404 không có loại đơn
   */
  private async assertFormTypeExists(formTypeId: string): Promise<void> {
    const formType = await this.prisma.formType.findUnique({ where: { id: formTypeId }, select: { id: true } });
    if (!formType) throw new ApiException(404, FORM_TYPE_MESSAGES.notFound);
  }
}

/**
 * Link đã hết hạn chưa.
 * @param expiresAt  giờ hết hạn; Không hết hạn: null
 * @returns          true khi đã qua giờ hết hạn
 */
function isExpired(expiresAt: Date | null): boolean {
  return expiresAt !== null && expiresAt.getTime() <= Date.now();
}
