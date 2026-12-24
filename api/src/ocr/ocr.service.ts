/* Đọc chữ trong ảnh bằng Tesseract (cài trong image, xem api/Dockerfile). Ảnh đưa qua stdin, không ghi ra ổ đĩa. */
import { spawn } from 'node:child_process';
import { Injectable, Logger } from '@nestjs/common';
import { OCR_MESSAGES, ocrIssue, type OcrResult } from '@ulaw/shared';
import { ApiException } from '../common/api-exception';
import { measurePage } from './measure-page';
import { readPaperData } from './paper-data';
import { enlargeSmallImage, plainImage, prepareImage, turnImage } from './prepare-image';
import { parseTesseractTsv } from './tesseract-tsv';
import { textByRows } from './text-rows';

/** Số ảnh đọc cùng lúc, mỗi ảnh một nhân CPU; ảnh khác xếp hàng để các việc khác của cổng không bị chậm. */
const PARALLEL_READS = 2;

/** Một ảnh đọc quá chừng này (mili giây) thì dừng. */
const READ_TIMEOUT_MS = 30_000;

/** Cách Tesseract tìm chữ (--psm), cả hai đều tự xoay ảnh chụp ngang, ngược. page: chia khối, đọc theo thứ tự như trang văn bản;
    scattered: thấy cụm chữ nào đọc cụm đó, ít sót chữ trong bảng dày đặc. */
const PAGE_MODE = { page: '1', scattered: '12' } as const;
type PageMode = keyof typeof PAGE_MODE;

/** Tesseract đoán hướng trang chắc từ mức này mới xoay ảnh; thấp hơn là đoán bừa. */
const MIN_TURN_CONFIDENCE = 1;

/** Đọc lần đầu chưa đạt thì phóng to lần lượt chừng này lần rồi đọc lại. */
const ENLARGE_SCALES = [2, 3];

/** Các byte đầu của tệp JPG, PNG. */
const IMAGE_SIGNATURES = [Buffer.from([0xff, 0xd8, 0xff]), Buffer.from([0x89, 0x50, 0x4e, 0x47])];

@Injectable()
export class OcrService {
  private readonly logger = new Logger(OcrService.name);
  private running = 0;
  /** Các ảnh đang chờ tới lượt. */
  private readonly waiting: (() => void)[] = [];

  /**
   * Đọc chữ trong một ảnh, chờ tới lượt nếu đang bận.
   * @param upload  nội dung ảnh; không gửi tệp: undefined
   * @returns       chữ, các số đo, trường dữ liệu
   * @throws        ApiException 422 không phải ảnh JPG / PNG, ảnh hỏng · 503 chưa cài Tesseract, đọc quá lâu
   */
  async read(upload: Buffer | undefined): Promise<OcrResult> {
    if (!upload || !IMAGE_SIGNATURES.some((signature) => upload.subarray(0, signature.length).equals(signature))) {
      throw new ApiException(422, OCR_MESSAGES[422]);
    }

    // Hết chỗ thì đợi; ảnh đọc xong nhường thẳng chỗ của mình cho ảnh chờ đầu tiên
    if (this.running >= PARALLEL_READS) await new Promise<void>((resolve) => this.waiting.push(resolve));
    else this.running++;
    try {
      const cannotOpen = (error: unknown): never => {
        this.logger.warn(`Không mở được ảnh: ${String(error)}`);
        throw new ApiException(422, OCR_MESSAGES[422]);
      };
      const image = await this.turnUpright(upload, await plainImage(upload).catch(cannotOpen));
      const prepared = await prepareImage(image).catch(cannotOpen);
      // Lần 1: ảnh đã tiền xử lí
      const result = await this.readPage(prepared, prepared, 'page');
      if (!ocrIssue(result)) return result;

      // Lần 2, 3: phóng to rồi tiền xử lí, cho bảng chữ li ti; ảnh vốn đã lớn thì bỏ qua
      for (const scale of ENLARGE_SCALES) {
        const enlarged = await enlargeSmallImage(image, scale);
        if (!enlarged) break;
        const preparedLarge = await prepareImage(enlarged);
        const enlargedResult = await this.readPage(preparedLarge, preparedLarge, 'scattered');
        if (!ocrIssue(enlargedResult)) return enlargedResult;
      }

      // Lần cuối: ảnh chưa làm phẳng nền; vẫn chưa đạt thì trả kết quả lần 1
      const plainResult = await this.readPage(await plainImage(image), prepared, 'page');
      return ocrIssue(plainResult) ? result : plainResult;
    } finally {
      const next = this.waiting.shift();
      if (next) next();
      else this.running--;
    }
  }

