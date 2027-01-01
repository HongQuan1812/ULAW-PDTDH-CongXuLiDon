/* Đọc chữ trong tệp cho đoạn trích minh chứng.
   Tải lên (processUploadedPage), mỗi trang một lượt: 1 làm sạch (clean/), tách ô (split/) · 2 đo cách chụp trên ảnh gốc (photo/), xem các dòng có dính nhau không; nghiêng, chữ quá nhỏ, dính dòng thì dừng, khỏi đọc · 3 đọc thử vài ô, trang ngược đầu thì xoay cả trang rồi tách lại (frame/upside-down.ts); ai-vietocr đọc cả trang, gắn nhãn minh chứng cho từng ô (labels/) · 4 đo chất lượng từ chính chữ vừa đọc (quality/) · đạt thì lưu kết quả theo tệp (PageReadsService), kèm cảnh báo nếu mờ, tối.
   Ảnh sạch chỉ nằm trong bộ nhớ lúc chạy, không lưu. Kéo khung (readRegion): tra kết quả đã lưu, không đọc lại, nối bảng bị cắt với các trang, tệp khác (labels/join-tables.ts); tệp chưa có kết quả thì đọc cả trang từ tệp gốc một lần rồi lưu.
   PDF: poppler (pdf/, cài trong image, xem api/Dockerfile). Trang scan đổi thành ảnh rồi đi đúng các bước trên; trang chữ thì lấy chữ có sẵn (pdf/read-text-page.ts), không gọi ai-vietocr, không đo, kết quả lưu cùng dạng. */
import { Injectable, Logger } from '@nestjs/common';
import { OCR_MESSAGES, type OcrCheckResult, type OcrPageResult, type OcrRegion, type OcrRegionResult } from '@ulaw/shared';
import sharp from 'sharp';
import { ApiException } from '../common/api-exception';
import { FileStorageService } from '../files/file-storage.service';
import { PageReadsService } from '../files/page-reads.service';
import { measurePhoto } from './photo/measure-photo';
import { measurePage } from './quality/page-quality';
import { photoIssues, photoWarnings, readingIssue } from './quality/page-verdict';
import { pdfTextPages, renderPdfPage, withPdfFile } from './pdf/pdf-pages';
import { readTextPage } from './pdf/read-text-page';
import type { PdfWord } from './pdf/pdf-words';
import { normalizeImage, prepareImage, type PreparedPage } from './clean/clean-page';
import { toPlane } from './clean/to-plane';
import { cellsInFrame, frameInReading, joinRows, machineCells, type PageCells, type LabelledCell, type PageRead, type ReadCell } from './frame/cells-in-frame';
import { labelCells } from './labels/label-cells';
import { hasUnnamedTable, withJoinedLabels } from './labels/join-tables';
import { AiVietocrClientService } from './frame/ai-vietocr-client.service';
import { isUpsideDown, probeBoxes, turnedOver } from './frame/upside-down';
import { splitPageInWorker } from './split/split-page-in-worker';

/** Số ảnh đọc cùng lúc, mỗi ảnh một nhân CPU; ảnh khác xếp hàng để các việc khác của cổng không bị chậm. */
const PARALLEL_READS = 2;

/** Độ phân giải đổi trang PDF thành ảnh, để đo và để đọc: chữ cỡ 12 gần cỡ chuẩn của bộ xử lí ảnh. */
const PAGE_DPI = 300;

/** Các byte đầu của tệp JPG, PNG, PDF. */
const IMAGE_SIGNATURES = [Buffer.from([0xff, 0xd8, 0xff]), Buffer.from([0x89, 0x50, 0x4e, 0x47])];
const PDF_SIGNATURE = Buffer.from('%PDF-');

/** Kết quả kiểm một trang, chưa kèm số trang và loại trang. */
type PageVerdict = Pick<OcrPageResult, 'issues' | 'warnings'>;

/**
 * Loại tệp theo nội dung (không tin đuôi tệp).
 * @param content  nội dung tệp; không có tệp: null
 * @returns        'image' JPG / PNG · 'pdf' · không phải hai loại này: null
 */
