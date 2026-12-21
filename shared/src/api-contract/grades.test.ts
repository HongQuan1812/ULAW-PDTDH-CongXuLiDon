import { describe, expect, it } from 'vitest';
import { groupGradesByTerm, markLabel, subjectGradeKind, type SubjectGrade } from './grades';

/**
 * Một điểm môn mẫu.
 * @param changes  các mục khác mẫu
 * @returns        điểm môn
 */
const subject = (changes: Partial<SubjectGrade>): SubjectGrade => ({
  id: '24131LHS302',
  studentId: '2353801090018',
  subjectId: 'LHS302',
  subjectName: 'Luật Hình sự',
  credits: 3,
  schoolYear: '2024-2025',
  term: 'HK01',
  mark10: 8.5,
  mark4: 3.5,
  letter: 'B+',
  passed: true,
  ...changes,
});

describe('groupGradesByTerm', () => {
  it('mỗi học kỳ một nhóm, mới trước; học kỳ chưa có GPA vẫn có nhóm, GPA không có môn cũng có nhóm', () => {
    const terms = groupGradesByTerm({
      terms: [
        { schoolYear: '2023-2024', term: 'HK03', gpa4: 4, gpa10: 9.5, credits: 2 },
        { schoolYear: '2024-2025', term: 'HK01', gpa4: 3.3, gpa10: 8.1, credits: 3 },
      ],
      subjects: [subject({}), subject({ id: 'moi', schoolYear: '2025-2026', mark10: null, mark4: null, letter: null, passed: null })],
    });
    expect(terms.map((term) => [term.label, term.gpa?.gpa4 ?? null, term.subjects.map((found) => found.id)])).toEqual([
      ['Học kỳ 1 · 2025-2026', null, ['moi']],
      ['Học kỳ 1 · 2024-2025', 3.3, ['24131LHS302']],
      ['Học kỳ 3 · 2023-2024', 4, []],
    ]);
  });
});

describe('markLabel', () => {
  it('một chữ số thập phân, hai khi trường ghi hai', () => {
    expect(markLabel(8)).toBe('8.0');
    expect(markLabel(8.5)).toBe('8.5');
    expect(markLabel(8.45)).toBe('8.45');
    expect(markLabel(4.35)).toBe('4.35');
    expect(markLabel(null)).toBe('–');
  });
});

describe('subjectGradeKind', () => {
  it('chưa có điểm, chấm Đạt / Không đạt, điểm đặc biệt, có điểm tính GPA', () => {
    expect(subjectGradeKind(subject({ letter: null, mark4: null, passed: null }))).toBe('pending');
    expect(subjectGradeKind(subject({ letter: 'P', mark4: null, passed: true }))).toBe('passFail');
    expect(subjectGradeKind(subject({ letter: 'F', mark4: null, passed: false }))).toBe('passFail');
    expect(subjectGradeKind(subject({ letter: 'I', mark10: null, mark4: null, passed: null }))).toBe('special');
    expect(subjectGradeKind(subject({ letter: 'F', mark4: 0, passed: false }))).toBe('graded');
    expect(subjectGradeKind(subject({}))).toBe('graded');
  });
});
