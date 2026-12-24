/* Lấy chữ máy (bản 1) của đoạn trích từ tệp thật lúc gửi / sửa đơn, không tin chữ trình duyệt gửi lên.
   Kéo khung: đọc chữ trong khung (OcrService). Bôi đen: đoạn bôi đen có thật ở trang PDF / trong tệp Word thì lấy đúng đoạn đó. */
import { Injectable, Logger } from '@nestjs/common';
import type { FileCite, TextCite } from '@ulaw/shared';
import { OcrService, ocrFileKind } from './ocr.service';
import { pdfPageTexts, withPdfFile } from './pdf-pages';
import { containsQuote, docxText } from './quote-text';

/** Chữ máy dài nhất được lưu (như FileCiteSchema). */
const MACHINE_TEXT_MAX = 2000;

@Injectable()
export class CiteReaderService {
  private readonly logger = new Logger(CiteReaderService.name);

  /** @param ocr  đọc chữ trong khung */
  constructor(private readonly ocr: OcrService) {}

  /**
   * Chữ máy của một đoạn trích. Đọc lỗi (tệp hỏng, chưa cài Tesseract / poppler, quá lâu) thì để trống, không chặn gửi đơn: đoạn trích thành Chưa so.
   * @param content  nội dung tệp; tệp mất trên ổ đĩa: null
   * @param cite     đoạn trích
   * @returns        chữ máy, tối đa MACHINE_TEXT_MAX kí tự; không lấy được: ''
   */
  async machineText(content: Buffer | null, cite: FileCite): Promise<string> {
    if (!content) return '';
    try {
      const text = cite.kind === 'box' ? await this.ocr.readRegion(content, cite) : await this.quoteIfFound(content, cite);
      return text.slice(0, MACHINE_TEXT_MAX);
    } catch (error) {
      this.logger.warn(`Không lấy được chữ máy của đoạn trích: ${String(error)}`);
      return '';
    }
  }

  /**
   * Đoạn bôi đen, nếu có thật ở trang đó của PDF / trong tệp Word.
   * @param content  nội dung tệp PDF / .docx
   * @param cite     đoạn trích bôi đen
   * @returns        đoạn bôi đen; không có trong tệp: ''
   * @throws         như OcrService.check (PDF hỏng, chưa cài poppler)
   */
  private async quoteIfFound(content: Buffer, cite: TextCite): Promise<string> {
    const fullText = ocrFileKind(content) === 'pdf' ? await withPdfFile(content, async (pdfPath) => (await pdfPageTexts(pdfPath))[cite.page - 1] ?? '') : docxText(content);
    return containsQuote(cite.quote, fullText) ? cite.quote : '';
  }
}
