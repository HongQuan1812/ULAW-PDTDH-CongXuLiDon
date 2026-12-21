import { describe, expect, it } from 'vitest';
import {
  buildMonthSessionsQuery,
  buildTermLecturersQuery,
  buildTermSlotsQuery,
  buildTermStudentClassesQuery,
  buildTermsQuery,
  monthRange,
  termsQueryParameters,
  toSchoolClasses,
  toSchoolSessions,
  toSchoolTerms,
  type SchoolMonthSessionRow,
  type SchoolSlotRow,
} from './school-term-schedule-query';

/** Một dòng khung học đủ cột, sửa từng cột khi cần. */
function slotRowOf(overrides: Partial<SchoolSlotRow>): SchoolSlotRow {
  return {
    classId: '26131LDS30101',
    classCode: 'LDS30101',
    subjectId: 'LDS301',
    subjectName: 'Luật Dân sự 1',
    credits: 3,
    weekday: 2,
    periods: '1 - 3',
    beginTime: '6h40',
    endTime: '9h20',
    room: 'B.101',
    firstDay: new Date('2026-09-08T00:00:00Z'),
    lastDay: new Date('2026-12-29T00:00:00Z'),
    sessionCount: 17,
    ...overrides,
  };
}

/** Một dòng buổi học trong tháng đủ cột, sửa từng cột khi cần. */
function sessionRowOf(overrides: Partial<SchoolMonthSessionRow>): SchoolMonthSessionRow {
  return {
    sessionId: 5257918,
    classId: '26131LDS30101',
    day: new Date('2026-12-08T00:00:00Z'),
    beginTime: '6h40',
    endTime: '9h20',
    periods: '1 - 3',
    room: 'B.101',
    ...overrides,
  };
}

describe('các câu SELECT lịch học toàn trường', () => {
  it('học kỳ, tháng chỉ đi qua tham số; cột trả về đặt tên theo kiểu dòng', () => {
    const slotsQuery = buildTermSlotsQuery();
    expect(slotsQuery).toContain('session.[YearStudy] = @schoolYear AND session.[TermID] = @term');
    expect(slotsQuery).toContain('GROUP BY');
    for (const key of Object.keys(slotRowOf({}))) expect(slotsQuery).toContain(`AS ${key}`);

    const monthQuery = buildMonthSessionsQuery();
    expect(monthQuery).toContain('session.[Date] >= @monthStart AND session.[Date] < @monthEnd');
    for (const key of Object.keys(sessionRowOf({}))) expect(monthQuery).toContain(`AS ${key}`);

    expect(buildTermsQuery()).toContain('@fromSchoolYear');
    expect(buildTermStudentClassesQuery()).toContain('termSubject.[YearStudy] = @schoolYear');
  });

  it('thứ tính theo ngày 0 (Thứ Hai), không theo DATEFIRST', () => {
    expect(buildTermSlotsQuery()).toContain('DATEDIFF(day, 0, session.[Date]) % 7 + 1');
    expect(buildTermSlotsQuery()).not.toContain('DATEPART');
  });

  it('câu giảng viên chỉ đọc cột họ tên (bảng có CCCD, mật khẩu), chỉ giảng viên giảng chính', () => {
    const query = buildTermLecturersQuery();
    expect(query).toContain("lecturerClass.[TeachingRoleID] = '1'");
    expect(query).not.toMatch(/IDCard|PW|Phone|\*/);
  });
});

describe('toSchoolTerms', () => {
  const termRow = (schoolYear: string, term: string, nearSessions: number, firstDay: string) => ({ schoolYear, term, nearSessions, firstDay: new Date(`${firstDay}T00:00:00Z`) });

  it('tham số: từ năm học trước (tháng 8 là năm học mới), khoảng hôm nay ± 14 ngày', () => {
    expect(termsQueryParameters('2026-12-21')).toEqual({ fromSchoolYear: '2025-2026', nearFrom: '2026-12-07', nearTo: '2027-01-04' });
    expect(termsQueryParameters('2026-07-31').fromSchoolYear).toBe('2024-2025');
  });

  it('mới trước; học kỳ đang học là học kỳ nhiều buổi nhất quanh hôm nay', () => {
    const response = toSchoolTerms(
      [termRow('2026-2027', 'HK01', 2500, '2026-06-01'), termRow('2026-2027', 'HK02', 90, '2026-12-15'), termRow('2025-2026', 'HK02', 0, '2026-01-06'), termRow('2027-2028', 'HK01', 0, '2027-09-06')],
      '2026-12-21',
    );
    expect(response.terms.map((term) => `${term.schoolYear}/${term.term}`)).toEqual(['2027-2028/HK01', '2026-2027/HK02', '2026-2027/HK01', '2025-2026/HK02']);
    expect(response.currentTerm).toEqual({ schoolYear: '2026-2027', term: 'HK01' });
  });

  it('không có buổi nào quanh hôm nay: học kỳ mới nhất đã bắt đầu; không có học kỳ: null; bỏ dòng thiếu mã', () => {
    const quiet = toSchoolTerms([termRow('2026-2027', 'HK02', 0, '2027-01-18'), termRow('2026-2027', 'HK01', 0, '2026-09-07'), { schoolYear: null, term: 'HK01', nearSessions: 5, firstDay: null }], '2026-12-25');
    expect(quiet.currentTerm).toEqual({ schoolYear: '2026-2027', term: 'HK01' });
    expect(quiet.terms).toHaveLength(2);
    expect(toSchoolTerms([], '2026-12-25')).toEqual({ terms: [], currentTerm: null });
  });
});

