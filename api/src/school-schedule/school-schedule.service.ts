/* Lịch học toàn trường: đọc qua student-directory (bản giả hoặc database trường), giữ kết quả trong bộ nhớ backend
   SCHOOL_SCHEDULE_CACHE_MINUTES phút để nhiều người cùng xem không phải đọc lại database trường.
   Bộ nhớ đệm chỉ nằm trong tiến trình backend: restart là mất, lần xem đầu sau đó đọc lại. */
import { Injectable } from '@nestjs/common';
import {
  SCHOOL_SCHEDULE_CACHE_MINUTES,
  SCHOOL_SCHEDULE_MESSAGES,
  vietnamNow,
  type SchoolClassesResponse,
  type SchoolSessionsQuery,
  type SchoolSessionsResponse,
  type SchoolTerm,
  type SchoolTermsResponse,
} from '@ulaw/shared';
import { ApiException } from '../common/api-exception';
import { StudentDirectoryService } from '../student-directory/student-directory.service';

/** Một kết quả đang giữ: lần đọc (chung cho mọi người hỏi cùng lúc) và lúc hết hạn. */
interface CachedRead {
  reading: Promise<unknown>;
  /** mili giây (Date.now()) */
  expiresAt: number;
}

@Injectable()
export class SchoolScheduleService {
  /** Kết quả đang giữ theo khóa, vd 'terms', 'classes:2026-2027/HK01', 'sessions:2026-2027/HK01/2026-12' */
  private readonly cache = new Map<string, CachedRead>();

  /** @param studentDirectory  đọc lịch học toàn trường (bản giả hoặc database trường) */
  constructor(private readonly studentDirectory: StudentDirectoryService) {}

  /**
   * Lấy các học kỳ có lịch học, kèm học kỳ đang học.
   * @returns  theo SchoolTermsResponse
   * @throws   503 không đọc được database trường
   */
  findTerms(): Promise<SchoolTermsResponse> {
    return this.cached('terms', () => this.studentDirectory.findSchoolTerms(vietnamNow().slice(0, 10)));
  }

  /**
   * Lấy danh sách lớp của một học kỳ, mỗi lớp kèm các khung học.
   * @param term  học kỳ
   * @returns     theo SchoolClassesResponse
   * @throws      404 học kỳ không có trong danh sách học kỳ · 503 không đọc được database trường
   */
  async findClasses(term: SchoolTerm): Promise<SchoolClassesResponse> {
    await this.assertKnownTerm(term);
    return this.cached(`classes:${term.schoolYear}/${term.term}`, async () => ({
      schoolYear: term.schoolYear,
      term: term.term,
      classes: await this.studentDirectory.findTermClasses(term),
      readAt: new Date().toISOString(),
    }));
  }

  /**
   * Lấy các buổi học của một học kỳ trong một tháng.
   * @param query  học kỳ, tháng
   * @returns      theo SchoolSessionsResponse
   * @throws       404 học kỳ không có trong danh sách học kỳ · 503 không đọc được database trường
   */
  async findSessions(query: SchoolSessionsQuery): Promise<SchoolSessionsResponse> {
    await this.assertKnownTerm(query);
    return this.cached(`sessions:${query.schoolYear}/${query.term}/${query.month}`, async () => ({
      schoolYear: query.schoolYear,
      term: query.term,
      month: query.month,
      sessions: await this.studentDirectory.findMonthSessions(query),
      readAt: new Date().toISOString(),
    }));
  }

  /**
   * Kiểm học kỳ có trong danh sách học kỳ, để không đọc (và không giữ) học kỳ lạ.
   * @param term  học kỳ
   * @throws      404 không có · 503 không đọc được database trường
   */
  private async assertKnownTerm(term: SchoolTerm): Promise<void> {
    const { terms } = await this.findTerms();
    if (!terms.some((known) => known.schoolYear === term.schoolYear && known.term === term.term)) throw new ApiException(404, SCHOOL_SCHEDULE_MESSAGES[404]);
  }

  /**
   * Lấy kết quả đang giữ nếu chưa hết hạn, không thì đọc rồi giữ SCHOOL_SCHEDULE_CACHE_MINUTES phút.
   * Nhiều người hỏi cùng lúc thì dùng chung một lần đọc; đọc lỗi thì không giữ, lần sau đọc lại.
   * @param key        khóa của kết quả
   * @param readFresh  hàm đọc mới
   * @returns          kết quả
   */
  private async cached<Result>(key: string, readFresh: () => Promise<Result>): Promise<Result> {
    /* JUST FOR DEMO: START · dev-school-database-switch: đã bấm Ngắt kết nối thì báo lỗi cả khi đang giữ kết quả. Bản thật: không có */
    this.studentDirectory.assertSwitchedOn(SCHOOL_SCHEDULE_MESSAGES[503]);
    /* JUST FOR DEMO: END */

    // Bỏ các kết quả đã hết hạn, để bộ nhớ không phình theo những học kỳ, tháng không ai xem nữa
    const now = Date.now();
    for (const [cachedKey, cachedRead] of this.cache) if (cachedRead.expiresAt <= now) this.cache.delete(cachedKey);

    // Còn hạn thì dùng lại
    const kept = this.cache.get(key);
    if (kept) return kept.reading as Promise<Result>;

    // Đọc mới; lỗi thì bỏ khỏi bộ nhớ đệm
    const reading = readFresh();
    this.cache.set(key, { reading, expiresAt: now + SCHOOL_SCHEDULE_CACHE_MINUTES * 60_000 });
    reading.catch(() => {
      if (this.cache.get(key)?.reading === reading) this.cache.delete(key);
    });
    return reading;
  }
}
