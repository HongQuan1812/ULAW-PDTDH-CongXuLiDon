/* Chữ có sẵn trong PDF: lấy từng từ kèm chỗ nằm (pdftotext -bbox), biết chữ nằm hướng nào, rồi nhặt từ vào các ô (wordsToCells) hoặc tự ghép từ thành ô (ownCells). */
import { execFileSync } from 'node:child_process';
import type { Plane } from './ocr/clean/erase-table-lines/pixel-ops';
import { groupRows } from './ocr/split/split-page';

export type Box = [number, number, number, number];
export interface Word { text: string; box: Box }
/** Một trang: cỡ trang và các từ theo điểm PDF, đúng thứ tự trong tệp. */
export interface PdfPage { size: [number, number]; words: Word[] }
interface Cell { row: number; box: Box; text: string; prob: number }

/** Chiều cao khung chữ của pdftotext so với cỡ chữ app đo (cạnh dài vết mực của chữ cái ở giữa). */
const LETTER_IN_LINE = 0.5;
/** Hai từ cách nhau dưới chừng này lần chiều cao dòng thì cùng ô. */
const WORD_GAP = 0.45;

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = (text: string) => text.replace(/&(#\d+|\w+);/g, (whole, name: string) => (name[0] === '#' ? String.fromCodePoint(Number(name.slice(1))) : (entities[name] ?? whole))).normalize('NFC');
const median = (numbers: number[]) => [...numbers].sort((a, b) => a - b)[numbers.length >> 1] ?? 0;
const middleX = ({ box }: { box: Box }) => (box[0] + box[2]) / 2;
const middleY = ({ box }: { box: Box }) => (box[1] + box[3]) / 2;

/** Các từ của từng trang PDF. */
export function pdfWords(pdf: string): PdfPage[] {
  const html = execFileSync('pdftotext', ['-q', '-enc', 'UTF-8', '-bbox', pdf, '-'], { maxBuffer: 1e9 }).toString('utf8');
  return html.split('<page ').slice(1).map((page) => {
    const [, width, height] = /width="([\d.]+)" height="([\d.]+)"/.exec(page)!;
    const words = [...page.matchAll(/<word xMin="([-\d.]+)" yMin="([-\d.]+)" xMax="([-\d.]+)" yMax="([-\d.]+)">(.*?)<\/word>/g)].map(([, x0, y0, x1, y1, text]) => ({ text: plain(text!), box: [x0, y0, x1, y1].map(Number) as Box }));
    return { size: [Number(width), Number(height)], words };
  });
}

/** Phải xoay trang bao nhiêu độ theo chiều kim đồng hồ để chữ xuôi. Khung của từ dài cho biết chữ nằm ngang hay dọc; hai từ liền nhau, sát nhau trên cùng dòng cho biết đọc về phía nào. */
export function textAngle(words: readonly Word[]): 0 | 90 | 180 | 270 {
  const long = words.filter(({ text }) => [...text].length >= 4);
  const isUpDown = long.filter(({ box }) => box[3] - box[1] > box[2] - box[0]).length > long.length / 2;
  // along: chỉ số toạ độ theo dòng chữ · across: theo bề cao của chữ
  const [along, across] = isUpDown ? [1, 0] : [0, 1];
  let forward = 0;
  words.slice(1).forEach(({ box }, index) => {
    const before = words[index]!.box;
    const thick = before[across + 2]! - before[across]!;
    if (Math.abs(box[across]! - before[across]!) > thick / 4) return;
    const [ahead, behind] = [box[along]! - before[along + 2]!, before[along]! - box[along + 2]!];
    if (ahead > -thick / 4 && ahead < thick) forward++;
    else if (behind > -thick / 4 && behind < thick) forward--;
  });
  return isUpDown ? (forward < 0 ? 90 : 270) : forward < 0 ? 180 : 0;
}

/** Đưa các từ sang px của ảnh đã xoay. */
export function turnWords({ size: [width, height], words }: PdfPage, angle: number, pixelWidth: number, pixelHeight: number): Word[] {
  const turn = (x: number, y: number) => (angle === 90 ? [height - y, x] : angle === 180 ? [width - x, height - y] : angle === 270 ? [y, width - x] : [x, y]) as [number, number];
  const [turnedWidth, turnedHeight] = angle % 180 ? [height, width] : [width, height];
  return words.map(({ text, box }) => {
    const [[ax, ay], [bx, by]] = [turn(box[0], box[1]), turn(box[2], box[3])];
    return { text, box: [(Math.min(ax, bx) / turnedWidth) * pixelWidth, (Math.min(ay, by) / turnedHeight) * pixelHeight, (Math.max(ax, bx) / turnedWidth) * pixelWidth, (Math.max(ay, by) / turnedHeight) * pixelHeight] };
  });
}

/** Cỡ chữ của trang (px), cùng nghĩa với cỡ chữ app đo. */
export const letterSizeOf = (words: readonly Word[]) => median(words.map(({ box }) => box[3] - box[1])) * LETTER_IN_LINE;

/** Cách A: mỗi từ vào ô chứa tâm của nó; ô không có từ nào thì bỏ. lost: số từ không có ô. */
export function wordsToCells(words: readonly Word[], cells: readonly { row: number; box: Box }[], letterSize: number): { cells: Cell[]; lost: number } {
  const inside = cells.map((): Word[] => []);
  let lost = 0;
  for (const word of words) {
    const [x, y, slack] = [middleX(word), middleY(word), letterSize / 3];
    const index = cells.findIndex(({ box: [x0, y0, x1, y1] }) => x >= x0 - slack && x <= x1 + slack && y >= y0 - slack && y <= y1 + slack);
    if (index < 0) lost++;
    else inside[index]!.push(word);
  }
  return { cells: cells.flatMap((cell, index) => (inside[index]!.length ? [{ ...cell, text: textOf(inside[index]!), prob: 1 }] : [])), lost };
}
const textOf = (words: Word[]) => words.sort((a, b) => a.box[0] - b.box[0]).map(({ text }) => text).join(' ');

/** Cách B: từ cùng dòng, sát nhau, không có đường kẻ đứng ở giữa thì là một ô. */
export function ownCells(words: readonly Word[], mask: Plane): { cells: Cell[]; letterSize: number } {
  const isRuleBetween = (left: Word, right: Word) => {
    // Vạch ngăn đi suốt bề cao dòng chữ; nét đứng của chữ thì ngắn hơn
    const [top, bottom] = [Math.round(Math.max(left.box[1], right.box[1])), Math.round(Math.min(left.box[3], right.box[3]))];
    for (let x = Math.floor(left.box[2]); x <= Math.ceil(right.box[0]); x++) {
      let y = top;
      while (y < bottom && mask.pixels[y * mask.width + x]! > 127) y++;
      if (y >= bottom) return true;
    }
    return false;
  };
  const groups: Word[][] = [];
  for (const word of [...words].sort((a, b) => a.box[0] - b.box[0])) {
    const height = word.box[3] - word.box[1];
    const group = groups.find((other) => {
      const last = other.at(-1)!;
      return Math.abs(middleY(last) - middleY(word)) < height / 3 && word.box[0] - last.box[2] < WORD_GAP * height && word.box[0] - last.box[2] > -height / 2 && !isRuleBetween(last, word);
    });
    if (group) group.push(word);
    else groups.push([word]);
  }
  const letterSize = letterSizeOf(words);
  // Khung chữ cao hơn nét chữ: thu lại cho giống khung tách từ ảnh
  const boxes = groups.map((group): Box => {
    const [top, bottom] = [Math.min(...group.map(({ box }) => box[1])), Math.max(...group.map(({ box }) => box[3]))];
    const trim = (bottom - top) * 0.1;
    return [Math.round(group[0]!.box[0]), Math.round(top + trim), Math.round(group.at(-1)!.box[2]), Math.round(bottom - trim)];
  });
  const rows = groupRows(boxes, letterSize);
  return { cells: rows.flatMap((row, number) => row.map((box) => ({ row: number, box, text: textOf(groups[boxes.indexOf(box)]!), prob: 1 }))), letterSize };
}