export function ocrFileKind(content: Buffer | null): 'image' | 'pdf' | null {
  if (!content) return null;
  const startsWith = (signature: Buffer) => content.subarray(0, signature.length).equals(signature);
  if (IMAGE_SIGNATURES.some(startsWith)) return 'image';
  return startsWith(PDF_SIGNATURE) ? 'pdf' : null;
}

/** Trang đã làm sạch, đã tách ô, chưa đọc. */
interface SplitPage extends PreparedPage {
  page: PageCells;
  /** Ảnh sạch theo hướng đọc: trang dọc thì đã xoay trái 90° */
  reading: Buffer;
  /** Phần chữ nằm trong các ô dính nhiều dòng (0–100) */
  mergedLines: number;
}

@Injectable()
export class OcrService {
  private readonly logger = new Logger(OcrService.name);
  private running = 0;
  /** Các ảnh đang chờ tới lượt. */
  private readonly waiting: (() => void)[] = [];
  /** Các trang đang đọc lại từ tệp gốc, theo '<chỗ lưu tệp>/<trang>'. */
  private readonly rereading = new Map<string, Promise<PageRead>>();

  /**
   * @param storage    đọc tệp gốc
   * @param pageReads  lưu kết quả đọc của từng trang
   * @param aiVietocr  gọi ai-vietocr: đọc ô
   */
  constructor(
    private readonly storage: FileStorageService,
    private readonly pageReads: PageReadsService,
    private readonly aiVietocr: AiVietocrClientService,
  ) {}

  /**
   * Đọc và đo chất lượng một tệp tạm lúc người nộp chọn: ảnh đo một trang; PDF đọc từng trang, trang chữ đạt sẵn, trang scan đổi thành ảnh rồi đo.
   * Gặp trang không đạt thì dừng, không đo các trang sau (tệp đã không nhận).
   * @param storagePath     chỗ lưu tệp
   * @param onPageMeasured  gọi sau mỗi trang PDF (tệp nhiều trang đọc lâu: tính lại hạn của tệp tạm)
   * @returns               lí do không nhận, cảnh báo của các trang đã đo
   * @throws        ApiException 422 không phải JPG / PNG / PDF, tệp hỏng · 503 ai-vietocr chưa bật, tắt hoặc lỗi, chưa cài poppler, đọc quá lâu
   */
  async check(storagePath: string, onPageMeasured: () => Promise<unknown>): Promise<OcrCheckResult> {
    const { kind, content } = await this.readOriginal(storagePath);
    if (kind === 'image') return { pages: [{ page: 1, kind: 'image', ...(await this.inQueue(() => this.processUploadedPage(storagePath, 1, content))) }] };

    return withPdfFile(content, async (pdfPath) => {
      const pages: OcrPageResult[] = [];
      for (const [index, pageWords] of (await pdfTextPages(pdfPath)).entries()) {
        const page = index + 1;
        if (pageWords) await this.inQueue(async () => this.savePageRead(storagePath, page, await this.readPdfTextPage(pdfPath, page, pageWords)));
        const verdict: PageVerdict = pageWords ? { issues: [], warnings: [] } : await this.inQueue(async () => this.processUploadedPage(storagePath, page, await renderPdfPage(pdfPath, page, PAGE_DPI)));
        pages.push({ page, kind: pageWords ? 'text' : 'scan', ...verdict });
        await onPageMeasured();
        if (verdict.issues.length) break;
      }
      if (!pages.length) throw new ApiException(422, OCR_MESSAGES[422]);
      return { pages };
    });
  }

  /**
   * Chữ và các ô (kèm nhãn minh chứng) trong khung người nộp kéo trên ảnh / trang PDF, tra từ kết quả đọc cả trang (frame/cells-in-frame.ts).
   * Góc người nộp xoay không cần: lúc đọc đã tự nhận trang dọc, trang ngược đầu.
   * @param storagePath  chỗ lưu tệp (tệp tạm, hoặc tệp của đơn)
   * @param region       trang, khung
   * @param besidePaths  các tệp nộp cùng chỗ: trang không in header mượn tên cột của bảng ở đó
   * @returns            chữ trong khung, mỗi hàng trên ảnh một dòng, và các ô; không có ô chữ nào: '', []
   * @throws             như ensurePageRead
   */
  async readRegion(storagePath: string, region: OcrRegion, besidePaths: readonly string[] = []): Promise<OcrRegionResult> {
    const pageRead = await this.ensurePageRead(storagePath, region.page);
    const picked = cellsInFrame(await this.joinedCells(pageRead, storagePath, region.page, besidePaths), frameInReading(region.box, pageRead));
    return { text: joinRows(picked), cells: machineCells(picked, pageRead) };
  }

