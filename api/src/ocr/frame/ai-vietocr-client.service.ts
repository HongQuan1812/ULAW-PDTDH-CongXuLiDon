/* Gọi dịch vụ ai-vietocr của ai-service (docs/05-vietocr.md bên ai-service): lúc tải lên, tách ô cả trang (/v1/split) rồi đọc mọi ô (/v1/read).
   Chưa điền VIETOCR_URL thì coi như dịch vụ tắt: gọi là báo lỗi. */
import { Injectable } from '@nestjs/common';
import { AppConfig } from '../../config/app-config';
import type { CellBox, CellText, PageCells } from './cells-in-frame';

/** Chờ tách ô một trang tối đa chừng này (ms): tách khoảng 1 giây, còn chờ model rảnh. */
const SPLIT_TIMEOUT_MS = 60_000;
/** Chờ đọc cả trang tối đa chừng này (ms): một trang khoảng 13 giây, lần đầu phải nạp model, còn chờ model rảnh. */
const READ_TIMEOUT_MS = 180_000;

/** Kết quả /v1/split. */
interface SplitResponse {
  turned: boolean;
  size: [number, number];
  letter: number;
  cells: { row: number; box: CellBox }[];
}

/** Kết quả /v1/read. */
interface ReadResponse {
  cells: { box: CellBox; text: string; prob: number; turn: 0 | 180 }[];
}

@Injectable()
export class AiVietocrClientService {
  /** @param config  cho biết địa chỉ dịch vụ (VIETOCR_URL) */
  constructor(private readonly config: AppConfig) {}

  /**
   * Tách cả trang thành ô (kiểu cắt, bản 9), không đọc; trang dọc thì dịch vụ xoay trái 90° rồi mới tách.
   * @param clean  ảnh sạch PNG
   * @param grid   mặt nạ đường kẻ PNG, cùng cỡ
   * @returns      trang có xoay không, cỡ trang, cỡ chữ và các ô theo hướng đọc
   * @throws       Error chưa bật, dịch vụ tắt, lỗi, quá lâu
   */
  async split(clean: Buffer, grid: Buffer): Promise<Omit<PageCells, 'upsideDown'>> {
    const form = new FormData();
    form.append('image', new Blob([new Uint8Array(clean)], { type: 'image/png' }), 'clean.png');
    form.append('grid', new Blob([new Uint8Array(grid)], { type: 'image/png' }), 'grid.png');
    const split = await this.post<SplitResponse>('/v1/split', form, SPLIT_TIMEOUT_MS);
    return { turned: split.turned, size: split.size, letterSize: split.letter, cells: split.cells };
  }

  /**
   * Đọc đúng các ô, không lật ô nào: trang ngược đầu thì đã xoay cả trang từ trước (upside-down.ts).
   * @param clean   ảnh sạch PNG, hướng gốc như lúc tách
   * @param turned  trang đã xoay lúc tách (PageCells.turned)
   * @param boxes   các ô theo hướng đọc
   * @param turn    180: lật từng ô rồi mới đọc, để thử trang có ngược đầu không
   * @returns       chữ từng ô, cùng thứ tự boxes
   * @throws        như split
   */
  async read(clean: Buffer, turned: boolean, boxes: readonly CellBox[], turn: 0 | 180 = 0): Promise<CellText[]> {
    if (!boxes.length) return [];
    const form = new FormData();
    form.append('image', new Blob([new Uint8Array(clean)], { type: 'image/png' }), 'clean.png');
    form.append('turned', String(turned));
    form.append('boxes', JSON.stringify(boxes));
    form.append('turn', String(turn));
    const read = await this.post<ReadResponse>('/v1/read', form, READ_TIMEOUT_MS);
    return read.cells.map(({ text, prob }) => ({ text, prob }));
  }

  /**
   * Gửi một yêu cầu tới dịch vụ.
   * @param path       đường dẫn API, vd '/v1/split'
   * @param form       dữ liệu multipart
   * @param timeoutMs  chờ tối đa (ms)
   * @returns          JSON trả về
   * @throws           Error chưa bật, không gọi được, mã lỗi, quá lâu
   */
  private async post<T>(path: string, form: FormData, timeoutMs: number): Promise<T> {
    if (!this.config.vietocrUrl) throw new Error('Chưa bật VietOCR (VIETOCR_URL trống).');
    const response = await fetch(new URL(path, this.config.vietocrUrl), { method: 'POST', body: form, signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) throw new Error(`ai-vietocr ${path} trả ${response.status}: ${await response.text()}`);
    return (await response.json()) as T;
  }
}
