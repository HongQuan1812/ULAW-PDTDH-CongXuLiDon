/* Kiểm đoạn bôi đen của đoạn trích có thật trong tệp: lấy chữ của Word .docx, so đoạn bôi đen với chữ của trang / tệp. */
import PizZip from 'pizzip';

/** Kí tự XML viết thay. */
const XML_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/**
 * Đổi kí tự XML viết thay về kí tự thật (&amp; → &, &#273; → đ).
 * @param text  chữ trong XML
 * @returns     chữ thật
 */
function decodeXml(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, name: string) => {
    if (name[0] !== '#') return XML_ENTITIES[name] ?? entity;
    const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return String.fromCodePoint(code);
  });
}

/**
 * Chữ của một tệp Word .docx (thân văn bản, đầu trang, chân trang): mỗi đoạn một dòng.
 * @param content  nội dung tệp .docx
 * @returns        chữ của tệp; không phải .docx, tệp hỏng: ''
 */
export function docxText(content: Buffer): string {
  try {
    const zip = new PizZip(content);
    const parts = zip.file(/^word\/(document|header\d*|footer\d*)\.xml$/);
    // Bỏ thẻ XML, chỉ còn chữ; hết đoạn thì xuống dòng
    const partText = (xml: string) => decodeXml(xml.replace(/<w:tab\/>/g, '\t').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, ''));
    return parts.map((part) => partText(part.asText())).join('\n');
  } catch {
    return '';
  }
}

/**
 * Bỏ mọi khoảng trắng, xuống dòng; đưa dấu tiếng Việt về một cách viết (NFC). Trình xem và máy chủ ngắt dòng, chèn khoảng trắng khác nhau nên so trên chữ đã gọn.
 * @param text  chữ
 * @returns     chữ đã gọn
 */
const compact = (text: string) => text.normalize('NFC').replace(/\s+/g, '');

/**
 * Đoạn bôi đen có nằm trong chữ của trang / tệp không.
 * @param quote     đoạn bôi đen
 * @param fullText  chữ của trang PDF / cả tệp Word
 * @returns         true: có
 */
export function containsQuote(quote: string, fullText: string): boolean {
  const compactQuote = compact(quote);
  return compactQuote.length > 0 && compact(fullText).includes(compactQuote);
}