  /**
   * Các ô của một trang, phần bảng không có header thì mượn tên cột ở các trang khác đã đọc. Trang chưa đọc thì bỏ qua, không đọc thêm.
   * @param pageRead     trang đang xem
   * @param storagePath  tệp chứa trang
   * @param page         trang, đếm từ 1
   * @param besidePaths  các tệp nộp cùng chỗ
   * @returns            các ô, kèm nhãn sau khi nối
   */
  private async joinedCells(pageRead: PageRead, storagePath: string, page: number, besidePaths: readonly string[]): Promise<LabelledCell[]> {
    if (!hasUnnamedTable(pageRead)) return pageRead.cells;
    const ownPages = await this.pageReads.readAll(storagePath);
    const besidePages = await Promise.all(besidePaths.filter((path) => path !== storagePath).map((path) => this.pageReads.readAll(path)));
    const others = [...ownPages.filter((own) => own.page !== page), ...besidePages.flat()];
    return withJoinedLabels(pageRead, others.map((other) => other.pageRead));
  }

  /**
   * Kết quả đọc của một trang: đã lưu thì lấy ra; chưa có (tệp nộp từ trước khi có bước đọc cả trang, mất trên ổ đĩa) thì đọc từ tệp gốc rồi lưu.
   * Nhiều khung cùng cần một trang thì chỉ đọc một lần.
   * @param storagePath  chỗ lưu tệp
   * @param page         trang, đếm từ 1; ảnh: 1
   * @returns            kết quả đọc
   * @throws             ApiException 422 không phải JPG / PNG / PDF, tệp hỏng, không có trang đó · 503 chưa bật VietOCR, dịch vụ tắt, lỗi
   */
  private async ensurePageRead(storagePath: string, page: number): Promise<PageRead> {
    const pageKey = `${storagePath}/${page}`;
    const running = this.rereading.get(pageKey);
    if (running) return running;

    const rereading = (async () => {
      const kept = await this.pageReads.read(storagePath, page);
      if (kept) return kept;
      return this.inQueue(async () => {
        const pageRead = await this.readFromOriginal(storagePath, page);
        await this.savePageRead(storagePath, page, pageRead);
        return pageRead;
      });
    })();
    this.rereading.set(pageKey, rereading);
    try {
      return await rereading;
    } finally {
      this.rereading.delete(pageKey);
    }
  }

  /**
   * Đọc tệp gốc.
   * @param storagePath  chỗ lưu tệp
   * @returns            nội dung, loại tệp
   * @throws             ApiException 422 tệp mất, không phải JPG / PNG / PDF
   */
  private async readOriginal(storagePath: string): Promise<{ content: Buffer; kind: 'image' | 'pdf' }> {
    const content = await this.storage.read(storagePath);
    const kind = ocrFileKind(content);
    if (!content || !kind) throw new ApiException(422, OCR_MESSAGES[422]);
    return { content, kind };
  }

  /**
   * Đọc một trang từ tệp gốc, không đo chất lượng.
   * @param storagePath  chỗ lưu tệp
   * @param page         trang, đếm từ 1; ảnh: 1
   * @returns            kết quả đọc
   * @throws             như ensurePageRead
   */
  private async readFromOriginal(storagePath: string, page: number): Promise<PageRead> {
    const { content, kind } = await this.readOriginal(storagePath);
    if (kind === 'image') {
      if (page !== 1) throw new ApiException(422, OCR_MESSAGES[422]);
      return this.readPicture(content);
    }
    return withPdfFile(content, async (pdfPath) => {
      // Không có trang đó thì renderPdfPage báo 422
      const pageWords = (await pdfTextPages(pdfPath))[page - 1];
      return pageWords ? this.readPdfTextPage(pdfPath, page, pageWords) : this.readPicture(await renderPdfPage(pdfPath, page, PAGE_DPI));
    });
  }

