/* Đọc chữ trong tệp cho đoạn trích minh chứng.
   Tải lên (processUploadedPage): 1 làm sạch cả trang (clean/) · 2 tách ô cả trang bằng ai-vietocr (khi đặt VIETOCR_URL) · 3 chấm điểm chất lượng bằng Tesseract (quality/).
   Kéo khung (readRegion): lấy các ô trong khung, ai-vietocr đọc (frame/); dịch vụ tắt hoặc lỗi thì Tesseract đọc khung thay. PDF: poppler (pdf/, cài trong image, xem api/Dockerfile).
   Mỗi trang chỉ làm sạch một lần: ảnh sạch giữ tạm theo tệp gốc (CleanPagesService), mất hoặc hết hạn thì làm lại từ tệp gốc. */
import { Injectable, Logger } from '@nestjs/common';
import sharp from 'sharp';
import { OCR_MESSAGES, isPdfTextPage, ocrIssue, type OcrCheckResult, type OcrPageScores, type OcrRegion } from '@ulaw/shared';
import { ApiException } from '../common/api-exception';
import { CleanPagesService } from '../files/clean-pages.service';
import { FileStorageService } from '../files/file-storage.service';
import { withoutJunk } from './quality/junk-filter';
import { measurePage, type PageMeasure } from './quality/page-quality';
import { pdfPageTexts, renderPdfPage, withPdfFile } from './pdf/pdf-pages';
import { boxToPixels, cropRegion, normalizeImage, padRegion, prepareImage } from './clean/clean-page';
import { toReadingOrder } from './frame/tesseract-reading-order';
import { cellsInFrame, frameInReading, joinRows, type PageCells } from './frame/cells-in-frame';
import { runCommand } from './run-command';
import { parseTesseractTsv, type OcrWord } from './quality/tesseract-output';
import { AiVietocrClientService } from './frame/ai-vietocr-client.service';

/** Số ảnh đọc cùng lúc, mỗi ảnh một nhân CPU; ảnh khác xếp hàng để các việc khác của cổng không bị chậm. */
const PARALLEL_READS = 2;

/** Cách Tesseract tìm chữ (--psm). page: chia khối, đọc theo thứ tự như trang văn bản · scattered: thấy cụm chữ nào đọc cụm đó, không sót ô lẻ
    trong bảng (cách page bỏ qua) · block: cả ảnh là một khối chữ, hợp với vùng khung nhỏ. */
const PAGE_MODE = { page: '1', scattered: '12', block: '6' } as const;
type PageMode = keyof typeof PAGE_MODE;

