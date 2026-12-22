import { describe, expect, it } from 'vitest';
import { feesStatsTab, graduationStats, scaleStatsTab, schoolStatsFilters, type SchoolStatsData, type SchoolStatsStudentGroup } from './stats--school';

const TODAY = '2026-12-22';

/**
 * Một nhóm SV cho test.
 * @param studyType  hình thức (Bậc luôn DH)
 * @param enrollYear năm nhập học
 * @param count      số SV
 * @param years      năm tốt nghiệp, thôi học, nghỉ tạm thời (bỏ trống = chưa)
 * @returns          nhóm SV
 */
const group = (
  studyType: string,
  enrollYear: number,
  count: number,
  years: Partial<Pick<SchoolStatsStudentGroup, 'graduatedYear' | 'droppedYear' | 'pausedYear'>> = {},
): SchoolStatsStudentGroup => ({ level: 'DH', studyType, enrollYear, count, graduatedYear: null, droppedYear: null, pausedYear: null, ...years });

/* Khóa 2020 CQ: 10 tốt nghiệp sau 4 năm (năm học 2023-2024), 3 sau 5 năm, 2 thôi học 2021, 5 chưa xác định (1 từng nghỉ tạm thời 2022).
   Khóa 2025 CQ: 30, 1 thôi học 2026. Khóa 2024 KQ: 7, 1 tốt nghiệp sau 2 năm. Bậc CH: không tính khi chọn DH. */
const DATA: SchoolStatsData = {
  levels: [
    { id: 'CH', name: 'Cao học' },
    { id: 'DH', name: 'Đại học' },
  ],
  studyTypes: [
    { id: 'CQ', name: 'Chính quy' },
    { id: 'KQ', name: 'Vừa làm vừa học (KQ)' },
  ],
  students: [
    group('CQ', 2020, 10, { graduatedYear: 2023 }),
    group('CQ', 2020, 3, { graduatedYear: 2024 }),
    group('CQ', 2020, 2, { droppedYear: 2021 }),
    group('CQ', 2020, 4),
    group('CQ', 2020, 1, { pausedYear: 2022 }),
    group('CQ', 2025, 29),
    group('CQ', 2025, 1, { droppedYear: 2026 }),
    group('KQ', 2024, 6),
    group('KQ', 2024, 1, { graduatedYear: 2025 }),
    { ...group('CQ', 2026, 50), level: 'CH' },
  ],
  studying: [
    { level: 'DH', studyType: 'CQ', year: 2025, count: 40 },
    { level: 'DH', studyType: 'KQ', year: 2025, count: 5 },
  ],
  registered: [{ level: 'DH', studyType: 'CQ', year: 2026, count: 12 }],
  debtors: [
    { level: 'DH', studyType: 'CQ', year: 2023, count: 4 },
    { level: 'DH', studyType: 'KQ', year: 2025, count: 2 },
    { level: 'CH', studyType: 'CQ', year: 2025, count: 9 },
  ],
};

/**
 * Số của các năm ở một thẻ Quy mô.
 * @param studyType  hình thức ('' = tất cả)
 * @param year       năm học đang chọn
 * @param key        khóa thẻ
 * @returns          [năm học, số] cũ trước
 */
const historyOf = (studyType: string, year: string, key: string) =>
  scaleStatsTab(DATA, { level: 'DH', studyType, year })
    .cards.find((card) => card.key === key)!
    .history.map((point) => [point.year, point.value]);

describe('scaleStatsTab', () => {
  it('đếm SV theo năm sự kiện, năm có số mà không có SV của lựa chọn thì 0', () => {
    expect(historyOf('CQ', '2026-2027', 'enrolled')).toEqual([
      ['2022-2023', 0],
      ['2023-2024', 0],
      ['2024-2025', 0],
      ['2025-2026', 30],
      ['2026-2027', 0],
    ]);
    expect(historyOf('CQ', '2024-2025', 'graduated')).toEqual([
      ['2023-2024', 10],
      ['2024-2025', 3],
    ]);
    expect(historyOf('CQ', '2022-2023', 'paused')).toEqual([['2022-2023', 1]]);
    expect(historyOf('CQ', '2026-2027', 'dropped').at(-1)).toEqual(['2026-2027', 1]);
  });

  it('Tất cả hình thức cộng các hình thức', () => {
    expect(historyOf('', '2025-2026', 'graduated').at(-1)).toEqual(['2025-2026', 1]);
    expect(historyOf('', '2025-2026', 'studying')).toEqual([['2025-2026', 45]]);
  });

  it('năm đang chọn trước khi trường có số của thẻ thì không có số liệu', () => {
    expect(historyOf('CQ', '2025-2026', 'registered')).toEqual([['2025-2026', null]]);
  });
});

describe('feesStatsTab', () => {
  it('một thẻ SV nợ học phí: cột từ năm đầu trường có số, năm không có SV nợ là 0, Tất cả hình thức cộng lại', () => {
    const historyOfFees = (studyType: string, year: string) =>
      feesStatsTab(DATA, { level: 'DH', studyType, year }).cards[0]!.history.map((point) => [point.year, point.value]);
    expect(feesStatsTab(DATA, { level: 'DH', studyType: 'CQ', year: '2025-2026' }).cards.map((card) => card.key)).toEqual(['debtors']);
    expect(historyOfFees('CQ', '2025-2026')).toEqual([
      ['2023-2024', 4],
      ['2024-2025', 0],
      ['2025-2026', 0],
    ]);
    expect(historyOfFees('', '2025-2026').at(-1)).toEqual(['2025-2026', 2]);
    expect(historyOfFees('CQ', '2022-2023')).toEqual([['2022-2023', null]]);
  });
});

describe('graduationStats', () => {
  it('mỗi SV vào đúng một phần: tốt nghiệp sau n năm, thôi học, chưa xác định', () => {
    const { cohorts, currentYear } = graduationStats(DATA, { level: 'DH', studyType: 'CQ' }, TODAY);
    expect(currentYear).toBe('2026-2027');
    expect(cohorts).toEqual([
      { enrollYear: 2020, total: 20, graduatedAfter: [0, 10, 3, 0, 0], dropped: 2, undetermined: 5 },
      { enrollYear: 2025, total: 30, graduatedAfter: [0, 0, 0, 0, 0], dropped: 1, undetermined: 29 },
    ]);
  });

  it('tốt nghiệp sớm gộp vào ≤3 năm; Tất cả hình thức gộp các hình thức', () => {
    const { cohorts } = graduationStats(DATA, { level: 'DH', studyType: '' }, TODAY);
    expect(cohorts.map((cohort) => cohort.enrollYear)).toEqual([2020, 2024, 2025]);
    expect(cohorts[1]).toEqual({ enrollYear: 2024, total: 7, graduatedAfter: [1, 0, 0, 0, 0], dropped: 0, undetermined: 6 });
  });
});

describe('schoolStatsFilters', () => {
  it('năm học từ khóa sớm nhất tới năm đang học, chọn sẵn Đại học Chính quy', () => {
    const filters = schoolStatsFilters(DATA, TODAY);
    expect(filters.years).toEqual(['2026-2027', '2025-2026', '2024-2025', '2023-2024', '2022-2023', '2021-2022', '2020-2021']);
    expect([filters.defaultLevel, filters.defaultStudyType, filters.defaultYear]).toEqual(['DH', 'CQ', '2026-2027']);
  });
});
