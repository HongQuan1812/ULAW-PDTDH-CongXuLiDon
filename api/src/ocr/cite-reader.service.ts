/* Lấy chữ máy (bản 1) của đoạn trích từ tệp thật lúc gửi / sửa đơn, không tin chữ trình duyệt gửi lên.
   Kéo khung: đọc chữ trong khung (OcrService). Bôi đen: đoạn bôi đen có thật trong tệp Word (ở trang PDF, với đơn cũ) thì lấy đúng đoạn đó. */
import { Injectable, Logger } from '@nestjs/common';
import type { EvidenceCite, FileCite, MachineCell } from '@ulaw/shared';
import { FileStorageService } from '../files/file-storage.service';
import { OcrService, ocrFileKind } from './ocr.service';
import { pdfPageTexts, withPdfFile } from './pdf/pdf-pages';
import { containsQuote, docxText } from './pdf/highlight-check';

/** Đoạn trích của câu tải tệp hoặc của minh chứng. */
export type AnyCite = FileCite | EvidenceCite;

/** Chữ máy lấy được ở một đoạn trích. */
export interface MachineRead {
  text: string;
  /** Các ô kèm nhãn minh chứng; bôi đen chữ thì chưa có */
  cells?: MachineCell[];
}

/** Chữ máy dài nhất được lưu (như FileCiteSchema). */
const MACHINE_TEXT_MAX = 2000;

@Injectable()
export class CiteReaderService {
  private readonly logger = new Logger(CiteReaderService.name);

  /**
   * @param ocr      đọc chữ trong khung
   * @param storage  đọc tệp gốc, để kiểm đoạn bôi đen
   */
  constructor(
    private readonly ocr: OcrService,
    private readonly storage: FileStorageService,
  ) {}

  /**
   * Chữ máy của một đoạn trích; kéo khung thì kèm các ô và nhãn minh chứng. Đọc lỗi (tệp hỏng, ai-vietocr tắt, chưa cài poppler, quá lâu) thì để trống: đoạn trích thành Không đọc được, đơn không gửi được.
   * @param storagePath  chỗ lưu tệp
   * @param cite         đoạn trích
   * @param besidePaths  các tệp nộp cùng chỗ, để nối bảng bị cắt
   * @returns            chữ máy, tối đa MACHINE_TEXT_MAX kí tự; không lấy được: '' (kéo khung: không có ô nào)
   */
  async readCite(storagePath: string, cite: AnyCite, besidePaths: readonly string[] = []): Promise<MachineRead> {
    try {
      const { text, cells }: MachineRead = cite.kind === 'box' ? await this.ocr.readRegion(storagePath, cite, besidePaths) : { text: await this.quoteIfFound(storagePath, cite) };
      return { text: text.slice(0, MACHINE_TEXT_MAX), cells };
    } catch (error) {
      this.logger.warn(`Không lấy được chữ máy của đoạn trích: ${String(error)}`);
      return { text: '', cells: cite.kind === 'box' ? [] : undefined };
    }
  }

  /**
   * Đoạn bôi đen, nếu có thật ở trang đó của PDF / trong tệp Word.
   * @param storagePath  chỗ lưu tệp PDF / .docx
   * @param cite         đoạn trích bôi đen
   * @returns            đoạn bôi đen; không có trong tệp, tệp mất trên ổ đĩa: ''
   * @throws             như OcrService.check (PDF hỏng, chưa cài poppler)
   */
  private async quoteIfFound(storagePath: string, cite: Extract<AnyCite, { kind: 'text' }>): Promise<string> {
    const content = await this.storage.read(storagePath);
    if (!content) return '';
    const fullText = ocrFileKind(content) === 'pdf' ? await withPdfFile(content, async (pdfPath) => (await pdfPageTexts(pdfPath))[cite.page - 1] ?? '') : docxText(content);
    return containsQuote(cite.quote, fullText) ? cite.quote : '';
  }
}
