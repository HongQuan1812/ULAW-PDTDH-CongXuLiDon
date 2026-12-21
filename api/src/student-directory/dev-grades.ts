/* JUST FOR DEMO: START · dev-student-schedule: điểm sinh từ lịch học mẫu (dev-schedule.ts), không đọc database trường. Bản thật: school-grades-query.ts
   Mỗi môn của lịch học mẫu một điểm; môn chưa học xong (buổi cuối chưa qua) thì chưa có điểm.
   Học kỳ đầu thêm một môn Giáo dục thể chất chấm Đạt (P, không tính GPA); có môn F để thử môn chưa đạt.
   GPA học kỳ, GPA tích lũy tính từ điểm mẫu theo tín chỉ (bản thật lấy số trường đã tính). Cùng MSSV, cùng ngày thì ra cùng điểm. */
import { compareTerms, vietnamNow, type GradesResponse, type SubjectGrade, type TermGpa } from '@ulaw/shared';
import { devSchedule } from './dev-schedule';
import { compareSubjectGrades } from './school-grades-query';

/** Các mức điểm mẫu: thang 10, thang 4, chữ (theo cách quy đổi của database trường). */
const DEMO_MARKS = [
  [9.5, 4.0, 'A'],
  [9.0, 3.5, 'B+'],
  [8.5, 3.5, 'B+'],
  [8.0, 3.0, 'B'],
  [7.5, 3.0, 'B'],
  [7.0, 2.5, 'C+'],
  [6.0, 2.0, 'C'],
  [8.0, 3.0, 'B'],
  [5.0, 1.5, 'D+'],
  [8.5, 3.5, 'B+'],
  [3.5, 0, 'F'],
] as const;

/**
 * Làm tròn tới 2 chữ số thập phân.
 * @param value  số
 * @returns      vd 3.2467 → 3.25
 */
const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * GPA theo tín chỉ của các môn có điểm thang 4.
 * @param subjects  điểm môn
 * @returns         GPA thang 4, thang 10, số tín chỉ tính GPA; không có môn nào thì null
 */
function gpaOf(subjects: readonly SubjectGrade[]): Pick<TermGpa, 'gpa4' | 'gpa10' | 'credits'> | null {
  const graded = subjects.filter((subject) => subject.mark4 !== null && subject.mark10 !== null && subject.credits);
  const credits = graded.reduce((sum, subject) => sum + subject.credits!, 0);
  if (!credits) return null;
  return {
    gpa4: round2(graded.reduce((sum, subject) => sum + subject.mark4! * subject.credits!, 0) / credits),
    gpa10: round2(graded.reduce((sum, subject) => sum + subject.mark10! * subject.credits!, 0) / credits),
    credits,
  };
}

/**
 * Điểm mẫu của các MSSV.
 * @param studentIds  các MSSV
 * @returns           theo GradesResponse
 */
export function devGrades(studentIds: readonly string[]): GradesResponse {
  const now = vietnamNow();

  // Buổi học cuối của từng lớp học phần: một môn mỗi lớp
  const lastSessionByClass = new Map<string, ReturnType<typeof devSchedule>[number]>();
  for (const session of devSchedule(studentIds)) lastSessionByClass.set(`${session.studentId}@${session.classCode}@${session.schoolYear}${session.term}`, session);

  // Điểm từng môn; học chưa xong thì chưa có điểm
  const subjects: SubjectGrade[] = [...lastSessionByClass.values()].map((session, index) => {
    const finished = session.end < now;
    const [mark10, mark4, letter] = DEMO_MARKS[index % DEMO_MARKS.length]!;
    return {
      id: `${session.schoolYear.slice(2, 4)}${session.term.slice(-1)}${session.classCode}`,
      studentId: session.studentId,
      subjectId: session.subjectId,
      subjectName: session.subjectName,
      credits: index % 3 === 0 ? 3 : 2,
      schoolYear: session.schoolYear,
      term: session.term,
      mark10: finished ? mark10 : null,
      mark4: finished ? mark4 : null,
      letter: finished ? letter : null,
      passed: finished ? letter !== 'F' : null,
    };
  });

  // Giáo dục thể chất chấm Đạt ở học kỳ đầu của mỗi MSSV
  for (const studentId of studentIds) {
    const firstTerm = subjects.filter((subject) => subject.studentId === studentId).sort(compareTerms)[0];
    if (!firstTerm) continue;
    subjects.push({
      ...firstTerm,
      id: `${firstTerm.id}-GDTC`,
      subjectId: 'GDT101',
      subjectName: 'Giáo dục thể chất HP1 - Bơi lội',
      credits: 1,
      mark10: 9,
      mark4: null,
      letter: 'P',
      passed: true,
    });
  }

  // GPA từng học kỳ có điểm, GPA tích lũy (tín chỉ tích lũy: môn đã đạt có điểm thang 4)
  const termKeys = [...new Set(subjects.map((subject) => `${subject.schoolYear}/${subject.term}`))];
  const terms = termKeys.flatMap((key): TermGpa[] => {
    const [schoolYear = '', term = ''] = key.split('/');
    const gpa = gpaOf(subjects.filter((subject) => subject.schoolYear === schoolYear && subject.term === term));
    return gpa ? [{ schoolYear, term, ...gpa }] : [];
  });
  const overallGpa = gpaOf(subjects);
  const accumulatedCredits = subjects.filter((subject) => subject.passed && subject.mark4 !== null).reduce((sum, subject) => sum + (subject.credits ?? 0), 0);

  return {
    overall: overallGpa ? { gpa4: overallGpa.gpa4, gpa10: overallGpa.gpa10, credits: accumulatedCredits, updatedAt: `${now.slice(0, 10)}T00:00:00.000Z` } : null,
    terms: terms.sort(compareTerms),
    subjects: subjects.sort(compareSubjectGrades),
  };
}
/* JUST FOR DEMO: END */
