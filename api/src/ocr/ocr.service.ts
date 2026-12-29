/* Đọc chữ trong tệp cho đoạn trích minh chứng.
   Tải lên (processUploadedPage), mỗi trang một lượt: 1 làm sạch (clean/) · 2 chấm điểm chất lượng bằng Tesseract (quality/) · 3 đạt thì ai-vietocr tách ô, đọc cả trang, lưu kết quả theo tệp (PageReadsService).
   Ảnh sạch chỉ nằm trong bộ nhớ lúc chạy, không lưu. Kéo khung (readRegion): tra kết quả đã lưu, không đọc lại; tệp chưa có kết quả thì đọc cả trang từ tệp gốc một lần rồi lưu.
   PDF: poppler (pdf/, cài trong image, xem api/Dockerfile). */
import { Injectable, Logger } from '@nestjs/common';
import { OCR_MESSAGES, isPdfTextPage, ocrIssue, type OcrCheckResult, type OcrPageScores, type OcrRegion } from '@ulaw/shared';
import { ApiException } from '../common/api-exception';
import { FileStorageService } from '../files/file-storage.service';
import { PageReadsService } from '../files/page-reads.service';
import { withoutJunk } from './quality/junk-filter';
import { measurePage, type PageMeasure } from './quality/page-quality';
import { pdfPageTexts, renderPdfPage, withPdfFile } from './pdf/pdf-pages';
import { normalizeImage, prepareImage, type PreparedPage } from './clean/clean-page';
import { cellsInFrame, frameInReading, joinRows, type PageRead } from './frame/cells-in-frame';
import { runCommand } from './run-command';
import { parseTesseractTsv, type OcrWord } from './quality/tesseract-output';
import { AiVietocrClientService } from './frame/ai-vietocr-client.service';

/** Số ảnh đọc cùng lúc, mỗi ảnh một nhân CPU; ảnh khác xếp hàng để các việc khác của cổng không bị chậm. */
const PARALLEL_READS = 2;

/** Cách Tesseract tìm chữ (--psm) khi chấm điểm. page: chia khối, đọc theo thứ tự như trang văn bản · scattered: thấy cụm chữ nào đọc cụm đó,
    không sót ô lẻ trong bảng (cách page bỏ qua). */
