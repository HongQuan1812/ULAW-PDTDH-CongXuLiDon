/* Bộ nhớ đệm có hạn trong tiến trình backend (Lịch học toàn trường, Thống kê): giữ kết quả đọc database trường một số phút
   để nhiều người cùng xem không phải đọc lại. Restart backend là mất, lần xem đầu sau đó đọc lại. */

/** Một kết quả đang giữ: lần đọc (chung cho mọi người hỏi cùng lúc) và lúc hết hạn. */
interface CachedRead {
  reading: Promise<unknown>;
  /** mili giây (Date.now()) */
  expiresAt: number;
}

export class ExpiringCache {
  /** Kết quả đang giữ theo khóa */
  private readonly entries = new Map<string, CachedRead>();

  /** @param minutes  giữ mỗi kết quả bao nhiêu phút */
  constructor(private readonly minutes: number) {}

  /**
   * Lấy kết quả đang giữ nếu chưa hết hạn, không thì đọc rồi giữ.
   * Nhiều người hỏi cùng lúc thì dùng chung một lần đọc; đọc lỗi thì không giữ, lần sau đọc lại.
   * @param key        khóa của kết quả, vd 'terms'
   * @param readFresh  hàm đọc mới
   * @returns          kết quả
   */
  get<Result>(key: string, readFresh: () => Promise<Result>): Promise<Result> {
    // Bỏ các kết quả đã hết hạn, để bộ nhớ không phình theo những khóa không ai xem nữa
    const now = Date.now();
    for (const [cachedKey, cachedRead] of this.entries) if (cachedRead.expiresAt <= now) this.entries.delete(cachedKey);

    // Còn hạn thì dùng lại
    const kept = this.entries.get(key);
    if (kept) return kept.reading as Promise<Result>;

    // Đọc mới; lỗi thì bỏ khỏi bộ nhớ đệm
    const reading = readFresh();
    this.entries.set(key, { reading, expiresAt: now + this.minutes * 60_000 });
    reading.catch(() => {
      if (this.entries.get(key)?.reading === reading) this.entries.delete(key);
    });
    return reading;
  }
}
