/* Tách chữ trên giấy thành trường dữ liệu, bảng. Chỉ theo dáng chữ (dấu hai chấm, chữ hoa, số ô mỗi hàng) và vài nhãn hay gặp, không theo mẫu giấy nào.
   Bản thử: 12 mẫu giấy thật mới lấy đúng 43% số trường; bảng mới tách hàng, chưa chia đúng cột. */
import { PAPER_KEYS, type PaperData } from '@ulaw/shared';
import type { OcrWord } from './tesseract-tsv';
import { textRows, type TextCell } from './text-rows';

/** Từ có độ tự tin dưới mức này là vệt bẩn, bỏ. */
const MIN_WORD_CONFIDENCE = 20;

/** Nhãn hay gặp trên giấy tờ (không dấu), để nhận ra trường khi giấy không có hoặc đọc sót dấu hai chấm. */
const KNOWN_LABELS = [
  ...['ho va ten', 'ho ten', 'ho ten sinh vien', 'ngay sinh', 'noi sinh', 'gioi tinh', 'dan toc', 'quoc tich', 'dia chi', 'so dien thoai', 'email'],
  ...['ma sinh vien', 'mssv', 'ma so sinh vien', 'lop', 'khoa', 'khoa hoc', 'nganh', 'nganh dao tao', 'bac dao tao', 'he dao tao', 'hinh thuc dao tao'],
  ...['xep loai', 'xep loai hoc tap', 'xep loai ren luyen', 'xep loai tot nghiep', 'diem trung binh', 'nam tot nghiep'],
  ...['so hieu', 'so vao so', 'so vao so cap bang', 'so cccd', 'so cmnd', 'ngay cap', 'noi cap', 'chan doan'],
];

/** Quốc hiệu, tiêu ngữ: bỏ qua. */
const NATIONAL_HEADINGS = ['cong hoa xa hoi chu nghia viet nam', 'doc lap tu do hanh phuc'];

/** Dòng mở đầu bằng loại cơ quan (không dấu). */
const ORGANIZATION = /^(truong|benh vien|cong ty|uy ban|ubnd|so |trung tam|hoc vien|vien |phong |cong an|dai hoc|bo )/;

/** Nhãn trước dấu hai chấm: mở đầu bằng chữ hoa; dấu hai chấm liền chữ số là giờ (07:30), không phải nhãn. */
const LABEL = /(?:^|\s)(\p{Lu}[\p{L}\p{N}./() ]{1,45}?)\s*:(?!\d)/gu;

/** Hàng của bảng có ít nhất chừng này ô, và trong hai hàng trên, hai hàng dưới có ít nhất chừng này hàng cùng dạng. */
const TABLE_MIN_CELLS = 3;
const TABLE_MIN_NEIGHBORS = 2;

/** @returns  chữ thường, không dấu, chỉ còn chữ và số: 'Ngày  sinh.' → 'ngay sinh' */
const plainText = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * Số chữ phải thêm, bớt, đổi để chuỗi này thành chuỗi kia.
 * @returns  0: giống hệt
 */
