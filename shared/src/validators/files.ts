/* Phân loại tệp để xem trước (theo đuôi tệp). Dùng chung giao diện và máy chủ. */

/** Cách xem trước một tệp: ảnh · PDF · Word (.docx) · Excel (.xlsx) · none = chưa xem trước được (cho tải về). */
export type PreviewKind = 'image' | 'pdf' | 'word' | 'excel' | 'none';

const PREVIEW_KIND_BY_EXTENSION: Record<string, PreviewKind> = {
  jpg: 'image',
  jpeg: 'image',
  png: 'image',
  pdf: 'pdf',
  docx: 'word',
  xlsx: 'excel',
};

/**
 * Đuôi tệp, chữ thường.
 * @param fileName  tên tệp, vd 'Bang-diem.PDF'
 * @returns         vd 'pdf'; không có đuôi: ''
 */
export function fileExtension(fileName: string): string {
  return fileName.includes('.') ? fileName.split('.').pop()!.toLowerCase() : '';
}

/** Đuôi tệp Word: không nhận từ người nộp nữa (phải lưu thành PDF); đơn cũ đã nộp thì vẫn xem, tải về được. */
const WORD_EXTENSIONS: readonly string[] = ['doc', 'docx'];

/**
 * Tệp có phải Word không.
 * @param fileName  tên tệp
 * @returns         true: .doc, .docx
 */
export function isWordFile(fileName: string): boolean {
  return WORD_EXTENSIONS.includes(fileExtension(fileName));
}

/**
 * Đổi Word thành PDF trong danh sách đuôi tệp của câu hỏi. Loại đơn soạn trước khi bỏ Word còn lưu doc, docx, nên mọi chỗ dùng danh sách này phải qua đây.
 * @param extensions  đuôi tệp người soạn đã chọn
 * @returns           danh sách không còn Word, không trùng, vd ['doc', 'docx', 'jpg'] → ['pdf', 'jpg']
 */
export function withoutWord(extensions: readonly string[]): string[] {
  return [...new Set(extensions.map((extension) => (WORD_EXTENSIONS.includes(extension) ? 'pdf' : extension)))];
}

/**
 * Nhãn đuôi tệp (cạnh tên tệp ở ô trả lời, thanh trên trình xem tệp).
 * @param fileName  tên tệp, vd 'bang-diem.pdf'
 * @returns         vd 'PDF'; không có đuôi: 'TỆP'
 */
export function fileExtLabel(fileName: string): string {
  return fileExtension(fileName).toUpperCase() || 'TỆP';
}

/**
 * Cách xem trước của một tệp.
 * @param fileName  tên tệp, vd 'bang-diem.pdf'
 * @returns         loại xem trước; đuôi lạ, không có đuôi, .doc cũ thì 'none'
 */
export function previewKindOf(fileName: string): PreviewKind {
  return PREVIEW_KIND_BY_EXTENSION[fileExtension(fileName)] ?? 'none';
}