describe('toSchoolClasses', () => {
  it('gom khung theo lớp, kèm giảng viên (bỏ trùng), lớp sinh hoạt (tên lớp, không có thì mã); lớp theo tên môn, khung theo buổi đầu', () => {
    const classes = toSchoolClasses(
      [
        slotRowOf({ weekday: 5, periods: '7 - 9', beginTime: '12h40', endTime: '15h20', firstDay: new Date('2026-10-01T00:00:00Z') }),
        slotRowOf({}),
        slotRowOf({ classId: '26131CPQ0101', classCode: 'CPQ0101', subjectId: 'CPQ01', subjectName: 'Công pháp quốc tế', credits: null, room: null }),
      ],
      [
        { classId: '26131LDS30101', lastName: 'Nguyễn', middleName: 'Văn', firstName: 'An' },
        { classId: '26131LDS30101', lastName: 'Nguyễn Văn', middleName: '', firstName: 'An' },
        { classId: '26131LDS30101', lastName: 'Trần', middleName: null, firstName: 'Bình' },
      ],
      [
        { classId: '26131LDS30101', studentClassId: '192-HC51(A)', studentClassName: '192-Luật HC51(A)' },
        { classId: '26131LDS30101', studentClassId: '174-TM50(B)', studentClassName: null },
      ],
    );

    expect(classes.map((schoolClass) => schoolClass.classCode)).toEqual(['CPQ0101', 'LDS30101']);
    expect(classes[0]).toMatchObject({ credits: null, lecturers: [], studentClasses: [], slots: [{ room: null }] });
    expect(classes[1]).toMatchObject({
      id: '26131LDS30101',
      subjectName: 'Luật Dân sự 1',
      credits: 3,
      lecturers: ['Nguyễn Văn An', 'Trần Bình'],
      studentClasses: ['174-TM50(B)', '192-Luật HC51(A)'],
    });
    expect(classes[1]!.slots).toEqual([
      { weekday: 2, periods: '1 - 3', startTime: '06:40', endTime: '09:20', room: 'B.101', firstDay: '2026-09-08', lastDay: '2026-12-29', sessionCount: 17 },
      { weekday: 5, periods: '7 - 9', startTime: '12:40', endTime: '15:20', room: 'B.101', firstDay: '2026-10-01', lastDay: '2026-12-29', sessionCount: 17 },
    ]);
  });

  it('bỏ khung thiếu giờ, ngày, thứ, môn; lớp không còn khung nào thì bỏ lớp', () => {
    const classes = toSchoolClasses([slotRowOf({ beginTime: 'Sáng' }), slotRowOf({ firstDay: null }), slotRowOf({ weekday: null }), slotRowOf({ subjectId: ' ' })], [], []);
    expect(classes).toEqual([]);
  });
});

describe('toSchoolSessions', () => {
  it('tháng: từ ngày đầu tháng tới trước ngày đầu tháng sau', () => {
    expect(monthRange('2026-12')).toEqual({ monthStart: '2026-12-01', monthEnd: '2027-01-01' });
    expect(monthRange('2027-02')).toEqual({ monthStart: '2027-02-01', monthEnd: '2027-03-01' });
  });

  it('chuyển dòng thành buổi học, sớm trước, bỏ dòng trùng và dòng thiếu giờ', () => {
    const sessions = toSchoolSessions([
      sessionRowOf({ sessionId: 2, day: new Date('2026-12-15T00:00:00Z') }),
      sessionRowOf({}),
      sessionRowOf({}),
      sessionRowOf({ sessionId: 3, beginTime: null }),
    ]);
    expect(sessions).toEqual([
      { id: '5257918@26131LDS30101', classId: '26131LDS30101', start: '2026-12-08T06:40', end: '2026-12-08T09:20', periods: '1 - 3', room: 'B.101' },
      { id: '2@26131LDS30101', classId: '26131LDS30101', start: '2026-12-15T06:40', end: '2026-12-15T09:20', periods: '1 - 3', room: 'B.101' },
    ]);
  });
});
