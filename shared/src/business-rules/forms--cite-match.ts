/* Chuẩn hoá chữ, đọc ngày để so chữ máy đọc với chữ người nộp; tìm đoạn trích của câu Tải tệp. Luật so khớp: forms--evidence-match.ts. */
import type { EvidenceCite, FileCite, FileRef } from '../aux-schema/forms--answers';

/** Kết quả so: khớp · lệch · không đọc được (máy không đọc ra chữ nào). */
export type CiteMatch = 'match' | 'mismatch' | 'unread';

/** Tên nhãn kết quả so. */
export const CITE_MATCH_LABEL: Record<CiteMatch, string> = {
  match: 'Khớp',
  mismatch: 'Lệch',
  unread: 'Không đọc được',
};

/**
 * Chuẩn hoá chữ: bỏ dấu (cả đ → d), chữ thường, bỏ kí tự không phải chữ / số, gộp khoảng trắng, bỏ khoảng trắng hai đầu.
 * @param text  chữ gốc, vd "  Nguyễn  Văn-Đức "
 * @returns     vd "nguyen van duc"
 */
export function normalizeCiteText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Đọc một ngày viết theo kiểu Việt Nam: ngày / tháng / năm với một loại dấu ngăn, hoặc "ngày … tháng … năm …". Cả đoạn phải là ngày, kèm chữ khác thì không tính.
 * @param text  chữ gốc, vd "06/05/1993", "6-5-1993", "ngày 06 tháng 05 năm 1993"
 * @returns     'YYYY-MM-DD'; không phải ngày có thật: null
 */
export function parseCiteDate(text: string): string | null {
  const [, first, , middle, last] = /^(\d{1,4})\s*([/.-])\s*(\d{1,2})\s*\2\s*(\d{1,4})$/.exec(text.trim()) ?? /^(?:ngay )?(\d{1,2})( )thang (\d{1,2}) nam (\d{4})$/.exec(normalizeCiteText(text)) ?? [];
  if (!first || !middle || !last) return null;
  // Năm đứng đầu (vd 1993-05-06) hoặc đứng cuối (06/05/1993; năm 2 chữ số: 00–50 là 20xx, 51–99 là 19xx)
  const [day, yearText] = first.length === 4 ? [last, first] : [first, last];
  if (yearText.length !== 2 && yearText.length !== 4) return null;
  const fullYear = yearText.length === 4 ? Number(yearText) : Number(yearText) + (Number(yearText) <= 50 ? 2000 : 1900);
  const [dayNumber, monthNumber] = [Number(day), Number(middle)];
  const date = new Date(Date.UTC(fullYear, monthNumber - 1, dayNumber));
  if (date.getUTCFullYear() !== fullYear || date.getUTCMonth() !== monthNumber - 1 || date.getUTCDate() !== dayNumber) return null;
  return `${String(fullYear).padStart(4, '0')}-${String(monthNumber).padStart(2, '0')}-${String(dayNumber).padStart(2, '0')}`;
}

/**
 * Hai đoạn trích có cùng chỗ trên tệp không (không xét chữ).
 * @param first   đoạn trích thứ nhất
 * @param second  đoạn trích thứ hai
 * @returns       true: cùng trang, cùng khung và góc xoay / cùng đoạn bôi đen
 */
export function isSameCitePlace(first: FileCite | EvidenceCite, second: FileCite | EvidenceCite): boolean {
  if (first.page !== second.page) return false;
  if (first.kind === 'box') return second.kind === 'box' && first.turn === second.turn && first.box.every((edge, index) => edge === second.box[index]);
  return second.kind === 'text' && first.quote === second.quote && first.occurrence === second.occurrence;
}

/** Các đoạn trích của một khung ở câu Tải tệp: mỗi key một đoạn, cùng một chỗ. */
export interface FoundCites {
  /** Vị trí tệp trong câu trả lời */
  fileIndex: number;
  /** Theo thứ tự các key */
  cites: FileCite[];
}

/**
 * Tìm đoạn trích của các key chung một khung, ở tệp nào cũng được.
 * @param files     các tệp của câu trả lời
 * @param checkIds  id các key trong khung
 * @returns         các đoạn trích; thiếu key nào hoặc các key không cùng một chỗ: null
 */
export function findCites(files: readonly FileRef[], checkIds: readonly string[]): FoundCites | null {
  for (const [fileIndex, file] of files.entries()) {
    const cites = checkIds.flatMap((checkId) => file.cites?.find((cite) => cite.checkId === checkId) ?? []);
    if (cites.length === checkIds.length && cites.every((cite) => isSameCitePlace(cite, cites[0]!))) return { fileIndex, cites };
  }
  return null;
}