/** Độ phân giải đổi trang PDF thành ảnh, để đo và để đọc chữ trong khung: chữ cỡ 12 gần cỡ chuẩn của bộ xử lí ảnh. */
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
  /** Các trang đang làm sạch, theo '<chỗ lưu tệp>/<trang>'. */
  private readonly cleaning = new Map<string, Promise<Buffer>>();

  /**
   * @param storage     đọc tệp gốc
   * @param cleanPages  giữ ảnh sạch, các ô đã tách của từng trang
   * @param aiVietocr   gọi ai-vietocr: tách ô, đọc ô (khi bật)
   */
  constructor(
    private readonly storage: FileStorageService,
    private readonly cleanPages: CleanPagesService,
    private readonly aiVietocr: AiVietocrClientService,
  ) {}

  /**
   * Đo chất lượng một tệp tạm lúc người nộp chọn: ảnh đo một trang; PDF đo từng trang, trang chữ đạt sẵn, trang scan đổi thành ảnh rồi đo.
   * Gặp trang không đạt thì dừng, không đo các trang sau (tệp đã không nhận).
   * @param storagePath     chỗ lưu tệp
   * @param onPageMeasured  gọi sau mỗi trang phải đo (tệp nhiều trang đo lâu: tính lại hạn của tệp tạm)
   * @returns               số đo các trang đã đo
   * @throws        ApiException 422 không phải JPG / PNG / PDF, tệp hỏng · 503 chưa cài Tesseract / poppler, đọc quá lâu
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
   * Đọc chữ trong khung người nộp kéo trên ảnh / trang PDF: cắt từ ảnh sạch đang giữ, không có thì làm sạch trang đó trước.
   * @param storagePath  chỗ lưu tệp (tệp tạm, hoặc tệp của đơn)
   * @param region       trang, khung, góc xoay
   * @returns            chữ trong khung, mỗi hàng trên ảnh một dòng; không đọc được chữ nào: ''
   * @throws             ApiException 422 không phải JPG / PNG / PDF, tệp hỏng, không có trang đó · 503 như check
   */
  async readRegion(storagePath: string, region: OcrRegion): Promise<string> {
    const clean = await this.ensureCleanPage(storagePath, region.page);
    if (this.aiVietocr.enabled) {
      const vietocrText = await this.readRegionCells(storagePath, region, clean).catch((error: unknown) => {
        this.logger.warn(`VietOCR không đọc được khung, đọc bằng Tesseract: ${String(error)}`);
        return '';
      });
      if (vietocrText) return vietocrText;
    }
    return this.inQueue(async () => {
      // Cắt từ ảnh sạch; không ra chữ nào thì đọc lại từ ảnh chưa làm phẳng nền
      const cleanText = await this.readRegionImage(clean, region);
      if (cleanText) return cleanText;
      return this.readRegionImage(await this.normalizedPage(await this.pageImage(storagePath, region.page)), region);
    });
  }

  /**
   * Đọc khung bằng VietOCR: lấy các ô đã tách lúc làm sạch nằm trong khung (frame/cells-in-frame.ts), ai-vietocr đọc, ghép theo hàng.
   * Góc người nộp xoay không cần: lúc tách đã tự nhận trang dọc, ô lộn ngược thì dịch vụ lật lại.
   * @param storagePath  chỗ lưu tệp
   * @param region       trang, khung
   * @param clean        ảnh sạch của trang
   * @returns            chữ trong khung, mỗi hàng một dòng; không có ô nào: ''
   * @throws             Error dịch vụ tắt, lỗi, chưa tách được ô
   */
  private async readRegionCells(storagePath: string, region: OcrRegion, clean: Buffer): Promise<string> {
    const pageCells = await this.ensurePageCells(storagePath, region.page, clean);
    const { width, height } = await sharp(clean).metadata();
    const frame = frameInReading(boxToPixels(region.box, width, height), width, pageCells.turned);
    const cells = cellsInFrame(pageCells.cells, frame);
    const reads = await this.aiVietocr.read(clean, pageCells.turned, cells.map((cell) => cell.box));
    return joinRows(cells, reads.map((read) => read.text));
  }

  /**
   * Các ô đã tách của một trang: đang giữ thì lấy ra, không có (dịch vụ tắt lúc làm sạch) thì tách lại từ ảnh sạch và mặt nạ kẻ đang giữ
   * (mất mặt nạ thì làm lại từ tệp gốc một lần, giữ lại).
   * @param storagePath  chỗ lưu tệp
   * @param page         trang, đếm từ 1
   * @param clean        ảnh sạch đang giữ của trang
   * @returns            các ô của trang
   * @throws             Error dịch vụ tắt, lỗi; như readRegion
   */
  private async ensurePageCells(storagePath: string, page: number, clean: Buffer): Promise<PageCells> {
    const kept = await this.cleanPages.readCells(storagePath, page);
    if (kept) return kept;
    let grid = await this.cleanPages.readGrid(storagePath, page);
    if (!grid) {
      grid = (await this.inQueue(async () => prepareImage(await this.normalizedPage(await this.pageImage(storagePath, page))))).grid;
      await this.cleanPages.saveGrid(storagePath, page, grid);
    }
    const pageCells = await this.aiVietocr.split(clean, grid);
    await this.cleanPages.saveCells(storagePath, page, pageCells);
    return pageCells;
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
   * @throws             như readRegion
   */
  private async pageImage(storagePath: string, page: number): Promise<Buffer> {
    const { content, kind } = await this.readOriginal(storagePath);
    if (kind === 'pdf') return withPdfFile(content, (pdfPath) => renderPdfPage(pdfPath, page, PAGE_DPI));
    if (page !== 1) throw new ApiException(422, OCR_MESSAGES[422]);
    return content;
  }

  /**
   * Ảnh sạch của một trang: đang giữ thì lấy ra, không có thì làm từ tệp gốc rồi giữ. Nhiều khung cùng cần một trang thì chỉ làm một lần.
   * @param storagePath  chỗ lưu tệp
   * @param page         trang, đếm từ 1; ảnh: 1
   * @returns            ảnh sạch
   * @throws             như readRegion
   */
  private async ensureCleanPage(storagePath: string, page: number): Promise<Buffer> {
    const pageKey = `${storagePath}/${page}`;
    const running = this.cleaning.get(pageKey);
    if (running) return running;

    const cleaning = (async () => {
      const kept = await this.cleanPages.read(storagePath, page);
      return kept ?? this.inQueue(async () => (await this.cleanPage(storagePath, page, await this.pageImage(storagePath, page))).clean);
    })();
    this.cleaning.set(pageKey, cleaning);
    try {
      return await cleaning;
    } finally {
      this.cleaning.delete(pageKey);
    }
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
   * Xử lí một trang lúc tải lên, ba bước nối nhau: làm sạch · tách ô (khi bật VietOCR) · chấm điểm chất lượng bằng Tesseract.
   * @param storagePath  chỗ lưu tệp gốc
   * @param page         trang, đếm từ 1; ảnh: 1
   * @param pageImage    ảnh JPG / PNG của trang
   * @returns            số đo chất lượng
   * @throws             như check
   */
  private async processUploadedPage(storagePath: string, page: number, pageImage: Buffer): Promise<PageMeasure> {
    // 1. Làm sạch, giữ ảnh sạch
    const { normalized, clean, grid } = await this.cleanPage(storagePath, page, pageImage);

    // 2. Tách ô cả trang cho VietOCR, giữ cạnh ảnh sạch
    await this.splitCells(storagePath, page, clean, grid);

    // 3. Chấm điểm chất lượng
    return this.scorePage(normalized, clean);
  }

  /**
   * Làm sạch ảnh cả trang (đưa chữ về cỡ chuẩn, làm phẳng nền, xóa đường kẻ bảng, khử nhiễu) rồi giữ ảnh sạch cho các lần đọc khung;
   * bật VietOCR thì giữ cả mặt nạ kẻ để tách ô (tách lỗi thì lúc kéo khung tách lại từ mặt nạ này).
   * @param storagePath  chỗ lưu tệp gốc
   * @param page         trang, đếm từ 1; ảnh: 1
   * @param pageImage    ảnh JPG / PNG của trang
   * @returns            normalized: ảnh mới đổi cỡ chữ · clean: ảnh sạch, cùng cỡ · grid: mặt nạ đường kẻ, cùng cỡ
   * @throws             ApiException 422 ảnh hỏng
   */
  private async cleanPage(storagePath: string, page: number, pageImage: Buffer): Promise<{ normalized: Buffer; clean: Buffer; grid: Buffer }> {
    const normalized = await this.normalizedPage(pageImage);
    const { clean, grid } = await prepareImage(normalized);
    await this.cleanPages.save(storagePath, page, clean);
    if (this.aiVietocr.enabled) await this.cleanPages.saveGrid(storagePath, page, grid);
    return { normalized, clean, grid };
  }

  /**
   * Bật VietOCR thì tách ô cả trang (ai-vietocr /v1/split), giữ cạnh ảnh sạch. Lỗi thì ghi nhật kí rồi thôi: lúc kéo khung tách lại.
   * @param storagePath  chỗ lưu tệp gốc
   * @param page         trang, đếm từ 1
   * @param clean        ảnh sạch
   * @param grid         mặt nạ đường kẻ, cùng cỡ
   */
  private async splitCells(storagePath: string, page: number, clean: Buffer, grid: Buffer): Promise<void> {
    if (!this.aiVietocr.enabled) return;
    try {
      await this.cleanPages.saveCells(storagePath, page, await this.aiVietocr.split(clean, grid));
    } catch (error) {
      this.logger.warn(`Chưa tách được ô bằng VietOCR: ${String(error)}`);
    }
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
   * Đọc chữ trong khung: cắt khung từ ảnh cả trang (làm sạch cả trang rồi mới cắt: cắt trước thì khung nhỏ không đủ chữ, đủ kẻ để nhận ra bảng),
   * thêm viền trắng, đọc cả vùng như một khối chữ, xếp lại theo hàng.
   * @param pageImage  ảnh cả trang
   * @param region     khung, góc xoay
   * @returns          chữ, mỗi hàng trên ảnh một dòng; không đọc được: ''
   */
  private async readRegionImage(pageImage: Buffer, { box, turn }: OcrRegion): Promise<string> {
    const words = await this.readWords(await padRegion(await cropRegion(pageImage, box, turn)), 'block');
    return toReadingOrder(words)
      .map((row) => row.map((word) => word.text).join(' '))
      .join('\n');
  }

  /**
   * Chạy Tesseract tiếng Việt với một ảnh, bỏ kí tự rác.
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
