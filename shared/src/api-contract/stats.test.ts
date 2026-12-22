import { describe, expect, it } from 'vitest';
import { StatsQuerySchema, StatsTabResponseSchema, previousSchoolYear, schoolYearOf, statsTabPath } from './stats';

describe('Thống kê: năm học', () => {
  it('năm học tính từ 01/8', () => {
    expect(schoolYearOf('2026-07-31')).toBe('2025-2026');
    expect(schoolYearOf('2026-08-01')).toBe('2026-2027');
    expect(schoolYearOf('2026-12-22T09:00:00')).toBe('2026-2027');
  });

  it('năm học liền trước', () => {
    expect(previousSchoolYear('2025-2026')).toBe('2024-2025');
  });
});

describe('Thống kê: tham số, dữ liệu', () => {
  it('đường dẫn tab kèm Bậc, Hình thức, Năm học', () => {
    expect(statsTabPath('scale', { level: 'DH', studyType: '', year: '2025-2026' })).toBe('/stats/tabs/scale?level=DH&studyType=&year=2025-2026');
  });

  it('Hình thức trống là tất cả hình thức; năm học sai dạng thì lỗi', () => {
    expect(StatsQuerySchema.safeParse({ level: 'DH', studyType: '', year: '2025-2026' }).success).toBe(true);
    expect(StatsQuerySchema.safeParse({ level: 'DH', studyType: 'CQ', year: '2025' }).success).toBe(false);
    expect(StatsQuerySchema.safeParse({ level: '', studyType: 'CQ', year: '2025-2026' }).success).toBe(false);
  });

  it('khối biểu đồ phân biệt theo kind', () => {
    const tab = {
      cards: [{ key: 'total', title: 'Tổng số đơn', note: 'Đơn nộp trong năm học', format: 'count', better: 'neither', history: [{ year: '2025-2026', value: null }] }],
      blocks: [
        { kind: 'donut', key: 'types', title: 'Theo loại đơn', unit: 'đơn', itemNoun: 'loại đơn', coloredCount: 5, items: [{ key: 'xmr', name: 'Xin miễn', count: 3 }] },
        { kind: 'deadline', key: 'deadline', title: 'Theo tình trạng hạn', byDeadline: { onTrack: 1, dueSoon: 0, overdue: 0, doneOnTime: 2, doneLate: 0, none: 0 } },
      ],
    };
    expect(StatsTabResponseSchema.safeParse(tab).success).toBe(true);
    expect(StatsTabResponseSchema.safeParse({ ...tab, blocks: [{ kind: 'pie', key: 'x' }] }).success).toBe(false);
  });
});
