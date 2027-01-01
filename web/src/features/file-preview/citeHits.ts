/* Tô đoạn trích trên tệp (theo trình xem Quản lý công việc): màu theo thông tin cần xác minh, khung trên ảnh / trang PDF, khối tô trên chữ của Word (và PDF của đơn cũ).
   Mỗi khung tô có biến màu --hitFill, --hitLine. */
import type { CSSProperties } from 'react';
import { compactText, type CitePlace } from './citePick';

/** Màu bút dạ: [nền, viền]; thông tin thứ i dùng màu i, quay vòng. */
export const CITE_HUES: readonly (readonly [string, string])[] = [
  ['rgba(246,206,70,.36)', '#B98900'],
  ['rgba(83,177,253,.28)', '#1F78D1'],
  ['rgba(50,213,131,.26)', '#0E8A4F'],
  ['rgba(246,112,199,.26)', '#C11574'],
  ['rgba(155,138,251,.30)', '#6941C6'],
  ['rgba(253,133,58,.28)', '#C4520B'],
];

/** Một đoạn trích tô trên tệp. */
export interface CiteHit {
  /** id thông tin cần xác minh */
  id: string;
  place: CitePlace;
  /** màu nền, màu viền */
  fill: string;
  line: string;
}

/** Khung tô trên tệp và đoạn đang chọn. */
export interface CiteHits {
  hits: readonly CiteHit[];
  /** đoạn đang chọn (thông tin đang trích); không có: null */
  currentId: string | null;
}

/**
 * Màu của thông tin thứ index.
 * @param index  vị trí thông tin trong câu hỏi
 * @returns      [nền, viền]
 */
export const hueOf = (index: number) => CITE_HUES[index % CITE_HUES.length]!;

/**
 * Biến màu của một khung tô (style của phần tử).
 * @param hit  màu nền, viền
 * @returns    style React
 */
export const hitStyle = (hit: Pick<CiteHit, 'fill' | 'line'>) => ({ '--hitFill': hit.fill, '--hitLine': hit.line }) as CSSProperties;

/** Lớp CSS của khối tô trên chữ PDF / Word (CSS Module của trình xem). */
export interface TextHitClasses {
  hit: string;
  current: string;
  shape: string;
  shapeFill: string;
  shapeEdge: string;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Nối các dòng liền nhau của một đoạn trích: khe giữa hai dòng (nhỏ hơn một dòng) chia đôi cho hai dòng, để các dòng thành một khối.
 * @param lines  ô chữ mỗi dòng
 * @returns      các ô đã kéo giãn theo chiều dọc, xếp từ trên xuống
 */
function bridgeLines(lines: readonly DOMRect[]): DOMRect[] {
  const sorted = [...lines].sort((first, second) => first.top - second.top);
  const meets = (upper: DOMRect, lower: DOMRect) => lower.top > upper.bottom && lower.top - upper.bottom < Math.min(upper.height, lower.height);
  return sorted.map((rect, index) => {
    const previous = sorted[index - 1];
    const next = sorted[index + 1];
    const top = previous && meets(previous, rect) ? (previous.bottom + rect.top) / 2 : rect.top;
    const bottom = next && meets(rect, next) ? (rect.bottom + next.top) / 2 : rect.bottom;
    return new DOMRect(rect.left, top, rect.width, bottom - top);
  });
}

/**
 * Hình gộp của các ô chữ: chia lưới theo mép các ô, tô ô lưới nằm trong ô chữ nào đó; viền là cạnh ô lưới giáp chỗ trống.
 * @param rects  các ô chữ (tọa độ theo khung SVG)
 * @returns      đường nền, đường viền ngoài
 */
function unionOutline(rects: readonly DOMRect[]): { fill: string; edge: string } {
  const xs = [...new Set(rects.flatMap((rect) => [rect.left, rect.right]))].sort((first, second) => first - second);
  const ys = [...new Set(rects.flatMap((rect) => [rect.top, rect.bottom]))].sort((first, second) => first - second);
  const covered = (column: number, row: number) => {
    if (column < 0 || row < 0 || column >= xs.length - 1 || row >= ys.length - 1) return false;
    const x = (xs[column]! + xs[column + 1]!) / 2;
    const y = (ys[row]! + ys[row + 1]!) / 2;
    return rects.some((rect) => x > rect.left && x < rect.right && y > rect.top && y < rect.bottom);
  };

  // Nền: mỗi hàng lưới gộp các ô liền nhau thành một hình chữ nhật
  let fill = '';
  for (let row = 0; row < ys.length - 1; row++) {
    for (let column = 0; column < xs.length - 1; column++) {
      if (!covered(column, row)) continue;
      const start = column;
      while (covered(column + 1, row)) column++;
      fill += `M${xs[start]} ${ys[row]}H${xs[column + 1]}V${ys[row + 1]}H${xs[start]}Z`;
    }
  }

  // Viền: cạnh của ô lưới được tô mà bên kia là chỗ trống
  let edge = '';
  for (let row = 0; row < ys.length - 1; row++) {
    for (let column = 0; column < xs.length - 1; column++) {
      if (!covered(column, row)) continue;
      const [left, right, top, bottom] = [xs[column]!, xs[column + 1]!, ys[row]!, ys[row + 1]!];
      if (!covered(column, row - 1)) edge += `M${left} ${top}H${right}`;
      if (!covered(column, row + 1)) edge += `M${left} ${bottom}H${right}`;
      if (!covered(column - 1, row)) edge += `M${left} ${top}V${bottom}`;
      if (!covered(column + 1, row)) edge += `M${right} ${top}V${bottom}`;
    }
  }
  return { fill, edge };
}

/**
 * Các ô chữ (một ô mỗi dòng) của lần xuất hiện thứ occurrence của một câu trong một khối, tọa độ theo khung chứa.
 * Bỏ qua khoảng trắng khi so (chữ của PDF thường mất, thêm khoảng trắng ở chỗ xuống dòng).
 * @param scope       khối để tìm (trang PDF / các trang Word)
 * @param quote       câu cần tìm
 * @param occurrence  lần xuất hiện thứ mấy (từ 0); không còn lần đó thì lấy lần đầu
 * @param origin      khung chứa lớp tô
 * @returns           các ô chữ; không tìm thấy: []
 */
function textRects(scope: HTMLElement, quote: string, occurrence: number, origin: DOMRect): DOMRect[] {
  // Chữ không trắng của khối, nhớ vị trí trong nút chữ
  const chars: { node: Text; offset: number }[] = [];
  let haystack = '';
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    for (let offset = 0; offset < node.data.length; offset++) {
      if (/\s/.test(node.data[offset]!)) continue;
      chars.push({ node, offset });
      haystack += node.data[offset];
    }
  }

