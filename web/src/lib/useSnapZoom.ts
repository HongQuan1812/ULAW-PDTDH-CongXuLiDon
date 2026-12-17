/* Đổi cỡ theo nấc (trình xem tệp):
   đang kéo / chụm thì cỡ liền mạch theo tay, nhả ra thì trượt về nấc gần nhất (máy bật giảm chuyển động: về ngay), tới nơi thì chốt nấc.
   Có thể nhiều trục, mỗi trục một bộ nấc.
   Bên gọi lo phần riêng: nhận cử chỉ (usePinch, nút), vẽ cỡ liền mạch, giữ chỗ dưới ngón / chuột đứng yên. */
import { useEffect, useRef } from 'react';

/** Trượt về nấc trong ngần này ms. */
const SNAP_MS = 180;

/**
 * Nấc gần nhất với một cỡ, so theo tỉ lệ (gấp đôi và giảm nửa cách đều nhau).
 * @param sizes  cỡ của các nấc
 * @param size   cỡ đang có
 * @returns      chỉ số nấc trong sizes
 */
function nearestLevel(sizes: readonly number[], size: number): number {
  const gap = (index: number) => Math.abs(Math.log(sizes[index]! / size));
  return sizes.reduce((best, _size, index) => (gap(index) < gap(best) ? index : best), 0);
}

/**
 * Trượt: mỗi khung hình báo đã đi được bao nhiêu (0 → 1, chậm dần về cuối), tới nơi thì báo xong.
 * Máy bật giảm chuyển động thì báo xong ngay, không có khung hình nào.
 * @param onFrame  mỗi khung hình: phần đã đi
 * @param onDone   tới nơi
 * @returns        hàm dừng giữa chừng (không báo xong)
 */
function animateSnap(onFrame: (eased: number) => void, onDone: () => void): () => void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    onDone();
    return () => undefined;
  }
  const startedAt = performance.now();
  let frame = 0;
  const step = (now: number) => {
    const progress = Math.min(1, (now - startedAt) / SNAP_MS);
    if (progress < 1) {
      onFrame(1 - (1 - progress) ** 3);
      frame = requestAnimationFrame(step);
    } else onDone();
  };
  frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}

/** Giữ một số trong khoảng. */
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export interface SnapZoomOptions {
  /** nấc của từng trục: cỡ của mỗi nấc; đọc lại mỗi lần dùng, nên đổi theo màn hình được */
  levels: readonly (readonly number[])[];
  /** cỡ lúc đầu của từng trục */
  initialSizes: readonly number[];
  /** vẽ cỡ liền mạch của từng trục (đang kéo / chụm / trượt; khung hình cuối là đúng cỡ của nấc) */
  paint: (sizes: number[]) => void;
  /** tới nấc: chỉ số nấc của từng trục, trục nào đã bị đổi kể từ lúc bắt đầu cử chỉ */
  commit: (levelIndexes: number[], changed: boolean[]) => void;
}

/**
 * @param options  xem SnapZoomOptions
 * @returns        begin: bắt đầu cử chỉ · startSize: cỡ lúc bắt đầu · move: đổi cỡ theo tay · end: nhả tay, về nấc gần nhất ·
 *                 snapTo: trượt tới cỡ của nấc cho trước · stepLevel: sang nấc bên cạnh (nút − +)
 */
export function useSnapZoom(options: SnapZoomOptions) {
  // Giữ cấu hình mới nhất (nấc đổi theo màn hình, hàm vẽ đổi mỗi lần vẽ)
  const optionsRef = useRef(options);
  optionsRef.current = options;

  // Cỡ lúc bắt đầu cử chỉ, cỡ đang vẽ, cỡ đang nhắm tới (đang trượt: nấc tới), trục nào đã đổi
  const stateRef = useRef({ start: [...options.initialSizes], sizes: [...options.initialSizes], aim: [...options.initialSizes], changed: options.initialSizes.map(() => false) });
  const stopSnapRef = useRef<() => void>(() => undefined);
  useEffect(() => () => stopSnapRef.current(), []);

  /**
   * Bắt đầu cử chỉ: dừng trượt đang dở, nhớ cỡ lúc bắt đầu.
   * @param sizes  cỡ đang có của từng trục (không có: cỡ vẽ lần cuối)
   */
  const begin = (sizes?: readonly number[]) => {
    stopSnapRef.current();
    const current = [...(sizes ?? stateRef.current.sizes)];
    stateRef.current = { start: [...current], sizes: [...current], aim: [...current], changed: current.map(() => false) };
  };

  /**
   * Đổi cỡ theo tay, kẹp trong khoảng nấc nhỏ nhất – to nhất, rồi vẽ.
   * @param sizes  cỡ mới của từng trục; null: trục đó giữ nguyên
   */
  const move = (sizes: readonly (number | null)[]) => {
    const state = stateRef.current;
    const { levels, paint } = optionsRef.current;
    sizes.forEach((size, axis) => {
      if (size === null) return;
      const axisLevels = levels[axis]!;
      state.sizes[axis] = state.aim[axis] = clamp(size, Math.min(...axisLevels), Math.max(...axisLevels));
      state.changed[axis] = true;
    });
    paint([...state.sizes]);
  };

  /**
   * Trượt tới cỡ của nấc cho trước, tới nơi thì chốt.
   * @param targets  cỡ đích của từng trục (cỡ của một nấc; khác thì lấy nấc gần nhất)
   */
  const snapTo = (targets: readonly number[]) => {
    stopSnapRef.current();
    const state = stateRef.current;
    const { levels } = optionsRef.current;
    const levelIndexes = targets.map((target, axis) => nearestLevel(levels[axis]!, target));
    const to = levelIndexes.map((index, axis) => levels[axis]![index]!);
    const from = [...state.sizes];
    state.aim = [...to];
    const paintAt = (eased: number) => {
      state.sizes = from.map((size, axis) => size + (to[axis]! - size) * eased);
      optionsRef.current.paint([...state.sizes]);
    };
    stopSnapRef.current = animateSnap(paintAt, () => {
      paintAt(1);
      optionsRef.current.commit(levelIndexes, [...state.changed]);
    });
  };

  // Nhả tay: mỗi trục về nấc gần nhất
  const end = () => snapTo(stateRef.current.sizes);

  /**
   * Sang nấc bên cạnh của một trục (nút − +); bấm liền tay thì tính từ nấc đang trượt tới. Trục khác giữ nguyên.
   * @param axis       trục
   * @param direction  1 nấc cỡ lớn hơn, -1 nấc cỡ nhỏ hơn
   */
  const stepLevel = (axis: number, direction: 1 | -1) => {
    const aim = stateRef.current.aim[axis]!;
    const sorted = [...optionsRef.current.levels[axis]!].sort((low, high) => (low - high) * direction);
    const next = sorted.find((size) => (size - aim) * direction > aim * 0.001);
    if (next === undefined) return;
    stateRef.current.changed[axis] = true;
    snapTo(stateRef.current.aim.map((size, index) => (index === axis ? next : size)));
  };

  return {
    begin,
    startSize: (axis: number) => stateRef.current.start[axis]!,
    move,
    end,
    snapTo,
    stepLevel,
  };
}
