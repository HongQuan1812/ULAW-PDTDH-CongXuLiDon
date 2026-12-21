import { describe, expect, it } from 'vitest';
import { buildGradesQueries, parseMark, toGrades, type SchoolOverallGpaRow, type SchoolSubjectGradeRow, type SchoolTermGpaRow } from './school-grades-query';

/** Một dòng điểm môn đủ cột, sửa từng cột khi cần. */
function subjectRowOf(overrides: Partial<SchoolSubjectGradeRow>): SchoolSubjectGradeRow {
  return {
    studentId: '2353801090018',
    studyUnitId: '24131LHS302',
    mark10: '8.5',
    mark4: '3.5',
    letter: 'B+',
    passed: true,
    subjectId: 'LHS302',
    subjectName: 'Luật Hình sự',
    credits: 3,
    schoolYear: '2024-2025',
    term: 'HK01',
    ...overrides,
  };
}

/** Một dòng GPA tích lũy. */
function overallRowOf(overrides: Partial<SchoolOverallGpaRow>): SchoolOverallGpaRow {
  return { programId: 'DHCQ_TMQT48', gpa4: 3.2, gpa10: 8.3, credits: 104, updatedAt: new Date('2026-12-12T16:10:25Z'), ...overrides };
}

/** Một dòng GPA học kỳ. */
function termRowOf(overrides: Partial<SchoolTermGpaRow>): SchoolTermGpaRow {
  return { programId: 'DHCQ_TMQT48', schoolYear: '2024-2025', term: 'HK01', gpa4: 3.3, gpa10: 8.1, credits: 18, ...overrides };
}

describe('buildGradesQueries', () => {
  it('mỗi MSSV một tham số ở cả ba câu; đọc bảng gốc, không đọc view', () => {
    const queries = buildGradesQueries(2);
    for (const query of Object.values(queries)) expect(query).toContain('IN (@student0, @student1)');
    expect(queries.subjects).toContain('FROM [psc_StudentStudyUnits] AS mark');
    expect(queries.overall).toContain('[AverageGatherScore4] AS gpa4');
    expect(queries.terms).toContain('[AverageScore4] AS gpa4');
  });
});

describe('parseMark', () => {
  it('số dạng chuỗi ra số; trống, chữ (điểm đặc biệt) ra null', () => {
    expect(parseMark('8.45')).toBe(8.45);
    expect(parseMark('10')).toBe(10);
    expect(parseMark('')).toBeNull();
    expect(parseMark('I')).toBeNull();
    expect(parseMark(null)).toBeNull();
  });
});

describe('toGrades', () => {
  it('đổi cột chuỗi ra số; môn chưa có điểm, môn chấm Đạt giữ null ở cột không có', () => {
    const grades = toGrades(
      [
        subjectRowOf({}),
        subjectRowOf({ studyUnitId: '26131TCH318', mark10: null, mark4: null, letter: null, passed: null, subjectName: 'Án lệ và tập quán pháp', schoolYear: '2026-2027' }),
        subjectRowOf({ studyUnitId: '23131TC103', mark10: '6.5', mark4: null, letter: 'P', subjectName: 'Giáo dục thể chất HP1', credits: 1, schoolYear: '2023-2024' }),
      ],
      [overallRowOf({})],
      [termRowOf({})],
    );
    expect(grades.overall).toEqual({ gpa4: 3.2, gpa10: 8.3, credits: 104, updatedAt: '2026-12-12T16:10:25.000Z' });
    expect(grades.terms).toEqual([{ schoolYear: '2024-2025', term: 'HK01', gpa4: 3.3, gpa10: 8.1, credits: 18 }]);
    expect(grades.subjects.map((subject) => [subject.id, subject.mark10, subject.mark4, subject.letter, subject.passed])).toEqual([
      ['23131TC103', 6.5, null, 'P', true],
      ['24131LHS302', 8.5, 3.5, 'B+', true],
      ['26131TCH318', null, null, null, null],
    ]);
  });

  it('nhiều chương trình đào tạo: lấy GPA của chương trình nhiều tín chỉ tích lũy nhất, GPA học kỳ cùng chương trình', () => {
    const grades = toGrades(
      [],
      [overallRowOf({ programId: 'PHU', gpa4: 2.6, credits: 117 }), overallRowOf({ programId: 'CHINH', gpa4: 2.7, credits: 190 })],
      [termRowOf({ programId: 'PHU', gpa4: 1 }), termRowOf({ programId: 'CHINH', gpa4: 2 }), termRowOf({ programId: 'CHINH', term: 'HK02', gpa4: 3 })],
    );
    expect(grades.overall?.gpa4).toBe(2.7);
    expect(grades.terms.map((term) => [term.term, term.gpa4])).toEqual([
      ['HK01', 2],
      ['HK02', 3],
    ]);
  });

  it('trường chưa tính GPA: overall null, GPA học kỳ mỗi học kỳ một dòng', () => {
    const grades = toGrades([], [], [termRowOf({ programId: 'A' }), termRowOf({ programId: 'B' })]);
    expect(grades.overall).toBeNull();
    expect(grades.terms).toHaveLength(1);
  });

  it('học kỳ cũ trước, cùng học kỳ theo tên môn; bỏ dòng trùng, thiếu học kỳ hoặc môn', () => {
    const grades = toGrades(
      [
        subjectRowOf({ studyUnitId: '1', subjectName: 'Luật Thuế', term: 'HK02' }),
        subjectRowOf({ studyUnitId: '2', subjectName: 'Luật Đất đai' }),
        subjectRowOf({ studyUnitId: '3', subjectName: 'Luật Biển' }),
        subjectRowOf({ studyUnitId: '3' }),
        subjectRowOf({ studyUnitId: '4', term: null }),
        subjectRowOf({ studyUnitId: '5', subjectId: null }),
      ],
      [],
      [],
    );
    expect(grades.subjects.map((subject) => subject.id)).toEqual(['3', '2', '1']);
  });
});
