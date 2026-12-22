/* HỢP ĐỒNG nhóm API điểm: đường dẫn, dữ liệu nhận, câu thông báo.
   Điểm đọc từ database trường, chỉ xem: điểm từng môn, GPA từng học kỳ, GPA tích lũy đều do trường tính sẵn, cổng không tự tính lại.
   Frontend và backend cùng theo file này. */
import { z } from 'zod';
import { termLabel } from './schedule';

/* ---------- Đường dẫn (phần sau /api) ---------- */

export const GRADE_ENDPOINTS = {
  /** GET → GradesResponse: điểm của mình theo MSSV chính, đọc từ database trường.
      Không phải sinh viên hoặc đang dùng hồ sơ chung thì rỗng. Database trường lỗi thì 503 */
  myGrades: '/profile/me/grades',
  /** GET → GradesResponse: điểm của người khác (MSSV chính của người đó), cần quyền viewApplicant như xem lịch học.
      403 thiếu quyền · 404 không có người này · 503 database trường lỗi */
  personGrades: '/profile/:userId/grades',
} as const;

/**
 * Đường dẫn API điểm của một người dùng khác.
 * @param userId  id người dùng
 * @returns       vd '/profile/sv-2/grades'
 */
export function personGradesPath(userId: string): string {
  return GRADE_ENDPOINTS.personGrades.replace(':userId', encodeURIComponent(userId));
}

/* ---------- Dữ liệu ---------- */

/** Điểm một môn sinh viên đã học trong một học kỳ (điểm cao nhất các lần thi). */
export const SubjectGradeSchema = z.object({
  /** mã học phần theo kỳ của database trường, vd '24131LHS302'; dùng làm khóa */
  id: z.string(),
  /** MSSV (MSSV chính) */
  studentId: z.string(),
  /** mã môn, vd 'LHS302' */
  subjectId: z.string(),
  /** tên môn, vd 'Luật Hình sự' */
  subjectName: z.string(),
  /** số tín chỉ; null = trường không ghi */
  credits: z.number().nullable(),
  /** năm học, vd '2024-2025' */
  schoolYear: z.string(),
  /** học kỳ, vd 'HK01' */
  term: z.string(),
  /** điểm thang 10, vd 8.5; null = chưa có điểm hoặc điểm đặc biệt (xem letter) */
  mark10: z.number().nullable(),
  /** điểm thang 4, vd 3.5; null = chưa có điểm, môn chỉ chấm Đạt / Không đạt, hoặc điểm đặc biệt: không tính vào GPA */
  mark4: z.number().nullable(),
  /** điểm chữ, vd 'B+', 'P' (Đạt), 'I'; null = chưa có điểm */
  letter: z.string().nullable(),
  /** đạt môn chưa; null = chưa có kết quả */
  passed: z.boolean().nullable(),
});
export type SubjectGrade = z.infer<typeof SubjectGradeSchema>;

/** GPA một học kỳ, trường tính. */
export const TermGpaSchema = z.object({
  /** năm học, vd '2024-2025' */
  schoolYear: z.string(),
  /** học kỳ, vd 'HK01' */
  term: z.string(),
  /** GPA thang 4, vd 3.3 */
  gpa4: z.number().nullable(),
  /** GPA thang 10, vd 8.1 */
  gpa10: z.number().nullable(),
  /** số tín chỉ tính GPA của học kỳ */
  credits: z.number().nullable(),
});
export type TermGpa = z.infer<typeof TermGpaSchema>;

/** GPA tích lũy tới hiện tại, trường tính. */
export const OverallGpaSchema = z.object({
  /** GPA thang 4, vd 3.2 */
  gpa4: z.number().nullable(),
  /** GPA thang 10, vd 8.3 */
  gpa10: z.number().nullable(),
  /** số tín chỉ tích lũy, vd 104 */
  credits: z.number().nullable(),
  /** lúc trường tính lại lần gần nhất, ISO; null = trường không ghi */
  updatedAt: z.string().nullable(),
});
export type OverallGpa = z.infer<typeof OverallGpaSchema>;