function editDistance(from: string, to: string): number {
  let previous = Array.from({ length: to.length + 1 }, (_, index) => index);
  for (let i = 1; i <= from.length; i++) {
    const current = [i];
    for (let j = 1; j <= to.length; j++) {
      current[j] = Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + (from[i - 1] === to[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[to.length]!;
}

/** @returns  chữ có là một trong các mẫu không, cho phép đọc sai 1/5 số chữ */
const matchesAny = (text: string, samples: readonly string[]) => {
  const plain = plainText(text);
  return samples.some((sample) => editDistance(plain, sample) <= Math.floor(sample.length / 5));
};

/** @returns  hàng có dáng hàng của bảng: nhiều ô, không có nhãn */
const looksLikeTableRow = (row: TextCell[] | undefined) => !!row && row.length >= TABLE_MIN_CELLS && !row.some((cell) => cell.text.includes(':'));

/**
 * Tìm tiêu đề (dòng viết hoa, chữ to nhất ở phần trên) và cơ quan cấp (dòng tên cơ quan gần nhất phía trên tiêu đề).
 * @param rows  các hàng ngoài bảng
 * @returns     hai ô; không thấy: undefined
 */
function findHeading(rows: TextCell[][]): { title: TextCell | undefined; issuer: TextCell | undefined } {
  const cells = rows.flat().filter((cell) => !cell.text.includes(':'));
  const candidates = cells
    .filter((cell) => {
      const letters = cell.text.replace(/[^\p{L}]/gu, '');
      return letters.length >= 6 && letters === letters.toUpperCase() && !ORGANIZATION.test(plainText(cell.text));
    })
    .sort((a, b) => b.height - a.height);

  // Ưu tiên phần trên trường đầu tiên; không có thì cả trang
  const firstLabelTop = rows.find((row) => row.some((cell) => cell.text.includes(':')))?.[0]?.top ?? Infinity;
  const title = candidates.find((cell) => cell.top <= firstLabelTop) ?? candidates[0];
  const issuer = title && cells.filter((cell) => cell.top < title.top && ORGANIZATION.test(plainText(cell.text))).at(-1);
  return { title, issuer };
}

/**
 * Tách các từ đọc được thành trường dữ liệu, bảng, phần còn lại.
 * @param words  các từ, trang đứng thẳng
 * @returns      dữ liệu; quốc hiệu, tiêu ngữ bị bỏ, mọi dòng khác đều nằm ở một trong ba phần
 */
export function readPaperData(words: readonly OcrWord[]): PaperData {
  const rows = textRows(words.filter((word) => word.confidence >= MIN_WORD_CONFIDENCE))
    .map((row) => row.filter((cell) => !matchesAny(cell.text, NATIONAL_HEADINGS)))
    .filter((row) => row.length);
  const data: PaperData = { fields: [], tables: [], others: [] };

  const isTableRow = rows.map((row, index) => looksLikeTableRow(row) && [-2, -1, 1, 2].filter((step) => looksLikeTableRow(rows[index + step])).length >= TABLE_MIN_NEIGHBORS);
  const { title, issuer } = findHeading(rows.filter((_, index) => !isTableRow[index]));
  if (title) data.fields.push({ key: PAPER_KEYS.title, value: title.text, confidence: title.confidence });
  if (issuer) data.fields.push({ key: PAPER_KEYS.issuer, value: issuer.text, confidence: issuer.confidence });

  let lastTableRow = -Infinity;
  rows.forEach((row, index) => {
    if (isTableRow[index]) {
      // Cách hàng bảng trước một hàng (tên môn xuống dòng) vẫn là cùng bảng
      if (index - lastTableRow > 2) data.tables.push([]);
      data.tables.at(-1)!.push(row.map((cell) => cell.text));
      lastTableRow = index;
      return;
    }

    const cells = row.filter((cell) => cell !== title && cell !== issuer);
    for (let position = 0; position < cells.length; position++) {
      const cell = cells[position]!;
      const next = cells[position + 1];
      const labels = [...cell.text.matchAll(LABEL)];

      // "Nhãn: giá trị", một ô có thể có nhiều cặp; cặp cuối không có giá trị thì lấy ô kế bên
      if (labels.length) {
        const before = cell.text.slice(0, labels[0]!.index).trim();
        if (before) data.others.push(before);
        labels.forEach((label, order) => {
          const value = cell.text.slice(label.index + label[0].length, labels[order + 1]?.index).trim();
          const takesNext = !value && order === labels.length - 1 && next && next.text.search(LABEL) < 0;
          if (takesNext) position++;
          data.fields.push({ key: label[1]!.trim(), value: takesNext ? next.text : value, confidence: takesNext ? Math.min(cell.confidence, next.confidence) : cell.confidence });
        });
      } else if (next && matchesAny(cell.text, KNOWN_LABELS)) {
        position++;
        data.fields.push({ key: cell.text, value: next.text, confidence: Math.min(cell.confidence, next.confidence) });
      } else data.others.push(cell.text);
    }
  });
  return data;
}
