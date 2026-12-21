import { afterEach, describe, expect, it, vi } from 'vitest';
import { SCHOOL_SCHEDULE_CACHE_MINUTES, type SchoolClass } from '@ulaw/shared';
import type { StudentDirectoryService } from '../student-directory/student-directory.service';
import { SchoolScheduleService } from './school-schedule.service';

const TERM = { schoolYear: '2026-2027', term: 'HK01' };

/**
 * Dựng service với student-directory giả.
 * @returns  service và các hàm đọc giả (để đếm số lần đọc)
 */
function serviceWith() {
  const findSchoolTerms = vi.fn(async () => ({ terms: [TERM], currentTerm: TERM }));
  const findTermClasses = vi.fn(async (): Promise<SchoolClass[]> => []);
  const findMonthSessions = vi.fn(async () => []);
  const service = new SchoolScheduleService({ findSchoolTerms, findTermClasses, findMonthSessions, assertSwitchedOn: () => undefined } as unknown as StudentDirectoryService);
  return { service, findSchoolTerms, findTermClasses, findMonthSessions };
}

describe('SchoolScheduleService', () => {
  afterEach(() => vi.useRealTimers());

  it('giữ kết quả: hỏi lại, hỏi cùng lúc thì không đọc lại; quá hạn thì đọc lại', async () => {
    vi.useFakeTimers();
    const { service, findTermClasses, findSchoolTerms } = serviceWith();

    await Promise.all([service.findClasses(TERM), service.findClasses(TERM)]);
    await service.findClasses(TERM);
    expect(findTermClasses).toHaveBeenCalledTimes(1);
    expect(findSchoolTerms).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(SCHOOL_SCHEDULE_CACHE_MINUTES * 60_000);
    await service.findClasses(TERM);
    expect(findTermClasses).toHaveBeenCalledTimes(2);
  });

  it('mỗi tháng một kết quả riêng', async () => {
    const { service, findMonthSessions } = serviceWith();

    await service.findSessions({ ...TERM, month: '2026-12' });
    await service.findSessions({ ...TERM, month: '2027-01' });
    await service.findSessions({ ...TERM, month: '2026-12' });
    expect(findMonthSessions).toHaveBeenCalledTimes(2);
  });

  it('đọc lỗi thì không giữ, lần sau đọc lại', async () => {
    const { service, findTermClasses } = serviceWith();
    findTermClasses.mockRejectedValueOnce(new Error('database trường lỗi'));

    await expect(service.findClasses(TERM)).rejects.toThrow('database trường lỗi');
    await expect(service.findClasses(TERM)).resolves.toMatchObject({ classes: [] });
    expect(findTermClasses).toHaveBeenCalledTimes(2);
  });

  it('học kỳ không có trong danh sách: 404, không đọc', async () => {
    const { service, findTermClasses, findMonthSessions } = serviceWith();

    await expect(service.findClasses({ schoolYear: '2019-2020', term: 'HK01' })).rejects.toMatchObject({ status: 404 });
    await expect(service.findSessions({ schoolYear: '2026-2027', term: 'HK09', month: '2026-12' })).rejects.toMatchObject({ status: 404 });
    expect(findTermClasses).not.toHaveBeenCalled();
    expect(findMonthSessions).not.toHaveBeenCalled();
  });
});
