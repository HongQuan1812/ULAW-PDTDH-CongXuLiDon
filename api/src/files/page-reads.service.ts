/* Kết quả máy đọc cả trang (vị trí ô, chữ, độ tự tin) của từng tệp, đọc một lần lúc tải lên; kéo khung chỉ tra kết quả này.
   Nằm ở UPLOAD_DIR/page-reads/<tên tệp gốc trên ổ đĩa>/<trang>.json, đi theo tệp gốc: xóa tệp gốc ở đâu thì mất theo ở đó (FileStorageService.remove), gửi đơn thì giữ cùng tệp của đơn. */
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import { AppConfig } from '../config/app-config';
import type { PageRead } from '../ocr/frame/cells-in-frame';

/** Thư mục kết quả đọc trong UPLOAD_DIR. */
export const PAGE_READS_FOLDER = 'page-reads';

/** Tên tệp gốc hợp lệ để đặt tên thư mục (FileStorageService đặt tên ngẫu nhiên, giữ đuôi): không có dấu ngăn thư mục, không phải '.', '..'. */
const SAFE_NAME = /^[\w-][\w.-]*$/;

@Injectable()
export class PageReadsService {
  private readonly logger = new Logger(PageReadsService.name);

  /** @param config  cho biết thư mục lưu tệp */
  constructor(private readonly config: AppConfig) {}

  /**
   * Thư mục kết quả đọc của một tệp.
   * @param storagePath  chỗ lưu tệp gốc (tương đối trong UPLOAD_DIR)
   * @returns            đường dẫn tuyệt đối; tên tệp lạ: null (không lưu kết quả)
   */
  private folderOf(storagePath: string): string | null {
    return SAFE_NAME.test(storagePath) ? join(resolve(this.config.uploadDir), PAGE_READS_FOLDER, storagePath) : null;
  }

  /**
   * Lấy kết quả đọc của một trang.
   * @param storagePath  chỗ lưu tệp gốc
   * @param page         trang, đếm từ 1
   * @returns            kết quả; chưa đọc, tệp hỏng, đọc từ trước khi lưu các bảng của trang (nhãn kiểu cũ): null, nơi gọi đọc lại
   */
  async read(storagePath: string, page: number): Promise<PageRead | null> {
    const folder = this.folderOf(storagePath);
    if (!folder) return null;
    try {
      const pageRead = JSON.parse(await readFile(join(folder, `${page}.json`), 'utf8')) as PageRead;
      return Array.isArray(pageRead.tables) ? pageRead : null;
    } catch {
      return null;
    }
  }

  /**
   * Lấy kết quả đọc của mọi trang đã đọc của một tệp.
   * @param storagePath  chỗ lưu tệp gốc
   * @returns            các trang kèm số trang; chưa đọc trang nào: []
   */
  async readAll(storagePath: string): Promise<{ page: number; pageRead: PageRead }[]> {
    const folder = this.folderOf(storagePath);
    const names = folder ? await readdir(folder).catch((): string[] => []) : [];
    const pages = names.flatMap((name) => /^(\d+)\.json$/.exec(name)?.[1] ?? []).map(Number).sort((a, b) => a - b);
    const reads = await Promise.all(pages.map(async (page) => ({ page, pageRead: await this.read(storagePath, page) })));
    return reads.flatMap(({ page, pageRead }) => (pageRead ? [{ page, pageRead }] : []));
  }

  /**
   * Lưu kết quả đọc của một trang. Không ghi được thì ghi nhật kí rồi thôi: lúc kéo khung đọc lại từ tệp gốc.
   * @param storagePath  chỗ lưu tệp gốc
   * @param page         trang, đếm từ 1
   * @param pageRead     kết quả
   */
  async save(storagePath: string, page: number, pageRead: PageRead): Promise<void> {
    const folder = this.folderOf(storagePath);
    if (!folder) return;
    try {
      // Ghi ra tên khác rồi đổi tên: người đọc không gặp tệp ghi dở
      await mkdir(folder, { recursive: true });
      const partialPath = join(folder, `${randomUUID()}.partial`);
      await writeFile(partialPath, JSON.stringify(pageRead));
      await rename(partialPath, join(folder, `${page}.json`));
    } catch (error) {
      this.logger.warn(`Không lưu được kết quả đọc trang ${page}: ${String(error)}`);
    }
  }

  /**
   * Xóa kết quả đọc của một tệp. Không có thì bỏ qua.
   * @param storagePath  chỗ lưu tệp gốc
   */
  async remove(storagePath: string): Promise<void> {
    const folder = this.folderOf(storagePath);
    if (folder) await rm(folder, { recursive: true, force: true });
  }
}
