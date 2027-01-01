/* Tách một trang đã làm sạch thành các ô, mỗi ô một dòng chữ, vì VietOCR chỉ đọc được mỗi lần một dòng. Chỉ tính trên điểm ảnh, không cần model.
   1 tìm mực, vết chữ (letter-marks.ts) · 2 cắt thành ô (cut-cells.ts) · 3 xếp ô thành hàng. Làm ở cả hai hướng để biết trang có nằm dọc không.
   Chạy ở luồng riêng (split-page-in-worker.ts). Thuật toán: bản 9 của thực nghiệm tách ô (experiments/vietocr/README.md). */
import { median } from '../clean/erase-table-lines/number-stats';
import { transpose, type Plane } from '../clean/erase-table-lines/pixel-ops';
import type { CellBox, PageCells } from '../frame/cells-in-frame';
import { cutCells, type CutCell } from './cut-cells';
import { findLetterMarks, findPageInk, markHeight, markWidth, type PageInk } from './letter-marks';

/** Hướng xoay trái có phần ô chứa cả từ hơn hướng gốc từ chừng này mới coi là trang dọc. */
const VERTICAL_MARGIN = 0.05;
/** Ô có từ chừng này vết chữ là chứa cả từ. */
const WORD_MARKS = 3;
/** Ô cùng hàng khi lệch nhau ít hơn chừng này lần cỡ chữ, cộng thêm một phần khoảng cách ngang (ảnh hơi nghiêng). */
const ROW_REACH = 0.6;
const ROW_SLOPE = 0.03;
/** Giữa hàng tính theo chừng này ô cuối. */
const ROW_TAIL = 6;

/** Kết quả tách một trang. */
export interface PageSplit {
  /** Trang và các ô; trang ngược đầu thì chưa biết ở bước này */
  page: Omit<PageCells, 'upsideDown'>;
  /** Phần vết chữ nằm trong các ô dính nhiều dòng (0–100, làm tròn). Dòng dài bị nghiêng, giấy cong thì các dòng dính nhau, không đọc được (quality/page-verdict.ts) */
  mergedLines: number;
}

/** Kết quả cắt thử ở một hướng. */
interface CutPage {
  letter: number;
  cells: CutCell[];
  /** Phần ô chứa cả từ (0–1): chữ nằm ngang thì cao, chữ nằm dọc thì chữ rời nhau nên thấp */
  wordShare: number;
}

/**
 * Xoay trái 90°.
 * @param plane  ảnh
 * @returns      ảnh mới
 */
function turnLeft(plane: Plane): Plane {
  const { pixels, width, height } = transpose(plane);
  const turned = new Uint8Array(pixels.length);
  for (let y = 0; y < height; y++) turned.set(pixels.subarray((height - 1 - y) * width, (height - y) * width), y * width);
  return { pixels: turned, width, height };
}

/**
 * Cắt trang ở đúng hướng đang có.
 * @param input  mực, chỗ gần đường kẻ
 * @returns      cỡ chữ, các ô, phần ô chứa cả từ
 */
function cutPage({ ink, nearRules }: PageInk): CutPage {
  const { marks, passes } = findLetterMarks(ink);
  const cells = passes.flatMap((pass) => cutCells(marks, pass, nearRules));
  const centres = passes[0]!.kept.map((id) => [marks.minX[id]! + markWidth(marks, id) / 2, marks.minY[id]! + markHeight(marks, id) / 2] as const);
  const withWord = cells.filter(({ box: [x0, y0, x1, y1] }) => centres.filter(([x, y]) => x0 <= x && x < x1 && y0 <= y && y < y1).length >= WORD_MARKS);
  return { letter: passes[0]!.letter, cells, wordShare: centres.length && cells.length ? withWord.length / cells.length : 0 };
}

/**
 * Xếp các ô thành hàng của cả trang để ghép chữ, chịu được ảnh hơi nghiêng.
 * @param boxes   các ô
 * @param letter  cỡ chữ
 * @returns       các hàng từ trên xuống, mỗi hàng là các ô từ trái sang phải
 */
export function groupRows(boxes: readonly CellBox[], letter: number): CellBox[][] {
  const middleOf = ([, top, , bottom]: CellBox) => (top + bottom) / 2;
  const rows: { boxes: CellBox[]; right: number; middle: number }[] = [];
  for (const box of boxes.toSorted((a, b) => a[0] - b[0])) {
    let nearest: (typeof rows)[number] | null = null;
    let least = Infinity;
    for (const row of rows) {
      const gap = Math.max(0, box[0] - row.right);
      const distance = Math.abs(middleOf(box) - row.middle);
      if (distance < ROW_REACH * letter + ROW_SLOPE * gap && distance < least) [nearest, least] = [row, distance];
    }
    if (!nearest) {
      rows.push({ boxes: [box], right: box[2], middle: middleOf(box) });
      continue;
    }
    nearest.boxes.push(box);
    nearest.right = Math.max(nearest.right, box[2]);
    nearest.middle = median(nearest.boxes.slice(-ROW_TAIL).map(middleOf));
  }
  return rows.sort((a, b) => a.middle - b.middle).map((row) => row.boxes);
}

/**
 * Tách một trang thành ô; trang nằm dọc thì xoay trái 90° rồi mới tách.
 * @param clean  ảnh sạch xám
 * @param rules  mặt nạ đường kẻ 0 / 1, cùng cỡ
 * @returns      các ô theo hướng đọc, phần chữ bị dính dòng
 */
export function splitPage(clean: Plane, rules: Plane): PageSplit {
  const ink = findPageInk(clean, rules);
  const turnedInk: PageInk = { ink: turnLeft(ink.ink), nearRules: turnLeft(ink.nearRules) };
  const [upright, sideways] = [cutPage(ink), cutPage(turnedInk)];
  const turned = sideways.wordShare - upright.wordShare >= VERTICAL_MARGIN;
  const { letter, cells } = turned ? sideways : upright;

  const letters = cells.reduce((sum, cell) => sum + cell.letters, 0);
  const merged = cells.reduce((sum, cell) => sum + (cell.isMerged ? cell.letters : 0), 0);
  return {
    page: {
      turned,
      size: turned ? [clean.height, clean.width] : [clean.width, clean.height],
      letterSize: letter,
      cells: groupRows(cells.map(({ box }) => box), letter).flatMap((boxes, row) => boxes.map((box) => ({ row, box }))),
    },
    mergedLines: letters ? Math.round((merged / letters) * 100) : 0,
  };
}
