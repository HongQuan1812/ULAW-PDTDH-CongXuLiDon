/* Tệp multer đưa vào bộ nhớ, dùng chung cho các API nhận multipart (tệp tạm, nộp / sửa đơn, mẫu xuất). */

/** Tệp multer đưa vào bộ nhớ (chỉ các trường dùng tới; tránh phụ thuộc @types/multer). */
export interface MulterFile {
  fieldname: string;
  originalname: string;
  buffer: Buffer;
}

/**
 * Tên tệp người dùng đặt. Multer đọc tên tệp theo latin1; trình duyệt gửi UTF-8, nên đổi lại để chữ có dấu không bị vỡ.
 * @param file  tệp multer
 * @returns     vd 'Bảng điểm.pdf'
 */
export function uploadedNameOf(file: MulterFile): string {
  return Buffer.from(file.originalname, 'latin1').toString('utf8');
}