  // Tìm lần xuất hiện cần tô
  const needle = compactText(quote);
  if (!needle) return [];
  let at = haystack.indexOf(needle);
  for (let count = 0; count < occurrence && at >= 0; count++) {
    const next = haystack.indexOf(needle, at + 1);
    if (next < 0) break;
    at = next;
  }
  if (at < 0) return [];
  const start = chars[at]!;
  const end = chars[at + needle.length - 1]!;
  const range = document.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset + 1);

  // Gộp các ô cùng dòng thành một ô
  const lines: DOMRect[] = [];
  for (const rect of range.getClientRects()) {
    if (!rect.width || !rect.height) continue;
    const sameLine = lines.find((line) => Math.abs(line.top + line.height / 2 - (rect.top + rect.height / 2)) < Math.min(line.height, rect.height) / 2);
    if (sameLine) {
      const left = Math.min(sameLine.left, rect.left);
      const top = Math.min(sameLine.top, rect.top);
      lines[lines.indexOf(sameLine)] = new DOMRect(left, top, Math.max(sameLine.right, rect.right) - left, Math.max(sameLine.bottom, rect.bottom) - top);
    } else lines.push(rect);
  }
  return lines.map((rect) => new DOMRect(rect.left - origin.left, rect.top - origin.top, rect.width, rect.height));
}

/**
 * Vẽ khối tô các đoạn bôi đen trên chữ của trang PDF / Word vào một lớp phủ (thay các khối cũ).
 * @param layer     lớp phủ, nằm trong khung chứa (position: relative)
 * @param scopeOf   khối chữ để tìm một đoạn (PDF: trang của đoạn; Word: cả tệp); không có: bỏ qua đoạn đó
 * @param citeHits  khung tô, đoạn đang chọn (chỉ vẽ đoạn bôi đen)
 * @param classes   lớp CSS của khối tô
 */
export function drawTextHits(layer: HTMLElement, scopeOf: (page: number) => HTMLElement | undefined, { hits, currentId }: CiteHits, classes: TextHitClasses): void {
  const origin = layer.getBoundingClientRect();
  const PAD = 2;
  const marks = hits.flatMap((hit) => {
    // Ô chữ mỗi dòng (nới ra PAD), nối các dòng liền nhau
    const place = hit.place;
    const scope = place.kind === 'text' ? scopeOf(place.page) : undefined;
    if (place.kind !== 'text' || !scope) return [];
    const found = textRects(scope, place.quote, place.occurrence, origin);
    if (!found.length) return [];
    const lines = bridgeLines(found.map((rect) => new DOMRect(rect.left - PAD, rect.top - PAD, rect.width + PAD * 2, rect.height + PAD * 2)));

    // Một khung SVG bao các dòng: nền gộp, chỉ viền ngoài
    const left = Math.min(...lines.map((rect) => rect.left));
    const top = Math.min(...lines.map((rect) => rect.top));
    const width = Math.max(...lines.map((rect) => rect.right)) - left;
    const height = Math.max(...lines.map((rect) => rect.bottom)) - top;
    const outline = unionOutline(lines.map((rect) => new DOMRect(rect.left - left, rect.top - top, rect.width, rect.height)));
    const mark = document.createElementNS(SVG_NS, 'svg');
    mark.setAttribute('class', `${classes.hit} ${classes.shape} ${hit.id === currentId ? classes.current : ''}`);
    mark.setAttribute('viewBox', `0 0 ${width} ${height}`);
    mark.dataset.citeId = hit.id;
    mark.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px;--hitFill:${hit.fill};--hitLine:${hit.line}`;
    for (const [className, path] of [
      [classes.shapeFill, outline.fill],
      [classes.shapeEdge, outline.edge],
    ] as const) {
      const shape = document.createElementNS(SVG_NS, 'path');
      shape.setAttribute('class', className);
      shape.setAttribute('d', path);
      mark.append(shape);
    }
    return [mark];
  });
  // Đoạn đang chọn vẽ sau cùng cho nằm trên
  layer.replaceChildren(...marks.sort((first, second) => Number(first.dataset.citeId === currentId) - Number(second.dataset.citeId === currentId)));
}
