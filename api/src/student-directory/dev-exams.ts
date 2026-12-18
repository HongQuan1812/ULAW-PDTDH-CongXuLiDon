/* JUST FOR DEMO: START · dev-student-schedule: lịch thi sinh từ lịch học mẫu (dev-schedule.ts), không đọc database trường. Bản thật: school-exams-query.ts
   Mỗi môn của mỗi học kỳ một ca thi lần 1: 2 tuần sau buổi học cuối của môn, Thứ Bảy hoặc Chủ nhật, sáng 09:30–11:30 hoặc chiều 13:30–15:30.
   Có môn thi nhiều phòng, có môn chỉ ghi buổi (Sáng), để thử đủ kiểu như database trường. */
import { addDays, weekStart, type Exam } from '@ulaw/shared';
import { devSchedule } from './dev-schedule';
import { compareExams } from './school-exams-query';

/** Các phòng thi mẫu, mỗi môn lấy một đoạn liền. */
const DEMO_EXAM_ROOMS = ['C.203NTT', 'C.204NTT', 'C.205NTT', 'C.301NTT', 'C.302NTT'] as const;

/**
 * Lịch thi mẫu của các MSSV.
 * @param studentIds  các MSSV
 * @returns           các ca thi, sớm trước
 */
export function devExams(studentIds: readonly string[]): Exam[] {
  // Buổi học cuối của từng lớp học phần (mỗi MSSV, mỗi môn, mỗi học kỳ một lớp)
  const lastSessionByClass = new Map<string, ReturnType<typeof devSchedule>[number]>();
  for (const session of devSchedule(studentIds)) lastSessionByClass.set(`${session.studentId}@${session.classCode}@${session.schoolYear}${session.term}`, session);

  return [...lastSessionByClass.values()]
    .map((session, index): Exam => {
      // Thứ Bảy / Chủ nhật của tuần thứ 2 sau buổi cuối; sáng / chiều xen kẽ
      const date = addDays(weekStart(session.start.slice(0, 10)), 14 + 5 + (index % 2));
      const morning = index % 4 < 2;
      const onlyPartOfDay = index % 7 === 3;
      const roomCount = (index % 3) + 1;
      const firstRoom = index % (DEMO_EXAM_ROOMS.length - roomCount + 1);
      return {
        id: `demo-${index + 1}`,
        studentId: session.studentId,
        date,
        beginTime: onlyPartOfDay ? null : morning ? '09:30' : '13:30',
        endTime: onlyPartOfDay ? null : morning ? '11:30' : '15:30',
        timeText: onlyPartOfDay ? (morning ? 'Sáng' : 'Chiều') : null,
        rooms: DEMO_EXAM_ROOMS.slice(firstRoom, firstRoom + roomCount),
        attempt: 1,
        subjectId: session.subjectId,
        subjectName: session.subjectName,
        classCode: session.classCode,
        schoolYear: session.schoolYear,
        term: session.term,
      };
    })
    .sort(compareExams);
}
/* JUST FOR DEMO: END */
