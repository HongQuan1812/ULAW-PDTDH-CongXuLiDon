/* Xoay, lật ảnh ở trình xem tệp.
   Lật trái phải trong ảnh trước, rồi xoay theo chiều kim đồng hồ (CSS transform đọc từ phải sang trái). */

/** Góc xoay (theo chiều kim đồng hồ) và lật trái phải của ảnh đang xem. */
export interface PictureTurn {
  rotation: 0 | 90 | 180 | 270;
  flipped: boolean;
}

/** Ảnh như gốc: không xoay, không lật. */
export const NO_TURN: PictureTurn = { rotation: 0, flipped: false };

/**
 * CSS transform của ảnh theo góc xoay, lật.
 * @param turn  góc xoay, lật
 * @returns     vd 'rotate(90deg) scaleX(-1)'; không xoay, không lật: undefined
 */
export function pictureTransform({ rotation, flipped }: PictureTurn): string | undefined {
  const parts = [rotation ? `rotate(${rotation}deg)` : '', flipped ? 'scaleX(-1)' : ''].filter(Boolean);
  return parts.length ? parts.join(' ') : undefined;
}

/**
 * Ảnh có nằm ngang ra không (xoay 90°, 270°): bề ngang, bề dọc đổi chỗ cho nhau.
 * @param turn  góc xoay
 * @returns     true = đổi chỗ
 */
export const turnsSideways = ({ rotation }: Pick<PictureTurn, 'rotation'>): boolean => rotation % 180 !== 0;

/**
 * Bấm Xoay: thêm 90° theo chiều kim đồng hồ.
 * @param turn  kiểu đang xem
 * @returns     kiểu mới
 */
export const turnRight = (turn: PictureTurn): PictureTurn => ({
  ...turn,
  rotation: ((turn.rotation + 90) % 360) as PictureTurn['rotation'],
});

/**
 * Bấm Lật: lật trái phải theo màn hình (ảnh đang nằm ngang thì đổi cả góc để vẫn lật trái phải như người xem thấy).
 * @param turn  kiểu đang xem
 * @returns     kiểu mới
 */
export const flipSideways = (turn: PictureTurn): PictureTurn => ({
  rotation: ((360 - turn.rotation) % 360) as PictureTurn['rotation'],
  flipped: !turn.flipped,
});
