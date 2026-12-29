/* Đọc chữ trong tệp cho đoạn trích minh chứng.
   Tải lên (processUploadedPage), mỗi trang một lượt: 1 làm sạch (clean/) · 2 ai-vietocr tách ô, đọc cả trang · 3 gắn nhãn minh chứng cho từng ô (labels/) · 4 đo chất lượng từ chính chữ vừa đọc (quality/) · đạt thì lưu kết quả theo tệp (PageReadsService).
   Ảnh sạch chỉ nằm trong bộ nhớ lúc chạy, không lưu. Kéo khung (readRegion): tra kết quả đã lưu, không đọc lại; tệp chưa có kết quả thì đọc cả trang từ tệp gốc một lần rồi lưu.
   PDF: poppler (pdf/, cài trong image, xem api/Dockerfile). */
import { Injectable, Logger } from '@nestjs/common';
import { OCR_MESSAGES, isPdfTextPage, ocrIssue, type OcrCheckResult, type OcrPageScores, type OcrRegion, type OcrRegionResult } from '@ulaw/shared';
import sharp from 'sharp';
import { ApiException } from '../common/api-exception';
import { FileStorageService } from '../files/file-storage.service';
import { PageReadsService } from '../files/page-reads.service';
import { measurePage, type PageMeasure } from './quality/page-quality';
import { pdfPageTexts, renderPdfPage, withPdfFile } from './pdf/pdf-pages';
import { normalizeImage, prepareImage, type PreparedPage } from './clean/clean-page';
import { cellsInFrame, frameInReading, joinRows, machineCells, type PageCells, type PageRead, type ReadCell } from './frame/cells-in-frame';
import { labelCells } from './labels/label-cells';
import { AiVietocrClientService } from './frame/ai-vietocr-client.service';

/** Số ảnh đọc cùng lúc, mỗi ảnh một nhân CPU; ảnh khác xếp hàng để các việc khác của cổng không bị chậm. */
const PARALLEL_READS = 2;

/** Độ phân giải đổi trang PDF thành ảnh, để đo và để đọc: chữ cỡ 12 gần cỡ chuẩn của bộ xử lí ảnh. */
const PAGE_DPI = 300;

/** Các byte đầu của tệp JPG, PNG, PDF. */
const IMAGE_SIGNATURES = [Buffer.from([0xff, 0xd8, 0xff]), Buffer.from([0x89, 0x50, 0x4e, 0x47])];
const PDF_SIGNATURE = Buffer.from('%PDF-');