/** Body trả về từ GET /profile/me/grades. */
export const GradesResponseSchema = z.object({
  /** GPA tích lũy; null = trường chưa tính (vd sinh viên mới, chưa có điểm) hoặc không phải sinh viên */
  overall: OverallGpaSchema.nullable(),
  /** GPA từng học kỳ trường đã tính, học kỳ cũ trước; học kỳ đang học thường chưa có */
  terms: z.array(TermGpaSchema),
  /** điểm từng môn, học kỳ cũ trước, cùng học kỳ theo tên môn */
  subjects: z.array(SubjectGradeSchema),
});
export type GradesResponse = z.infer<typeof GradesResponseSchema>;

/** Không có điểm (không phải sinh viên, đang dùng hồ sơ chung). */
export const EMPTY_GRADES: GradesResponse = { overall: null, terms: [], subjects: [] };

/* ---------- Xếp, chữ hiện ---------- */

/**
 * Thứ tự học kỳ: năm học rồi mã học kỳ.
 * @param first   học kỳ (năm học, mã)
 * @param second  học kỳ
 * @returns       số âm nếu first trước (cũ hơn)
 */
export function compareTerms(first: Pick<TermGpa, 'schoolYear' | 'term'>, second: Pick<TermGpa, 'schoolYear' | 'term'>): number {
  return first.schoolYear.localeCompare(second.schoolYear) || first.term.localeCompare(second.term);
}

/** Một học kỳ trên trang Điểm: tên, GPA (nếu trường đã tính), các môn. */
export interface GradeTerm {
  /** khóa học kỳ, vd '2024-2025/HK01' */
  key: string;
  /** vd 'Học kỳ 1 · 2024-2025' */
  label: string;
  gpa: TermGpa | null;
  subjects: SubjectGrade[];
}

/**
 * Gom điểm theo học kỳ: mỗi học kỳ có môn hoặc có GPA một nhóm.
 * @param grades  điểm đã tải
 * @returns       các học kỳ, mới trước; môn trong học kỳ giữ thứ tự của grades.subjects
 */
export function groupGradesByTerm(grades: Pick<GradesResponse, 'terms' | 'subjects'>): GradeTerm[] {
  const termsByKey = new Map<string, GradeTerm>();
  const termOf = (term: Pick<TermGpa, 'schoolYear' | 'term'>): GradeTerm => {
    const key = `${term.schoolYear}/${term.term}`;
    let found = termsByKey.get(key);
    if (!found) {
      found = { key, label: termLabel(term), gpa: null, subjects: [] };
      termsByKey.set(key, found);
    }
    return found;
  };

  // GPA trước, rồi các môn
  for (const termGpa of grades.terms) termOf(termGpa).gpa = termGpa;
  for (const subject of grades.subjects) termOf(subject).subjects.push(subject);

  return [...termsByKey.values()].sort((first, second) => second.key.localeCompare(first.key));
}

/**
 * Chữ một con số điểm: luôn 1 hoặc 2 chữ số thập phân như trường ghi, dấu chấm.
 * @param mark  điểm, vd 8, 8.5, 3.25
 * @returns     vd '8.0', '8.5', '3.25'; null thì '–'
 */
export function markLabel(mark: number | null): string {
  if (mark === null) return '–';
  // Làm tròn tới phần trăm trước khi xét, tránh sai số số thực (vd 4.35 * 10 = 43.4999…)
  return Math.round(mark * 100) % 10 === 0 ? mark.toFixed(1) : mark.toFixed(2);
}

/**
 * Kết quả một môn để hiện.
 * @param subject  điểm một môn
 * @returns        'pending' chưa có điểm · 'passFail' chỉ chấm Đạt / Không đạt (P, F không có thang 4) ·
 *                 'special' điểm đặc biệt (I, R, M, T…) · 'graded' có điểm thang 4, tính vào GPA
 */
export function subjectGradeKind(subject: Pick<SubjectGrade, 'letter' | 'mark4' | 'passed'>): 'pending' | 'passFail' | 'special' | 'graded' {
  if (!subject.letter) return 'pending';
  if (subject.mark4 !== null) return 'graded';
  return subject.passed === null ? 'special' : 'passFail';
}

/* ---------- Câu thông báo, theo mã HTTP ---------- */

/** Câu nhắc kèm điểm (thẻ, trang Điểm): đọc từ database trường, điểm có thể chưa chính thức. */
export const GRADES_NOTICE = 'Điểm có thể thay đổi, hãy xem thông báo chính thức của trường';

export const GRADE_MESSAGES = {
  /** không kết nối được database của trường (503) */
  503: 'Chưa lấy được điểm từ hệ thống của trường.',
} as const;
