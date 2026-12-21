/* JUST FOR DEMO: START · dev-student-schedule: lịch học sinh từ mẫu, không đọc database trường. Bản thật: school-schedule-query.ts
   Mỗi MSSV, mỗi học kỳ của 3 năm học gần nhất: 5 môn, mỗi môn một buổi mỗi tuần (thứ, ca, phòng cố định), 18 tuần.
   Học kỳ 1 bắt đầu thứ Hai đầu tiên của tháng 9, học kỳ 2 thứ Hai đầu tiên của tháng 2. Cùng MSSV, cùng ngày thì ra cùng lịch. */
import { ONLINE_ROOM, addDays, vietnamNow, weekStart, type ClassSession } from '@ulaw/shared';

/** Các môn mẫu: mã, tên. */
export const DEMO_SUBJECTS = [
  ['LHP01', 'Luật Hiến pháp'],
  ['LDS01', 'Luật Dân sự 1'],
  ['LHS01', 'Luật Hình sự 1'],
  ['LHC01', 'Luật Hành chính'],
  ['LTM01', 'Luật Thương mại 1'],
  ['LDD03', 'Luật Đất đai'],
  ['LLD01', 'Luật Lao động'],
  ['TPQ01', 'Tư pháp quốc tế'],
  ['CPQ01', 'Công pháp quốc tế'],
  ['TTDS1', 'Luật Tố tụng dân sự'],
  ['TTHS1', 'Luật Tố tụng hình sự'],
  ['KNPL1', 'Kỹ năng thực hành pháp luật'],
  ['LSN30', 'Lịch sử Nhà nước và pháp luật'],
  ['LNH01', 'Luật Ngân hàng'],
  ['LTC01', 'Luật Tài chính'],
] as const;

/** Các ca mẫu: tiết, giờ bắt đầu, giờ kết thúc (giờ chung của database trường). */
export const DEMO_SHIFTS = [
  ['1 - 3', '06:40', '09:20'],
  ['4 - 6', '09:20', '12:00'],
  ['7 - 9', '12:40', '15:20'],
  ['10 - 12', '15:20', '18:00'],
  ['13 - 15', '18:15', '20:30'],
] as const;

/** Các phòng mẫu, có cả học trực tuyến. */
export const DEMO_ROOMS = ['B.101', 'B.204', 'C.204NTT', 'C.303NTT', 'A.305', 'D.402', ONLINE_ROOM] as const;

/** Số môn mỗi học kỳ, số tuần học. */
const SUBJECTS_PER_TERM = 5;
const WEEKS_PER_TERM = 18;

/**
 * Số nhỏ suy ra từ một chuỗi, để cùng MSSV thì ra cùng lịch.
 * @param text  chuỗi, vd MSSV
 * @returns     số nguyên không âm
 */
export function seedOf(text: string): number {
  return [...text].reduce((hash, character) => (hash * 31 + character.charCodeAt(0)) % 1_000_003, 7);
}

/**
 * Thứ Hai đầu tiên của một tháng.
 * @param year   năm
 * @param month  tháng (1–12)
 * @returns      'YYYY-MM-DD'
 */
export function firstMonday(year: number, month: number): string {
  const firstDay = `${year}-${String(month).padStart(2, '0')}-01`;
  const monday = weekStart(firstDay);
  return monday < firstDay ? addDays(monday, 7) : monday;
}

/**
 * Lịch học mẫu của các MSSV.
 * @param studentIds  các MSSV
 * @returns           các buổi học, sớm trước
 */
export function devSchedule(studentIds: readonly string[]): ClassSession[] {
  // Năm học đang diễn ra: từ tháng 8 là năm học mới
  const today = vietnamNow().slice(0, 10);
  const currentStartYear = Number(today.slice(0, 4)) - (Number(today.slice(5, 7)) < 8 ? 1 : 0);

  const sessions: ClassSession[] = [];
  studentIds.forEach((studentId) => {
    const studentSeed = seedOf(studentId);
    for (let startYear = currentStartYear - 2; startYear <= currentStartYear; startYear++) {
      ([['HK01', firstMonday(startYear, 9)], ['HK02', firstMonday(startYear + 1, 2)]] as const).forEach(([term, termStart], termIndex) => {
        const termSeed = studentSeed + startYear * 2 + termIndex;
        for (let subjectIndex = 0; subjectIndex < SUBJECTS_PER_TERM; subjectIndex++) {
          // Môn, thứ (Thứ Hai–Thứ Bảy), ca, phòng của lớp học phần; môn khác nhau trong một học kỳ
          const [subjectId, subjectName] = DEMO_SUBJECTS[(termSeed * 3 + subjectIndex) % DEMO_SUBJECTS.length]!;
          const weekday = (termSeed + subjectIndex) % 6;
          const [periods, beginTime, endTime] = DEMO_SHIFTS[(termSeed + subjectIndex * 2) % DEMO_SHIFTS.length]!;
          const room = DEMO_ROOMS[(termSeed + subjectIndex) % DEMO_ROOMS.length]!;
          const classCode = `${subjectId}${String((termSeed % 9) + 1).padStart(2, '0')}`;
          const classId = `${String(startYear).slice(2)}${termIndex + 1}${classCode}`;
          const schoolYear = `${startYear}-${startYear + 1}`;

          // Một buổi mỗi tuần
          for (let week = 0; week < WEEKS_PER_TERM; week++) {
            const day = addDays(termStart, week * 7 + weekday);
            sessions.push({
              id: `${classId}-${week + 1}@${classId}`,
              studentId,
              start: `${day}T${beginTime}`,
              end: `${day}T${endTime}`,
              periods,
              room,
              subjectId,
              subjectName,
              classCode,
              schoolYear,
              term,
            });
          }
        }
      });
    }
  });
  return sessions.sort((first, second) => first.start.localeCompare(second.start) || first.id.localeCompare(second.id));
}
/* JUST FOR DEMO: END */
