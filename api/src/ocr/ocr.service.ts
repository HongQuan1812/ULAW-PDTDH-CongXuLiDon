/* Đọc chữ trong tệp cho đoạn trích minh chứng: đo chất lượng ảnh / PDF lúc chọn tệp, đọc chữ trong khung người nộp kéo.
   Ảnh đọc bằng Tesseract, PDF đọc bằng poppler (cài trong image, xem api/Dockerfile). Tệp chỉ đọc rồi bỏ, không lưu. */
import { Injectable, Logger } from '@nestjs/common';
import { OCR_MESSAGES, isPdfTextPage, ocrIssue, type OcrCheckResult, type OcrPageScores, type OcrRegionRequest } from '@ulaw/shared';
import { ApiException } from '../common/api-exception';
import { measurePage, type PageMeasure } from './measure-page';
import { pdfPageTexts, renderPdfPage, withPdfFile } from './pdf-pages';
import { cropRegion, normalizeImage, padRegion, prepareImage, turnImage } from './prepare-image';
import { runCommand } from './run-command';
import { parseTesseractTsv, type OcrWord } from './tesseract-tsv';

/** Số ảnh đọc cùng lúc, mỗi ảnh một nhân CPU; ảnh khác xếp hàng để các việc khác của cổng không bị chậm. */
const PARALLEL_READS = 2;

/** Cách Tesseract tìm chữ (--psm). page: chia khối, đọc theo thứ tự như trang văn bản · scattered: thấy cụm chữ nào đọc cụm đó, không sót ô lẻ
    trong bảng (cách page bỏ qua) · block: cả ảnh là một khối chữ, hợp với vùng khung nhỏ. */
const PAGE_MODE = { page: '1', scattered: '12', block: '6' } as const;
type PageMode = keyof typeof PAGE_MODE;

/** Tesseract đoán hướng trang chắc từ mức này mới xoay ảnh; thấp hơn là đoán bừa. */
const MIN_TURN_CONFIDENCE = 1;

/** Độ phân giải đổi trang scan thành ảnh để đo: cỡ ảnh chụp điện thoại, đủ rõ mà không chậm. */
const MEASURE_DPI = 200;

/** Độ phân giải đổi trang thành ảnh để đọc chữ trong khung: vùng nhỏ nên lấy nét hơn. */
const REGION_DPI = 300;

/** Các byte đầu của tệp JPG, PNG, PDF. */
const IMAGE_SIGNATURES = [Buffer.from([0xff, 0xd8, 0xff]), Buffer.from([0x89, 0x50, 0x4e, 0x47])];
const PDF_SIGNATURE = Buffer.from('%PDF-');

/** Điểm số của trang chữ PDF: có lớp chữ thì đạt sẵn. */
const TEXT_PAGE_MEASURE: PageMeasure = { hasText: true, confidence: 100, realWords: 100, coverage: 100 };

/**
 * Loại tệp theo nội dung (không tin đuôi tệp).
 * @param content  nội dung tệp; không gửi tệp: undefined
 * @returns        'image' JPG / PNG · 'pdf' · không phải hai loại này: null
 */
