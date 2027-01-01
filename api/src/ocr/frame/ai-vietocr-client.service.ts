/* Gọi dịch vụ ai-vietocr của ai-service (docs/05-vietocr.md bên ai-service) để đọc chữ. Dịch vụ dùng chung nhiều dự án nên chỉ chạy model; làm sạch, tách ô, xoay trang đều làm ở đây.
   Chưa điền VIETOCR_URL thì coi như dịch vụ tắt: gọi là báo lỗi. */
import { Injectable } from '@nestjs/common';
import { AppConfig } from '../../config/app-config';
import type { CellBox, CellText } from './cells-in-frame';

/** Chờ đọc cả trang tối đa chừng này (ms): một trang khoảng 13 giây, lần đầu phải nạp model, còn chờ model rảnh. */
const READ_TIMEOUT_MS = 180_000;

/** Kết quả /v1/read. */
interface ReadResponse {
  cells: { box: CellBox; text: string; prob: number }[];
}

@Injectable()
export class AiVietocrClientService {
  /** @param config  cho biết địa chỉ dịch vụ (VIETOCR_URL) */
  constructor(private readonly config: AppConfig) {}

  /**
   * Đọc các ô của một ảnh. Dịch vụ chỉ đọc, không tách, không xoay: ảnh phải xuôi chiều sẵn.
   * @param image  ảnh sạch PNG theo hướng đọc
   * @param boxes  các ô, mỗi ô một dòng chữ
   * @returns      chữ từng ô, cùng thứ tự boxes
   * @throws       Error chưa bật, dịch vụ tắt, lỗi, quá lâu
   */
  async read(image: Buffer, boxes: readonly CellBox[]): Promise<CellText[]> {
    if (!boxes.length) return [];
    const form = new FormData();
    form.append('image', new Blob([new Uint8Array(image)], { type: 'image/png' }), 'page.png');
    form.append('boxes', JSON.stringify(boxes));
    const read = await this.post<ReadResponse>('/v1/read', form, READ_TIMEOUT_MS);
    return read.cells.map(({ text, prob }) => ({ text, prob }));
  }

  /**
   * Gửi một yêu cầu tới dịch vụ.
   * @param path       đường dẫn API, vd '/v1/read'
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
