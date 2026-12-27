/* Ảnh sạch của từng trang (đã đưa chữ về cỡ chuẩn, làm phẳng nền, xóa đường kẻ bảng, khử nhiễu), giữ tạm để mỗi trang chỉ xử lí một lần.
   Nằm ở UPLOAD_DIR/clean-pages/<tên tệp gốc trên ổ đĩa>/<trang>.png, kèm <trang>.grid.png (mặt nạ đường kẻ) và <trang>.cells.json (các ô ai-vietocr tách sẵn), khi bật VietOCR: đi theo tệp gốc, xóa tệp gốc ở đâu thì mất theo ở đó (FileStorageService.remove).
   Giờ sửa của thư mục là lần dùng cuối. Mất lúc nào cũng được: làm lại từ tệp gốc. */
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import { AppConfig } from '../config/app-config';
import type { PageCells } from '../ocr/frame/cells-in-frame';

/** Thư mục ảnh sạch trong UPLOAD_DIR; bản sao lưu bỏ qua thư mục này. */
export const CLEAN_PAGES_FOLDER = 'clean-pages';

/** Tên tệp gốc hợp lệ để đặt tên thư mục (FileStorageService đặt tên ngẫu nhiên, giữ đuôi): không có dấu ngăn thư mục, không phải '.', '..'. */
const SAFE_NAME = /^[\w-][\w.-]*$/;

@Injectable()
export class CleanPagesService {
  private readonly logger = new Logger(CleanPagesService.name);

  /** @param config  cho biết thư mục lưu tệp */
  constructor(private readonly config: AppConfig) {}

  /** @returns  thư mục chứa ảnh sạch của mọi tệp */
  private rootFolder(): string {
    return join(resolve(this.config.uploadDir), CLEAN_PAGES_FOLDER);
  }

  /**
   * Thư mục ảnh sạch của một tệp.
   * @param storagePath  chỗ lưu tệp gốc (tương đối trong UPLOAD_DIR)
   * @returns            đường dẫn tuyệt đối; tên tệp lạ: null (không giữ ảnh sạch)
   */
  private folderOf(storagePath: string): string | null {
    return SAFE_NAME.test(storagePath) ? join(this.rootFolder(), storagePath) : null;
  }

  /**
   * Lấy ảnh sạch của một trang, tính lại hạn.
   * @param storagePath  chỗ lưu tệp gốc
   * @param page         trang, đếm từ 1
   * @returns            ảnh PNG; không có: null
   */
  async read(storagePath: string, page: number): Promise<Buffer | null> {
    const folder = this.folderOf(storagePath);
    if (!folder) return null;
    const cleanPage = await readFile(join(folder, `${page}.png`)).catch(() => null);
    if (cleanPage) await this.touch(storagePath);
    return cleanPage;
  }

  /**
   * Giữ ảnh sạch của một trang. Không ghi được thì ghi nhật kí rồi thôi: lần sau làm lại.
   * @param storagePath  chỗ lưu tệp gốc
   * @param page         trang, đếm từ 1
   * @param cleanPage    ảnh PNG
   */
  async save(storagePath: string, page: number, cleanPage: Buffer): Promise<void> {
    await this.writeKept(storagePath, `${page}.png`, cleanPage);
  }

  /**
   * Lấy mặt nạ đường kẻ của một trang (để tách ô lại khi lần tách lúc tải lên lỗi).
   * @param storagePath  chỗ lưu tệp gốc
   * @param page         trang, đếm từ 1
   * @returns            ảnh PNG; không có: null
   */
  async readGrid(storagePath: string, page: number): Promise<Buffer | null> {
    const folder = this.folderOf(storagePath);
    return folder ? readFile(join(folder, `${page}.grid.png`)).catch(() => null) : null;
  }

  /**
   * Giữ mặt nạ đường kẻ của một trang, cạnh ảnh sạch.
   * @param storagePath  chỗ lưu tệp gốc
   * @param page         trang, đếm từ 1
   * @param grid         ảnh PNG
   */
  async saveGrid(storagePath: string, page: number, grid: Buffer): Promise<void> {
    await this.writeKept(storagePath, `${page}.grid.png`, grid);
  }

