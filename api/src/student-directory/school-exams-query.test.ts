import { describe, expect, it } from 'vitest';
import { buildExamsQuery, toExams, type SchoolExamRow } from './school-exams-query';

/** Một dòng kết quả đủ cột, sửa từng cột khi cần. */
function rowOf(overrides: Partial<SchoolExamRow>): SchoolExamRow {
  return {
    examId: 215482,
    studentId: '2543801010001',
    day: new Date('2027-05-08T00:00:00Z'),
    beginTime: '13g30',
    endTime: '15g30',
    rooms: 'C.203NTT;C.204NTT;C.205NTT',
    attempt: 1,
    subjectId: '15TTD',
    subjectName: 'Luật Tố tụng dân sự',
    classCode: '15TTD07',
    schoolYear: '2026-2027',
    term: 'HK01',
    ...overrides,
  };
}

describe('buildExamsQuery', () => {
  it('mỗi MSSV một tham số, chỉ lấy ca thi đang dùng', () => {
    const query = buildExamsQuery(2);
    expect(query).toContain('IN (@student0, @student1)');
    expect(query).toContain('[IsUsed] = 1');
    expect(query).toContain('DATEADD(day, exam.[DayOfWeek] - 1, examWeek.[BeginDate])');
  });
});

describe('toExams', () => {
  it('ghi hết các phòng, đổi giờ dạng 13g30', () => {
    expect(toExams([rowOf({})])).toEqual([
      {
        id: '215482',
        studentId: '2543801010001',
        date: '2027-05-08',
        beginTime: '13:30',
        endTime: '15:30',
        timeText: null,
        rooms: ['C.203NTT', 'C.204NTT', 'C.205NTT'],
        attempt: 1,
        subjectId: '15TTD',
        subjectName: 'Luật Tố tụng dân sự',
        classCode: '15TTD07',
        schoolYear: '2026-2027',
        term: 'HK01',
      },
    ]);
  });

  it('giờ không đúng dạng thì giữ chữ, "0" và trống thì không có giờ; chưa xếp phòng', () => {
    const [morning, zero, empty] = toExams([
      rowOf({ examId: 1, beginTime: 'Sáng', endTime: null, rooms: null }),
      rowOf({ examId: 2, beginTime: '0', endTime: '0' }),
      rowOf({ examId: 3, beginTime: '', endTime: '' }),
    ]);
    expect(morning).toMatchObject({ beginTime: null, endTime: null, timeText: 'Sáng', rooms: [] });
    expect(zero).toMatchObject({ beginTime: null, endTime: null, timeText: null });
    expect(empty).toMatchObject({ beginTime: null, endTime: null, timeText: null });
  });

  it('sớm trước theo ngày, giờ; bỏ dòng trùng và dòng thiếu ngày, môn', () => {
    const exams = toExams([
      rowOf({ examId: 1, day: new Date('2027-05-09T00:00:00Z') }),
      rowOf({ examId: 2, beginTime: '09g30' }),
      rowOf({ examId: 3 }),
      rowOf({ examId: 3 }),
      rowOf({ examId: 4, day: null }),
      rowOf({ examId: 5, subjectId: null }),
    ]);
    expect(exams.map((exam) => exam.id)).toEqual(['2', '3', '1']);
  });
});