  /**
   * Xoay ảnh chụp ngang, ngược cho đứng: tách hàng, ô phải có trang đứng.
   * @param image  ảnh gốc
   * @param plain  ảnh gốc đã xoay theo hướng chụp, đổi sang xám
   * @returns      ảnh đã xoay; đã đứng sẵn, không đoán được hướng (ít chữ): ảnh gốc
   */
  private async turnUpright(image: Buffer, plain: Buffer): Promise<Buffer> {
    // Ảnh nhỏ thì phóng to để đoán; ít chữ quá thì Tesseract báo lỗi, coi như đã đứng
    const guess = await this.runTesseract((await enlargeSmallImage(plain, 2)) ?? plain, ['-l', 'osd', '--psm', '0']).catch(() => '');
    const numberAfter = (label: string) => Number(new RegExp(`${label}: ([\\d.]+)`).exec(guess)?.[1] ?? 0);
    const degrees = numberAfter('Rotate');
    return degrees && numberAfter('Orientation confidence') > MIN_TURN_CONFIDENCE ? turnImage(image, degrees) : image;
  }

  /**
   * Đọc một ảnh và đo kết quả.
   * @param image     ảnh đưa vào Tesseract
   * @param prepared  ảnh đã tiền xử lí (cùng cỡ), để đo độ phủ chữ
   * @param mode      cách tìm chữ
   * @returns         chữ, các số đo, trường dữ liệu
   */
  private async readPage(image: Buffer, prepared: Buffer, mode: PageMode): Promise<OcrResult> {
    const page = parseTesseractTsv(await this.runTesseract(image, ['-l', 'vie', '--psm', PAGE_MODE[mode], 'tsv']));
    // Kiểu rời rạc trả chữ không theo hàng nên xếp lại; số đo vẫn tính trên mọi từ đã đọc
    const text = mode === 'scattered' ? (textByRows(page.words) ?? page.text) : page.text;
    return { ...(await measurePage({ ...page, text }, prepared)), data: readPaperData(page.words) };
  }

  /**
   * Chạy Tesseract với một ảnh.
   * @param image    ảnh cần đọc
   * @param options  ngôn ngữ, cách đọc, dạng kết quả
   * @returns        kết quả Tesseract in ra
   * @throws         như read
   */
  private runTesseract(image: Buffer, options: string[]): Promise<string> {
    return new Promise((resolve, reject) => {
      const child = spawn('tesseract', ['stdin', 'stdout', ...options], { env: { ...process.env, OMP_THREAD_LIMIT: '1' }, timeout: READ_TIMEOUT_MS });
      const output: Buffer[] = [];
      let errorText = '';
      child.stdout.on('data', (chunk: Buffer) => output.push(chunk));
      child.stderr.on('data', (chunk: Buffer) => (errorText += chunk.toString()));
      // Tesseract thoát trước khi nhận hết ảnh: lỗi thật báo ở close / error
      child.stdin.on('error', () => undefined);
      child.on('error', (error) => {
        this.logger.error(`Không chạy được Tesseract: ${error.message}`);
        reject(new ApiException(503, OCR_MESSAGES[503]));
      });
      child.on('close', (code) => {
        if (code === 0) return resolve(Buffer.concat(output).toString('utf8'));
        this.logger.warn(`Tesseract dừng (mã ${code}): ${errorText.trim()}`);
        // code null: bị dừng vì quá READ_TIMEOUT_MS
        reject(code === null ? new ApiException(503, OCR_MESSAGES[503]) : new ApiException(422, OCR_MESSAGES[422]));
      });
      child.stdin.end(image);
    });
  }
}
