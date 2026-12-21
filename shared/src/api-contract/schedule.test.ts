import { describe, expect, it } from 'vitest';
import { filterOptionsOf, filterRows } from '../business-rules/lists--query';
import { ONLINE_ROOM, SCHEDULE_FIELDS, periodsLabel, roomLabel, termLabel, type ClassSession } from './schedule';

/**
 * Một buổi học mẫu.
 * @param changes  các mục khác mẫu
 * @returns        buổi học
 */
const session = (changes: Partial<ClassSession>): ClassSession => ({
  id: '1@L1',
  studentId: '2253801011001',
  start: '2026-12-14T07:00',
  end: '2026-12-14T09:20',
  periods: '1 - 3',
  room: 'B.101',
  subjectId: 'LSN301',
  subjectName: 'Lịch sử Nhà nước và pháp luật',
  classCode: 'LSN30101',
  schoolYear: '2026-2027',
  term: 'HK01',
  ...changes,
});

describe('lịch học', () => {
  it('tên học kỳ', () => {
    expect(termLabel({ schoolYear: '2025-2026', term: 'HK02' })).toBe('Học kỳ 2 · 2025-2026');
    expect(termLabel({ schoolYear: '2025-2026', term: 'HE' })).toBe('HE · 2025-2026');
    expect(periodsLabel({ periods: '13 - 15' })).toBe('Tiết 13–15');
    expect(roomLabel({ room: 'B.204' })).toBe('Phòng B.204');
    expect(roomLabel({ room: null })).toBe('Chưa xếp phòng');
    expect(roomLabel({ room: ONLINE_ROOM })).toBe('Trực tuyến');
  });

  it('lọc theo môn, tìm theo phòng; lựa chọn lọc theo thứ tự gặp', () => {
    const sessions = [
      session({ id: '1@A', term: 'HK02', schoolYear: '2025-2026' }),
      session({ id: '2@B', subjectId: 'TMQ', subjectName: 'Tư pháp quốc tế', room: 'C.204NTT' }),
    ];
    const subjectFilter = { join: 'and' as const, children: [{ fieldKey: 'subject', operator: 'equals' as const, value: 'TMQ', from: '', to: '' }] };
    expect(filterRows(sessions, SCHEDULE_FIELDS, '', subjectFilter).map((row) => row.id)).toEqual(['2@B']);
    expect(filterRows(sessions, SCHEDULE_FIELDS, 'c.204', { join: 'and', children: [] }).map((row) => row.id)).toEqual(['2@B']);
    expect(filterOptionsOf(SCHEDULE_FIELDS, sessions).term).toEqual([
      { value: '2025-2026/HK02', label: 'Học kỳ 2 · 2025-2026' },
      { value: '2026-2027/HK01', label: 'Học kỳ 1 · 2026-2027' },
    ]);
  });

  it('trực tuyến lọc ở Hình thức học, không nằm trong lựa chọn Phòng', () => {
    const sessions = [session({ id: '1@A' }), session({ id: '2@B', room: ONLINE_ROOM })];
    const modeFilter = { join: 'and' as const, children: [{ fieldKey: 'studyMode', operator: 'equals' as const, value: 'online', from: '', to: '' }] };
    expect(filterRows(sessions, SCHEDULE_FIELDS, '', modeFilter).map((row) => row.id)).toEqual(['2@B']);
    expect(filterOptionsOf(SCHEDULE_FIELDS, sessions).room).toEqual([{ value: 'B.101', label: 'B.101' }]);
  });
});