  /**
   * Đọc một trang chữ của PDF.
   * @param pdfPath    đường dẫn tệp PDF (withPdfFile)
   * @param page       trang, đếm từ 1
   * @param pageWords  các từ trong lớp chữ của trang (pdfTextPages)
   * @returns          kết quả đọc
   */
  private async readPdfTextPage(pdfPath: string, page: number, pageWords: readonly PdfWord[]): Promise<PageRead> {
    return readTextPage(await renderPdfPage(pdfPath, page, PAGE_DPI), PAGE_DPI, pageWords);
  }

  /**
   * Đọc một trang từ hình bằng ai-vietocr, không đo chất lượng.
   * @param pageImage  ảnh JPG / PNG của trang
   * @returns          kết quả đọc
   * @throws           ApiException 422 ảnh hỏng · 503 chưa bật VietOCR, dịch vụ tắt, lỗi
   */
  private async readPicture(pageImage: Buffer): Promise<PageRead> {
    return this.readWholePage(await this.turnUpright(await this.splitPage(await prepareImage(await this.normalizedPage(pageImage)))));
  }

  /**
   * Chạy một việc đọc ảnh khi tới lượt (tối đa PARALLEL_READS việc cùng lúc).
   * @param task  việc đọc
   * @returns     kết quả của task
   */
  private async inQueue<T>(task: () => Promise<T>): Promise<T> {
    // Hết chỗ thì đợi; việc xong nhường thẳng chỗ của mình cho việc chờ đầu tiên
    if (this.running >= PARALLEL_READS) await new Promise<void>((resolve) => this.waiting.push(resolve));
    else this.running++;
    try {
      return await task();
    } finally {
      const next = this.waiting.shift();
      if (next) next();
      else this.running--;
    }
  }

  /**
   * Ảnh hỏng, không mở được: ghi nhật kí rồi báo 422.
   * @param error  lỗi của sharp
   * @throws       ApiException 422
   */
  private cannotOpen(error: unknown): never {
    this.logger.warn(`Không mở được ảnh: ${String(error)}`);
    throw new ApiException(422, OCR_MESSAGES[422]);
  }

  /**
   * Đưa chữ của ảnh cả trang về cỡ chuẩn, chưa làm sạch.
   * @param pageImage  ảnh JPG / PNG
   * @returns          ảnh đã đổi cỡ
   * @throws           ApiException 422 ảnh hỏng
   */
  private normalizedPage(pageImage: Buffer): Promise<Buffer> {
    return normalizeImage(pageImage).catch((error: unknown) => this.cannotOpen(error));
  }

  /**
   * Xử lí một trang lúc tải lên: làm sạch, tách ô · đo cách chụp trên ảnh gốc, các dòng dính nhau · đọc cả trang, gắn nhãn · đo chất lượng từ chữ vừa đọc · đạt thì lưu kết quả đọc.
   * @param storagePath  chỗ lưu tệp gốc
   * @param page         trang, đếm từ 1; ảnh: 1
   * @param pageImage    ảnh JPG / PNG của trang
   * @returns            lí do không nhận, cảnh báo
   * @throws             như check
   */
  private async processUploadedPage(storagePath: string, page: number, pageImage: Buffer): Promise<PageVerdict> {
    const prepared = await prepareImage(await this.normalizedPage(pageImage));
    const split = await this.splitPage(prepared);
    const firstPhoto = await measurePhoto(pageImage, split.page);
    const issues = photoIssues(firstPhoto, split.mergedLines);
    if (issues.length) return { issues, warnings: [] };

    // Xoay lại thì các ô đã tách lại, số đo theo từng ô phải đo theo ô mới
    const upright = await this.turnUpright(split);
    const photo = upright.page.upsideDown ? await measurePhoto(await sharp(pageImage).autoOrient().rotate(180).toBuffer(), upright.page) : firstPhoto;
    const pageRead = await this.readWholePage(upright);
    const issue = readingIssue(await measurePage(pageRead, upright.clean));
    if (issue) return { issues: [issue], warnings: [] };
    await this.savePageRead(storagePath, page, pageRead);
    return { issues: [], warnings: photoWarnings(photo, pageRead.cells) };
  }

