/* Đường dẫn http(s):// trong chữ người dùng viết (văn bản có định dạng): tìm ra để hiện thành liên kết bấm được. */

/** Một đường dẫn trong chữ. */
export interface TextLink {
  /** Vị trí kí tự đầu */
  start: number;
  /** Vị trí ngay sau kí tự cuối */
  end: number;
  /** Đường dẫn */
  url: string;
}

/** Đường dẫn: từ http(s):// tới khoảng trắng. */
const LINK_PATTERN = /https?:\/\/[^\s<]+/g;

/** Dấu câu dính ở cuối, thuộc câu chứ không thuộc đường dẫn, vd "xem https://a.vn." */
const TRAILING_PUNCTUATION = /[.,;:!?'"]+$/;

/**
 * Bỏ dấu câu dính cuối đường dẫn; ")" cuối chỉ bỏ khi đường dẫn không có "(" (để giữ đường dẫn kiểu .../A_(B)).
 * @param url  đường dẫn vừa tìm ra
 * @returns    đường dẫn đã bỏ dấu câu cuối
 */
function trimTrailing(url: string): string {
  let trimmed = url;
  for (;;) {
    const next = trimmed.replace(TRAILING_PUNCTUATION, '');
    const withoutParen = next.endsWith(')') && !next.includes('(') ? next.slice(0, -1) : next;
    if (withoutParen === trimmed) return trimmed;
    trimmed = withoutParen;
  }
}

/**
 * Các đường dẫn trong chữ.
 * @param text  chữ
 * @returns     các đường dẫn theo thứ tự, không chồng nhau
 */
export function findTextLinks(text: string): TextLink[] {
  return [...text.matchAll(LINK_PATTERN)].flatMap((match) => {
    const url = trimTrailing(match[0]);
    const start = match.index;
    return /^https?:\/\/./.test(url) ? [{ start, end: start + url.length, url }] : [];
  });
}

/** Thuộc tính của thẻ liên kết: mở thẻ mới, trang kia không điều khiển được trang này. */
export const TEXT_LINK_ATTRS = { target: '_blank', rel: 'noopener noreferrer' } as const;