const PAGE_MODE = { page: '1', scattered: '12' } as const;
type PageMode = keyof typeof PAGE_MODE;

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
   * Đo chất lượng rồi đọc một tệp tạm lúc người nộp chọn: ảnh đo một trang; PDF đo từng trang, trang chữ đạt sẵn, trang scan đổi thành ảnh rồi đo.
   * Gặp trang không đạt thì dừng, không đo các trang sau (tệp đã không nhận).
   * @param storagePath     chỗ lưu tệp
   * @param onPageMeasured  gọi sau mỗi trang phải đo (tệp nhiều trang đo lâu: tính lại hạn của tệp tạm)
   * @returns               số đo các trang đã đo
   * @throws        ApiException 422 không phải JPG / PNG / PDF, tệp hỏng · 503 chưa cài Tesseract / poppler, ai-vietocr tắt hoặc lỗi, đọc quá lâu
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
   * Chữ trong khung người nộp kéo trên ảnh / trang PDF, tra từ kết quả đọc cả trang (frame/cells-in-frame.ts).
   * Góc người nộp xoay không cần: lúc tách đã tự nhận trang dọc, ô lộn ngược thì dịch vụ lật lại.
   * @param storagePath  chỗ lưu tệp (tệp tạm, hoặc tệp của đơn)
   * @param region       trang, khung
   * @returns            chữ trong khung, mỗi hàng trên ảnh một dòng; không có ô chữ nào: ''
   * @throws             như ensurePageRead
   */
  async readRegion(storagePath: string, region: OcrRegion): Promise<string> {
    const pageRead = await this.ensurePageRead(storagePath, region.page);
    return joinRows(cellsInFrame(pageRead.cells, frameInReading(region.box, pageRead)));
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
      if (!this.aiVietocr.enabled) throw new ApiException(503, OCR_MESSAGES[503]);
      return this.inQueue(async () => {
        const normalized = await this.normalizedPage(await this.pageImage(storagePath, page));
        return this.readWholePage(storagePath, page, await prepareImage(normalized));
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
   * Xử lí một trang lúc tải lên: làm sạch · chấm điểm chất lượng bằng Tesseract · đạt thì đọc cả trang bằng VietOCR, lưu kết quả (khi bật VietOCR).
   * @param storagePath  chỗ lưu tệp gốc
   * @param page         trang, đếm từ 1; ảnh: 1
   * @param pageImage    ảnh JPG / PNG của trang
   * @returns            số đo chất lượng
   * @throws             như check
   */
  private async processUploadedPage(storagePath: string, page: number, pageImage: Buffer): Promise<PageMeasure> {
    // 1. Làm sạch
    const normalized = await this.normalizedPage(pageImage);
    const prepared = await prepareImage(normalized);

    // 2. Chấm điểm; không đạt thì tệp không nhận, khỏi đọc
    const measure = await this.scorePage(normalized, prepared.clean);
    if (ocrIssue({ page, kind: 'image', ...measure })) return measure;

    // 3. Đọc cả trang, lưu kết quả
    if (this.aiVietocr.enabled) await this.readWholePage(storagePath, page, prepared);
    return measure;
  }

  /**
   * Tách ô rồi đọc cả trang bằng ai-vietocr, lưu kết quả theo tệp.
   * @param storagePath  chỗ lưu tệp gốc
   * @param page         trang, đếm từ 1; ảnh: 1
   * @param prepared     ảnh sạch, mặt nạ đường kẻ
   * @returns            kết quả đọc
   * @throws             ApiException 503 dịch vụ tắt, lỗi, quá lâu
   */
  private async readWholePage(storagePath: string, page: number, { clean, grid }: PreparedPage): Promise<PageRead> {
    const pageRead = await this.splitAndRead(clean, grid).catch((error: unknown) => {
      this.logger.warn(`VietOCR không đọc được trang: ${String(error)}`);
      throw new ApiException(503, OCR_MESSAGES[503]);
    });
    await this.pageReads.save(storagePath, page, pageRead);
    // Tệp gốc bị gỡ trong lúc đọc: bỏ luôn kết quả vừa lưu
    if (!(await this.storage.exists(storagePath))) await this.pageReads.remove(storagePath);
    return pageRead;
  }

  /**
   * Gọi ai-vietocr tách ô, đọc mọi ô.
   * @param clean  ảnh sạch
   * @param grid   mặt nạ đường kẻ, cùng cỡ
   * @returns      các ô kèm chữ, độ tự tin
   * @throws       Error dịch vụ tắt, lỗi, quá lâu
   */
  private async splitAndRead(clean: Buffer, grid: Buffer): Promise<PageRead> {
    const { turned, size, cells } = await this.aiVietocr.split(clean, grid);
    const texts = await this.aiVietocr.read(clean, turned, cells.map((cell) => cell.box));
    return { turned, size, cells: cells.map((cell, index) => ({ ...cell, ...texts[index]! })) };
  }

  /**
   * Chấm điểm chất lượng một trang bằng Tesseract: đọc ảnh sạch; chưa đạt thì đọc lại kiểu tìm chữ rời rạc (bảng có ô lẻ),
   * rồi đọc ảnh chưa làm phẳng nền (giấy chụp trên mặt bàn có vân thì làm phẳng nền lại làm nổi vân).
   * @param normalized  ảnh mới đổi cỡ chữ, chưa làm sạch
   * @param clean       ảnh sạch, cùng cỡ
   * @returns           số đo của lần đạt; không lần nào đạt: số đo lần đầu
   * @throws            như check
   */
  private async scorePage(normalized: Buffer, clean: Buffer): Promise<PageMeasure> {
    // Lần 1: ảnh sạch
    const firstMeasure = await this.scoreRead(clean, clean, 'page');
    if (!ocrIssue({ page: 1, kind: 'image', ...firstMeasure })) return firstMeasure;

    // Lần 2: cùng ảnh, tìm chữ rời rạc
    const scatteredMeasure = await this.scoreRead(clean, clean, 'scattered');
    if (!ocrIssue({ page: 1, kind: 'image', ...scatteredMeasure })) return scatteredMeasure;

    // Lần 3: ảnh chưa làm phẳng nền (cùng cỡ); vẫn chưa đạt thì trả số đo lần 1
    const plainMeasure = await this.scoreRead(normalized, clean, 'page');
    return ocrIssue({ page: 1, kind: 'image', ...plainMeasure }) ? firstMeasure : plainMeasure;
  }

  /**
   * Tesseract đọc một ảnh rồi chấm điểm chữ đọc được.
   * @param image  ảnh đưa vào Tesseract
   * @param clean  ảnh sạch (cùng cỡ), để đo độ phủ chữ
   * @param mode   cách tìm chữ
   * @returns      số đo
   */
  private async scoreRead(image: Buffer, clean: Buffer, mode: PageMode): Promise<PageMeasure> {
    return measurePage(await this.readWords(image, mode), clean);
  }

  /**
   * Chạy Tesseract tiếng Việt với một ảnh, bỏ kí tự rác (để chấm điểm).
   * @param image  ảnh cần đọc
   * @param mode   cách tìm chữ
   * @returns      các từ kèm khung
   * @throws       như check
   */
  private async readWords(image: Buffer, mode: PageMode): Promise<OcrWord[]> {
    const tsv = await runCommand('tesseract', ['stdin', 'stdout', '-l', 'vie', '--psm', PAGE_MODE[mode], 'tsv'], image);
    return withoutJunk(parseTesseractTsv(tsv.toString('utf8')));
  }
}