/** Điểm số của trang chữ PDF: có lớp chữ thì đạt sẵn. */
const TEXT_PAGE_MEASURE: PageMeasure = { hasText: true, confidence: 100, realWords: 100, coverage: 100 };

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
   * @param aiVietocr  gọi ai-vietocr: tách ô, đọc ô
   */
  constructor(
    private readonly storage: FileStorageService,
    private readonly pageReads: PageReadsService,
    private readonly aiVietocr: AiVietocrClientService,
  ) {}

  /**
   * Đọc và đo chất lượng một tệp tạm lúc người nộp chọn: ảnh đo một trang; PDF đo từng trang, trang chữ đạt sẵn, trang scan đổi thành ảnh rồi đo.
   * Gặp trang không đạt thì dừng, không đo các trang sau (tệp đã không nhận).
   * @param storagePath     chỗ lưu tệp
   * @param onPageMeasured  gọi sau mỗi trang phải đo (tệp nhiều trang đo lâu: tính lại hạn của tệp tạm)
   * @returns               số đo các trang đã đo
   * @throws        ApiException 422 không phải JPG / PNG / PDF, tệp hỏng · 503 ai-vietocr chưa bật, tắt hoặc lỗi, chưa cài poppler, đọc quá lâu
   */
  async check(storagePath: string, onPageMeasured: () => Promise<unknown>): Promise<OcrCheckResult> {
    const { kind, content } = await this.readOriginal(storagePath);
    if (kind === 'image') return { pages: [{ page: 1, kind: 'image', ...(await this.inQueue(() => this.processUploadedPage(storagePath, 1, content))) }] };

    return withPdfFile(content, async (pdfPath) => {
      const pageTexts = await pdfPageTexts(pdfPath);
      const pages: OcrPageScores[] = [];
      for (const [index, pageText] of pageTexts.entries()) {
        const page = index + 1;
        if (isPdfTextPage(pageText)) {
          pages.push({ page, kind: 'text', ...TEXT_PAGE_MEASURE });
          continue;
        }
        const measure = await this.inQueue(async () => this.processUploadedPage(storagePath, page, await renderPdfPage(pdfPath, page, PAGE_DPI)));
        const scores: OcrPageScores = { page, kind: 'scan', ...measure };
        pages.push(scores);
        await onPageMeasured();
        if (ocrIssue(scores)) break;
      }
      if (!pages.length) throw new ApiException(422, OCR_MESSAGES[422]);
      return { pages };
    });
  }

  /**
   * Chữ và các ô (kèm nhãn minh chứng) trong khung người nộp kéo trên ảnh / trang PDF, tra từ kết quả đọc cả trang (frame/cells-in-frame.ts).
   * Góc người nộp xoay không cần: lúc tách đã tự nhận trang dọc, ô lộn ngược thì dịch vụ lật lại.
   * @param storagePath  chỗ lưu tệp (tệp tạm, hoặc tệp của đơn)
   * @param region       trang, khung
   * @returns            chữ trong khung, mỗi hàng trên ảnh một dòng, và các ô; không có ô chữ nào: '', []
   * @throws             như ensurePageRead
   */
  async readRegion(storagePath: string, region: OcrRegion): Promise<OcrRegionResult> {
    const pageRead = await this.ensurePageRead(storagePath, region.page);
    const picked = cellsInFrame(pageRead.cells, frameInReading(region.box, pageRead));
    return { text: joinRows(picked), cells: machineCells(picked) };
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
        const normalized = await this.normalizedPage(await this.pageImage(storagePath, page));
        const pageRead = await this.readWholePage(await prepareImage(normalized));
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
   * Ảnh gốc của một trang: chính tệp ảnh, hoặc trang PDF đổi thành ảnh.
   * @param storagePath  chỗ lưu tệp
   * @param page         trang, đếm từ 1; ảnh: 1
   * @returns            ảnh JPG / PNG
   * @throws             ApiException 422 như readOriginal, không có trang đó
   */
  private async pageImage(storagePath: string, page: number): Promise<Buffer> {
    const { content, kind } = await this.readOriginal(storagePath);
    if (kind === 'pdf') return withPdfFile(content, (pdfPath) => renderPdfPage(pdfPath, page, PAGE_DPI));
    if (page !== 1) throw new ApiException(422, OCR_MESSAGES[422]);
    return content;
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
   * Xử lí một trang lúc tải lên: làm sạch · đọc cả trang, gắn nhãn · đo chất lượng từ chữ vừa đọc · đạt thì lưu kết quả đọc.
   * @param storagePath  chỗ lưu tệp gốc
   * @param page         trang, đếm từ 1; ảnh: 1
   * @param pageImage    ảnh JPG / PNG của trang
   * @returns            số đo chất lượng
   * @throws             như check
   */
  private async processUploadedPage(storagePath: string, page: number, pageImage: Buffer): Promise<PageMeasure> {
    const prepared = await prepareImage(await this.normalizedPage(pageImage));
    const pageRead = await this.readWholePage(prepared);
    const measure = await measurePage(pageRead, prepared.clean);
    if (!ocrIssue({ page, kind: 'image', ...measure })) await this.savePageRead(storagePath, page, pageRead);
    return measure;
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
   * Tách ô, đọc cả trang bằng ai-vietocr, rồi gắn nhãn minh chứng cho từng ô.
   * @param prepared  ảnh sạch, mặt nạ đường kẻ
   * @returns         kết quả đọc
   * @throws          ApiException 503 chưa bật VietOCR, dịch vụ tắt, lỗi, quá lâu
   */
  private async readWholePage({ clean, grid }: PreparedPage): Promise<PageRead> {
    let page: PageCells;
    let cells: ReadCell[];
    try {
      page = await this.aiVietocr.split(clean, grid);
      const texts = await this.aiVietocr.read(clean, page.turned, page.cells.map((cell) => cell.box));
      cells = page.cells.map((cell, index) => ({ ...cell, ...texts[index]! }));
    } catch (error) {
      this.logger.warn(`VietOCR không đọc được trang: ${String(error)}`);
      throw new ApiException(503, OCR_MESSAGES[503]);
    }

    // Trang dọc: ô theo hướng đọc nên mặt nạ cũng xoay trái 90°
    const { data, info } = await sharp(grid).rotate(page.turned ? 270 : 0).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
    const labels = labelCells(cells, { pixels: data, width: info.width, height: info.height }, page.letterSize);
    return { ...page, cells: cells.map((cell, index) => ({ ...cell, ...labels[index]! })) };
  }
}
