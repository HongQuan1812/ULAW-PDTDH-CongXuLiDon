/* Phần tính của việc đo cách chụp, trên các ảnh đã đổi thành điểm ảnh xám. Chạy trong luồng riêng nên không dùng sharp. */
import type { Plane } from '../clean/erase-table-lines/pixel-ops';
import type { CellBox } from '../frame/cells-in-frame';
import { cellSharpness, letterHeight, type CellSharpness } from './letters-in-cells';
import { pageTilt } from './page-tilt';
import { paperLight } from './paper-light';

/** Số đo cách chụp của một trang. */
export interface PhotoMeasure {
  /** Tờ giấy nghiêng bao nhiêu độ (0–45); chụp xoay ngang hẳn không tính */
  tilt: number;
  /** Chiều cao chữ (px trên ảnh gốc); không có ô chữ nào: null */
  letterHeight: number | null;
  /** Độ sáng nền giấy (0–255); ít chữ quá không đo được: null */
  paperLight: number | null;
  /** Số chữ mờ của từng ô, cùng thứ tự với các ô của trang */
  sharpness: CellSharpness[];
}

/** Dữ liệu đưa sang luồng tính. */
export interface PhotoToMeasure {
  /** Ảnh gốc xám theo hướng đọc */
  photo: Plane;
  /** Khung các ô trên ảnh gốc */
  boxes: CellBox[];
  /** Ảnh gốc xám đã về cạnh dài 2000 px, đo độ sáng */
  lightPage: Plane;
  /** Ảnh gốc xám đã làm mịn, về cạnh dài 1600 px, đo độ nghiêng */
  linePage: Plane;
}

/**
 * Mọi số đo của một ảnh đã chuẩn bị (chạy trong luồng riêng).
 * @param input  ảnh gốc, khung các ô, hai bản thu nhỏ
 * @returns      số đo
 */
export function measurePlanes({ photo, boxes, lightPage, linePage }: PhotoToMeasure): PhotoMeasure {
  return {
    tilt: pageTilt(linePage),
    letterHeight: letterHeight(photo, boxes),
    paperLight: paperLight(lightPage),
    sharpness: boxes.map((box) => cellSharpness(photo, box)),
  };
}
