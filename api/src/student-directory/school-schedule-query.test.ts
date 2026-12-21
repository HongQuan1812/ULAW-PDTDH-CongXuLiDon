import { describe, expect, it } from 'vitest';
import { ONLINE_ROOM } from '@ulaw/shared';
import { buildScheduleQuery, toClassSessions, toClockTime, toRoom, type SchoolSessionRow } from './school-schedule-query';

/** Một dòng kết quả đủ cột, sửa từng cột khi cần. */
function rowOf(overrides: Partial<SchoolSessionRow>): SchoolSessionRow {
  return {
    sessionId: 5257918,
    classId: '25138LDD0302',
    studentId: '2253801011001',
    day: new Date('2025-10-22T00:00:00Z'),
    beginTime: '18h15',
    endTime: '20h30',
    periods: '13 - 15',
    room: 'C.303NTT',
    subjectId: 'LDD03',
    subjectName: 'Luật Đất đai',
    classCode: 'LDD0302',
    schoolYear: '2025-2026',
    term: 'HK01',
    ...overrides,
  };
}

describe('buildScheduleQuery', () => {
  it('lấy tên bảng, view, cột từ school-database.json; MSSV chỉ đi qua tham số', () => {
    const query = buildScheduleQuery(2);
    expect(query).toContain('FROM [psc_StudentScheduleStudyUnits] AS registration');
    expect(query).toContain('[vw_psc_Sch_WeekScheduleStudyUnits_Date]');
    expect(query).toContain('[vw_tuln_Sch_WeekScheduleStudyUnits]');
    expect(query).toContain('registration.[StudentID] IN (@student0, @student1)');
    expect(query).not.toContain('*');
  });

  it('cột trả về đặt tên theo SchoolSessionRow', () => {
    const query = buildScheduleQuery(1);
    for (const key of Object.keys(rowOf({}))) expect(query).toContain(`AS ${key}`);
  });
});

describe('toClassSessions', () => {
  it('đổi giờ dạng 6h40 sang HH:mm', () => {
    expect(toClockTime('6h40')).toBe('06:40');
    expect(toClockTime(' 18h15 ')).toBe('18:15');
    expect(toClockTime('')).toBeNull();
    expect(toClockTime('25h00')).toBeNull();
  });

  it('chuyển dòng thành buổi học, sớm trước, bỏ dòng trùng và dòng thiếu giờ', () => {
    const sessions = toClassSessions([
      rowOf({}),
      rowOf({}),
      rowOf({ sessionId: 1, day: new Date('2025-10-20T00:00:00Z'), beginTime: '6h40', endTime: '9h20', room: ' ' }),
      rowOf({ sessionId: 2, beginTime: '' }),
    ]);
    expect(sessions.map((session) => [session.id, session.start, session.end, session.room])).toEqual([
      ['1@25138LDD0302', '2025-10-20T06:40', '2025-10-20T09:20', null],
      ['5257918@25138LDD0302', '2025-10-22T18:15', '2025-10-22T20:30', 'C.303NTT'],
    ]);
    expect(sessions[1]).toMatchObject({ subjectName: 'Luật Đất đai', classCode: 'LDD0302', schoolYear: '2025-2026', term: 'HK01', periods: '13 - 15' });
  });
});

describe('toRoom', () => {
  it('phòng trực tuyến của trường thành ONLINE_ROOM, phòng khác giữ tên, trống thì null', () => {
    expect(toRoom('PhongTT')).toBe(ONLINE_ROOM);
    expect(toRoom(' B.101 ')).toBe('B.101');
    expect(toRoom('  ')).toBeNull();
    expect(toRoom(null)).toBeNull();
  });
});