  /**
   * Lấy các ô đã tách của một trang (cùng hạn với ảnh sạch, không tính lại hạn: đọc khung đã tính qua read).
   * @param storagePath  chỗ lưu tệp gốc
   * @param page         trang, đếm từ 1
   * @returns            các ô; chưa tách, tệp hỏng: null
   */
  async readCells(storagePath: string, page: number): Promise<PageCells | null> {
    const folder = this.folderOf(storagePath);
    if (!folder) return null;
    const content = await readFile(join(folder, `${page}.cells.json`), 'utf8').catch(() => null);
    try {
      return content ? (JSON.parse(content) as PageCells) : null;
    } catch {
      return null;
    }
  }

  /**
   * Giữ các ô đã tách của một trang, cạnh ảnh sạch. Không ghi được thì ghi nhật kí rồi thôi: lần sau tách lại.
   * @param storagePath  chỗ lưu tệp gốc
   * @param page         trang, đếm từ 1
   * @param cells        các ô
   */
  async saveCells(storagePath: string, page: number, cells: PageCells): Promise<void> {
    await this.writeKept(storagePath, `${page}.cells.json`, Buffer.from(JSON.stringify(cells)));
  }

  /**
   * Ghi một tệp vào thư mục ảnh sạch của tệp gốc. Không ghi được thì ghi nhật kí rồi thôi.
   * @param storagePath  chỗ lưu tệp gốc
   * @param fileName     tên tệp trong thư mục, vd '1.png'
   * @param content      nội dung
   */
  private async writeKept(storagePath: string, fileName: string, content: Buffer): Promise<void> {
    const folder = this.folderOf(storagePath);
    if (!folder) return;
    try {
      // Ghi ra tên khác rồi đổi tên: người đọc không gặp tệp ghi dở
      await mkdir(folder, { recursive: true });
      const partialPath = join(folder, `${randomUUID()}.partial`);
      await writeFile(partialPath, content);
      await rename(partialPath, join(folder, fileName));
    } catch (error) {
      this.logger.warn(`Không giữ được ${fileName} của ảnh sạch: ${String(error)}`);
    }
  }

  /**
   * Vừa dùng tới tệp: tính lại hạn cho ảnh sạch. Tệp không có ảnh sạch thì bỏ qua.
   * @param storagePath  chỗ lưu tệp gốc
   */
  async touch(storagePath: string): Promise<void> {
    const folder = this.folderOf(storagePath);
    const now = new Date();
    if (folder) await utimes(folder, now, now).catch(() => undefined);
  }

  /**
   * Xóa ảnh sạch của một tệp. Không có thì bỏ qua.
   * @param storagePath  chỗ lưu tệp gốc
   */
  async remove(storagePath: string): Promise<void> {
    const folder = this.folderOf(storagePath);
    if (folder) await rm(folder, { recursive: true, force: true });
  }

  /**
   * Xóa ảnh sạch của nhiều tệp, bỏ qua tệp không xóa được (bộ dọn quá hạn sẽ xóa sau).
   * @param storagePaths  chỗ lưu các tệp gốc
   */
  async removeQuietly(storagePaths: readonly string[]): Promise<void> {
    await Promise.all(storagePaths.map((storagePath) => this.remove(storagePath).catch(() => undefined)));
  }

  /**
   * Xóa ảnh sạch không ai dùng từ một thời điểm.
   * @param moment  dùng lần cuối trước lúc này thì xóa
   */
  async removeUnusedSince(moment: Date): Promise<void> {
    const names = await readdir(this.rootFolder()).catch(() => []);
    for (const name of names) {
      const folder = join(this.rootFolder(), name);
      const lastUsedAt = await stat(folder).then((info) => info.mtime, () => null);
      if (lastUsedAt && lastUsedAt < moment) await rm(folder, { recursive: true, force: true });
    }
  }
}