export function ocrFileKind(content: Buffer | undefined): 'image' | 'pdf' | null {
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

  /**
   * Đo chất lượng một tệp lúc người nộp chọn: ảnh đo một trang; PDF đo từng trang, trang chữ đạt sẵn, trang scan đổi thành ảnh rồi đo.
   * Gặp trang không đạt thì dừng, không đo các trang sau (tệp đã không nhận).
   * @param upload  nội dung tệp; không gửi tệp: undefined
   * @returns       số đo các trang đã đo
   * @throws        ApiException 422 không phải JPG / PNG / PDF, tệp hỏng · 503 chưa cài Tesseract / poppler, đọc quá lâu
   */
  async check(upload: Buffer | undefined): Promise<OcrCheckResult> {
    const kind = ocrFileKind(upload);
    if (!kind) throw new ApiException(422, OCR_MESSAGES[422]);
    if (kind === 'image') return { pages: [{ page: 1, kind: 'image', ...(await this.inQueue(() => this.measureImage(upload!))) }] };

    return withPdfFile(upload!, async (pdfPath) => {
      const pageTexts = await pdfPageTexts(pdfPath);
      const pages: OcrPageScores[] = [];
      for (const [index, pageText] of pageTexts.entries()) {
        const page = index + 1;
        const scores: OcrPageScores = isPdfTextPage(pageText)
          ? { page, kind: 'text', ...TEXT_PAGE_MEASURE }
          : { page, kind: 'scan', ...(await this.inQueue(async () => this.measureImage(await renderPdfPage(pdfPath, page, MEASURE_DPI)))) };
        pages.push(scores);
        if (ocrIssue(scores)) break;
      }
      if (!pages.length) throw new ApiException(422, OCR_MESSAGES[422]);
      return { pages };
    });
  }

  /**
   * Đọc chữ trong khung người nộp kéo trên ảnh / trang PDF.
   * @param upload  nội dung tệp; không gửi tệp: undefined
   * @param region  trang, khung, góc xoay
   * @returns       chữ trong khung, gộp thành một dòng; không đọc được chữ nào: ''
   * @throws        ApiException 422 không phải JPG / PNG / PDF, tệp hỏng, không có trang đó · 503 như check
   */
  async readRegion(upload: Buffer | undefined, region: OcrRegionRequest): Promise<string> {
    const kind = ocrFileKind(upload);
    if (!kind || (kind === 'image' && region.page !== 1)) throw new ApiException(422, OCR_MESSAGES[422]);
    return this.inQueue(async () => {
      const pageImage = kind === 'image' ? upload! : await withPdfFile(upload!, (pdfPath) => renderPdfPage(pdfPath, region.page, REGION_DPI));
      const area = await cropRegion(pageImage, region.box, region.turn).catch((error: unknown) => this.cannotOpen(error));
      return this.readRegionImage(area);
    });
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
   * Đo một ảnh: đưa chữ về cỡ chuẩn, xoay đứng, đọc ảnh đã tiền xử lí; chưa đạt thì đọc lại kiểu tìm chữ rời rạc (bảng có ô lẻ),
   * rồi đọc ảnh chưa làm phẳng nền (giấy chụp trên mặt bàn có vân thì làm phẳng nền lại làm nổi vân).
   * @param upload  ảnh JPG / PNG
   * @returns       số đo của lần đạt; không lần nào đạt: số đo lần đầu
   * @throws        như check
   */
  private async measureImage(upload: Buffer): Promise<PageMeasure> {
    const image = await this.turnUpright(await normalizeImage(upload).catch((error: unknown) => this.cannotOpen(error)));
    const prepared = await prepareImage(image).catch((error: unknown) => this.cannotOpen(error));

    // Lần 1: ảnh đã tiền xử lí
    const firstMeasure = await this.measureRead(prepared, prepared, 'page');
    if (!ocrIssue({ page: 1, kind: 'image', ...firstMeasure })) return firstMeasure;

    // Lần 2: cùng ảnh, tìm chữ rời rạc
    const scatteredMeasure = await this.measureRead(prepared, prepared, 'scattered');
    if (!ocrIssue({ page: 1, kind: 'image', ...scatteredMeasure })) return scatteredMeasure;

    // Lần 3: ảnh chưa làm phẳng nền (cùng cỡ); vẫn chưa đạt thì trả số đo lần 1
    const plainMeasure = await this.measureRead(image, prepared, 'page');
    return ocrIssue({ page: 1, kind: 'image', ...plainMeasure }) ? firstMeasure : plainMeasure;
  }

  /**
   * Xoay ảnh chụp ngang, ngược cho đứng: đo độ phủ chữ, phân dòng cần trang đứng.
   * @param image  ảnh xám, chữ đã về cỡ chuẩn (normalizeImage)
   * @returns      ảnh đã xoay; đã đứng sẵn, không đoán được hướng (ít chữ): ảnh như cũ
   */
  private async turnUpright(image: Buffer): Promise<Buffer> {
    // Ít chữ quá thì Tesseract báo lỗi, coi như đã đứng
    const guess = (await runCommand('tesseract', ['stdin', 'stdout', '-l', 'osd', '--psm', '0'], image).catch(() => '')).toString();
    const numberAfter = (label: string) => Number(new RegExp(`${label}: ([\\d.]+)`).exec(guess)?.[1] ?? 0);
    const degrees = numberAfter('Rotate');
    return degrees && numberAfter('Orientation confidence') > MIN_TURN_CONFIDENCE ? turnImage(image, degrees) : image;
  }

  /**
   * Đọc một ảnh và đo kết quả.
   * @param image     ảnh đưa vào Tesseract
   * @param prepared  ảnh đã tiền xử lí (cùng cỡ), để đo độ phủ chữ
   * @param mode      cách tìm chữ
   * @returns         số đo
   */
  private async measureRead(image: Buffer, prepared: Buffer, mode: PageMode): Promise<PageMeasure> {
    return measurePage((await this.readWords(image, mode)).words, prepared);
  }

  /**
   * Đọc chữ trong vùng khung: qua bộ xử lí ảnh như khi đo, thêm viền trắng, đọc cả vùng như một khối chữ; không ra chữ nào thì đọc lại ảnh chưa làm phẳng nền.
   * @param area  ảnh vùng khung đã cắt, xoay đứng (cropRegion)
   * @returns     chữ gộp thành một dòng; không đọc được: ''
   */
  private async readRegionImage(area: Buffer): Promise<string> {
    const image = await normalizeImage(area);
    for (const candidate of [await prepareImage(image), image]) {
      const text = (await this.readWords(await padRegion(candidate), 'block')).text.replace(/\s+/g, ' ').trim();
      if (text) return text;
    }
    return '';
  }

  /**
   * Chạy Tesseract tiếng Việt với một ảnh.
   * @param image  ảnh cần đọc
   * @param mode   cách tìm chữ
   * @returns      chữ và các từ kèm khung
   * @throws       như check
   */
  private async readWords(image: Buffer, mode: PageMode): Promise<{ text: string; words: OcrWord[] }> {
    const tsv = await runCommand('tesseract', ['stdin', 'stdout', '-l', 'vie', '--psm', PAGE_MODE[mode], 'tsv'], image);
    return parseTesseractTsv(tsv.toString('utf8'));
  }
}