  /**
   * Lưu kết quả đọc một trang theo tệp gốc; tệp gốc bị gỡ trong lúc đọc thì bỏ luôn kết quả vừa lưu.
   * @param storagePath  chỗ lưu tệp gốc
   * @param page         trang, đếm từ 1; ảnh: 1
   * @param pageRead     kết quả đọc
   */
  private async savePageRead(storagePath: string, page: number, pageRead: PageRead): Promise<void> {
    await this.pageReads.save(storagePath, page, pageRead);
    if (!(await this.storage.exists(storagePath))) await this.pageReads.remove(storagePath);
  }

  /**
   * ai-vietocr tắt, lỗi, quá lâu: ghi nhật kí rồi báo 503.
   * @param error  lỗi lúc gọi ai-vietocr
   * @throws       ApiException 503
   */
  private cannotRead(error: unknown): never {
    this.logger.warn(`VietOCR không đọc được trang: ${String(error)}`);
    throw new ApiException(503, OCR_MESSAGES[503]);
  }

  /**
   * Tách ô cả trang.
   * @param prepared  ảnh sạch, mặt nạ đường kẻ
   * @returns         ảnh sạch, mặt nạ, các ô chưa đọc, ảnh để đọc
   * @throws          Error luồng tách ô hỏng (vd hết RAM)
   */
  private async splitPage(prepared: PreparedPage): Promise<SplitPage> {
    const { page, mergedLines } = await splitPageInWorker(prepared);
    const reading = page.turned ? await this.rotated(prepared.clean, 270) : prepared.clean;
    return { ...prepared, page: { ...page, upsideDown: false }, reading, mergedLines };
  }

  /**
   * Xoay một ảnh.
   * @param image  ảnh PNG
   * @param angle  góc theo chiều kim đồng hồ
   * @returns      ảnh PNG mới
   */
  private rotated(image: Buffer, angle: 180 | 270): Promise<Buffer> {
    return sharp(image).rotate(angle).png({ compressionLevel: 1 }).toBuffer();
  }

  /**
   * Trang ngược đầu thì xoay cả trang 180° rồi tách lại.
   * @param split  ảnh sạch, mặt nạ, các ô đã tách
   * @returns      trang xuôi chiều: chính trang đưa vào, hoặc trang đã xoay (page.upsideDown)
   * @throws       ApiException 503 chưa bật VietOCR, dịch vụ tắt, lỗi, quá lâu
   */
  private async turnUpright(split: SplitPage): Promise<SplitPage> {
    const { clean, grid, page, reading } = split;
    const boxes = probeBoxes(page.cells.map((cell) => cell.box));
    if (!boxes.length) return split;
    const over = await this.rotated(reading, 180);
    const [upright, flipped] = await Promise.all([this.aiVietocr.read(reading, boxes), this.aiVietocr.read(over, turnedOver(boxes, page.size))]).catch((error: unknown) => this.cannotRead(error));
    if (!isUpsideDown(upright, flipped)) return split;

    const [turnedClean, turnedGrid] = await Promise.all([this.rotated(clean, 180), this.rotated(grid, 180)]);
    const again = await this.splitPage({ clean: turnedClean, grid: turnedGrid });
    return { ...again, page: { ...again.page, upsideDown: true } };
  }

  /**
   * Đọc mọi ô của trang bằng ai-vietocr, rồi gắn nhãn minh chứng cho từng ô.
   * @param split  ảnh sạch, mặt nạ đường kẻ, các ô đã tách
   * @returns      kết quả đọc
   * @throws       ApiException 503 chưa bật VietOCR, dịch vụ tắt, lỗi, quá lâu
   */
  private async readWholePage({ reading, grid, page }: SplitPage): Promise<PageRead> {
    const boxes = page.cells.map((cell) => cell.box);
    const texts = await this.aiVietocr.read(reading, boxes).catch((error: unknown) => this.cannotRead(error));
    const cells: ReadCell[] = page.cells.map((cell, index) => ({ ...cell, ...texts[index]! }));

    // Trang dọc: ô theo hướng đọc nên mặt nạ cũng xoay trái 90°
    const labels = labelCells(cells, await toPlane(grid, page.turned ? 270 : 0), page.letterSize);
    return { ...page, tables: labels.tables, cells: cells.map((cell, index) => ({ ...cell, ...labels.cells[index]! })) };
  }
}
