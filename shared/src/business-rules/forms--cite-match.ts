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

/** Chữ máy hay đọc nhầm thành chữ số, đổi lại trước khi so kiểu Số (chỉ bản máy đọc). */
const DIGIT_LOOKALIKES: Record<string, string> = { O: '0', o: '0', D: '0', Q: '0', I: '1', l: '1', '|': '1', i: '1', S: '5', s: '5', B: '8', Z: '2', z: '2' };

/**
 * Chuẩn hoá chữ kiểu Chữ: bỏ dấu (cả đ → d), chữ thường, bỏ kí tự không phải chữ / số, gộp khoảng trắng, bỏ khoảng trắng hai đầu.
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
 * Đổi chữ máy hay đọc nhầm thành chữ số (O → 0, l → 1…). Chỉ đổi trong cụm không có khoảng trắng mà đã có chữ số,
 * để chữ thường (vd "Sinh", "Số") không thành số.
 * @param text  chữ máy đọc, vd "Sinh 06/O5/l993"
 * @returns     vd "Sinh 06/05/1993"
 */
export function fixDigitLookalikes(text: string): string {
  return text.replace(/\S+/g, (chunk) => (/\d/.test(chunk) ? chunk.replace(/[ODQIl|iSsBZzo]/g, (letter) => DIGIT_LOOKALIKES[letter] ?? letter) : chunk));
}

/**
 * Đọc một ngày viết theo kiểu Việt Nam: ngày / tháng / năm với mọi dấu ngăn, hoặc "ngày … tháng … năm …".
 * @param text         chữ gốc, vd "06/05/1993", "6-5-1993", "ngày 06 tháng 05 năm 1993"
 * @param fromMachine  bản máy đọc: đổi chữ hay nhầm thành số trước
 * @returns            'YYYY-MM-DD'; không phải ngày có thật: null
 */
export function parseCiteDate(text: string, fromMachine: boolean): string | null {
  const source = fromMachine ? fixDigitLookalikes(text) : text;
  const numbers = source.match(/\d+/g);
  if (!numbers || numbers.length !== 3) return null;
  // Năm đứng đầu (vd 1993-05-06) hoặc đứng cuối (06/05/1993; năm 2 chữ số: 00–50 là 20xx, 51–99 là 19xx)
  const yearFirst = numbers[0].length === 4;
  const [day, month, yearText] = yearFirst ? [numbers[2], numbers[1], numbers[0]] : numbers;
  if (yearText.length !== 2 && yearText.length !== 4) return null;
  const fullYear = yearText.length === 4 ? Number(yearText) : Number(yearText) + (Number(yearText) <= 50 ? 2000 : 1900);
  const [dayNumber, monthNumber] = [Number(day), Number(month)];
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
