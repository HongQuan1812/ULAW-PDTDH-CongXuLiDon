/* So chữ máy đọc trong đoạn trích với chữ người nộp ghi, theo kiểu của thông tin cần xác minh (Chữ / Số / Ngày).
   Cả hai bản được chuẩn hoá rồi so bằng nhau. Lệch chỉ gắn cờ cho người xử lí đơn, không chặn gửi đơn. */
import type { CheckKind, FileCheck } from '../aux-schema/form-types--question-types';
import type { FileCite, FileRef } from '../aux-schema/forms--answers';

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
 * Chuẩn hoá chữ kiểu Số: chỉ giữ chữ số.
 * @param text         chữ gốc, vd "079 203-001 234"
 * @param fromMachine  bản máy đọc: đổi chữ hay nhầm (O → 0, l → 1…) trước khi bỏ kí tự khác
 * @returns            vd "079203001234"
 */
export function normalizeCiteNumber(text: string, fromMachine: boolean): string {
  return (fromMachine ? fixDigitLookalikes(text) : text).replace(/\D/g, '');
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
 * Chuẩn hoá một bản chữ theo kiểu thông tin.
 * @param kind         kiểu thông tin
 * @param text         chữ gốc
 * @param fromMachine  bản máy đọc hay bản người nộp
 * @returns            chuỗi đã chuẩn hoá để so
 */
function normalizeByKind(kind: CheckKind, text: string, fromMachine: boolean): string {
  if (kind === 'text') return normalizeCiteText(text);
  if (kind === 'number') return normalizeCiteNumber(text, fromMachine);
  return parseCiteDate(text, fromMachine) ?? normalizeCiteNumber(text, fromMachine);
}

/**
 * So chữ máy đọc với chữ người nộp.
 * @param kind         kiểu thông tin
 * @param machineText  chữ máy đọc trong khung
 * @param typedText    chữ người nộp ghi
 * @returns            khớp · lệch · không đọc được (máy không đọc ra chữ nào)
 */
export function matchCite(kind: CheckKind, machineText: string, typedText: string): CiteMatch {
  const machine = normalizeByKind(kind, machineText, true);
  if (!machine) return 'unread';
  return machine === normalizeByKind(kind, typedText, false) ? 'match' : 'mismatch';
}

/** Một đoạn trích tìm được cho một thông tin cần xác minh: tệp chứa nó và vị trí tệp trong câu trả lời. */
export interface FoundCite {
  file: FileRef;
  fileIndex: number;
  cite: FileCite;
}

/**
 * Tìm đoạn trích của một thông tin trong các tệp của câu trả lời (mỗi thông tin đúng một đoạn, ở tệp nào cũng được).
 * @param files    các tệp của câu trả lời
 * @param checkId  id thông tin cần xác minh
 * @returns        đoạn trích đầu tiên tìm được; chưa trích: null
 */
export function findCite(files: readonly FileRef[], checkId: string): FoundCite | null {
  for (const [fileIndex, file] of files.entries()) {
    const cite = file.cites?.find((candidate) => candidate.checkId === checkId);
    if (cite) return { file, fileIndex, cite };
  }
  return null;
}

/**
 * Các thông tin cần xác minh chưa có đoạn trích.
 * @param checks  thông tin cần xác minh của câu hỏi
 * @param files   các tệp của câu trả lời
 * @returns       các thông tin còn thiếu, theo thứ tự của câu hỏi
 */
export function missingChecks(checks: readonly FileCheck[], files: readonly FileRef[]): FileCheck[] {
  return checks.filter((check) => !findCite(files, check.id));
}
