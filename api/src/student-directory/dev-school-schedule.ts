/* JUST FOR DEMO: START · dev-student-schedule: lịch học toàn trường sinh từ mẫu, không đọc database trường. Bản thật: school-term-schedule-query.ts
   Học kỳ 1, 2 của năm học trước và năm học này (học kỳ 1 bắt đầu thứ Hai đầu tiên của tháng 9, học kỳ 2 thứ Hai đầu tiên của tháng 2).
   Mỗi học kỳ mỗi môn mẫu 4 lớp, mỗi lớp một khung mỗi tuần (thứ, ca, phòng cố định) trong 18 tuần; vài lớp học thêm một khung thứ Bảy nửa sau học kỳ. */
import { SCHOOL_SCHEDULE_PAST_YEARS, addDays, vietnamNow, type SchoolClass, type SchoolSession, type SchoolSessionsQuery, type SchoolTerm, type SchoolTermsResponse } from '@ulaw/shared';
import { DEMO_ROOMS, DEMO_SHIFTS, DEMO_SUBJECTS, firstMonday, seedOf } from './dev-schedule';

/** Số lớp mỗi môn, số tuần học của một học kỳ mẫu. */
const CLASSES_PER_SUBJECT = 4;
const WEEKS_PER_TERM = 18;

/** Giảng viên, lớp sinh hoạt mẫu. */
const DEMO_LECTURERS = ['Nguyễn Văn An', 'Trần Thị Bình', 'Lê Minh Châu', 'Phạm Quốc Dũng', 'Võ Thị Hạnh', 'Đặng Hữu Khoa', 'Bùi Thanh Long'] as const;
const DEMO_STUDENT_CLASSES = ['192-Luật HC51(A)', '193-Luật HNQT51(D)', '185-Luật TMQT50(C)', '174-Luật TM50(B)', '189-Luật DS51(C)'] as const;

/** Một học kỳ mẫu: học kỳ và thứ Hai đầu tiên. */
interface DemoTerm extends SchoolTerm {
  termStart: string;
}

/**
 * Các học kỳ mẫu, mới trước.
 * @param today  'YYYY-MM-DD' giờ Việt Nam
 * @returns      học kỳ 1, 2 từ năm học hiện tại lùi SCHOOL_SCHEDULE_PAST_YEARS (từ tháng 8 là năm học mới)
 */
function demoTerms(today: string): DemoTerm[] {
  const currentStartYear = Number(today.slice(0, 4)) - (Number(today.slice(5, 7)) < 8 ? 1 : 0);
  const terms: DemoTerm[] = [];
  for (let startYear = currentStartYear - SCHOOL_SCHEDULE_PAST_YEARS; startYear <= currentStartYear; startYear++) {
    const schoolYear = `${startYear}-${startYear + 1}`;
    terms.push({ schoolYear, term: 'HK01', termStart: firstMonday(startYear, 9) }, { schoolYear, term: 'HK02', termStart: firstMonday(startYear + 1, 2) });
  }
  return terms.reverse();
}

/**
 * Các học kỳ mẫu kèm học kỳ đang học.
 * @param today  'YYYY-MM-DD' giờ Việt Nam, mặc định hôm nay
 * @returns      theo SchoolTermsResponse; học kỳ đang học: học kỳ mới nhất đã bắt đầu
 */
export function devSchoolTerms(today: string = vietnamNow().slice(0, 10)): SchoolTermsResponse {
  const terms = demoTerms(today);
  const current = terms.find((term) => term.termStart <= today) ?? terms[terms.length - 1];
  const toTerm = ({ schoolYear, term }: SchoolTerm): SchoolTerm => ({ schoolYear, term });
  return { terms: terms.map(toTerm), currentTerm: current ? toTerm(current) : null };
}

/**
 * Danh sách lớp mẫu của một học kỳ.
 * @param term   học kỳ
 * @param today  'YYYY-MM-DD' giờ Việt Nam, mặc định hôm nay
 * @returns      lớp theo tên môn rồi mã lớp; học kỳ không có trong mẫu thì []
 */
export function devTermClasses(term: SchoolTerm, today: string = vietnamNow().slice(0, 10)): SchoolClass[] {
  const demoTerm = demoTerms(today).find((candidate) => candidate.schoolYear === term.schoolYear && candidate.term === term.term);
  if (!demoTerm) return [];

  const termSeed = seedOf(`${term.schoolYear}/${term.term}`);
  const classes: SchoolClass[] = [];
  DEMO_SUBJECTS.forEach(([subjectId, subjectName], subjectIndex) => {
    for (let classNumber = 1; classNumber <= CLASSES_PER_SUBJECT; classNumber++) {
      // Thứ (Thứ Hai–Thứ Sáu), ca, phòng, giảng viên, lớp sinh hoạt của lớp
      const classSeed = termSeed + subjectIndex * 7 + classNumber * 3;
      const [periods, startTime, endTime] = DEMO_SHIFTS[classSeed % DEMO_SHIFTS.length]!;
      const classCode = `${subjectId}${String(classNumber).padStart(2, '0')}`;
      const lastDay = addDays(demoTerm.termStart, (WEEKS_PER_TERM - 1) * 7 + (classSeed % 5));
      const slots: SchoolClass['slots'] = [
        {
          weekday: (classSeed % 5) + 1,
          periods,
          startTime,
          endTime,
          room: DEMO_ROOMS[classSeed % DEMO_ROOMS.length]!,
          firstDay: addDays(demoTerm.termStart, classSeed % 5),
          lastDay,
          sessionCount: WEEKS_PER_TERM,
        },
      ];

      // Vài lớp học thêm thứ Bảy, nửa sau học kỳ (lớp có hai khung)
      if (classSeed % 4 === 0) {
        slots.push({
          weekday: 6,
          periods: '1 - 3',
          startTime: '06:40',
          endTime: '09:20',
          room: DEMO_ROOMS[(classSeed + 1) % DEMO_ROOMS.length]!,
          firstDay: addDays(demoTerm.termStart, (WEEKS_PER_TERM / 2) * 7 + 5),
          lastDay: addDays(demoTerm.termStart, (WEEKS_PER_TERM - 1) * 7 + 5),
          sessionCount: WEEKS_PER_TERM / 2,
        });
      }

      classes.push({
        id: `${term.schoolYear.slice(2, 4)}${term.term.slice(-1)}${classCode}`,
        classCode,
        subjectId,
        subjectName,
        credits: 2 + (subjectIndex % 2),
        lecturers: classSeed % 9 === 0 ? [] : [DEMO_LECTURERS[classSeed % DEMO_LECTURERS.length]!],
        studentClasses: classNumber === CLASSES_PER_SUBJECT ? [] : [DEMO_STUDENT_CLASSES[(classSeed + classNumber) % DEMO_STUDENT_CLASSES.length]!],
        slots,
      });
    }
  });
  return classes.sort((first, second) => first.subjectName.localeCompare(second.subjectName, 'vi') || first.classCode.localeCompare(second.classCode));
}

/**
 * Các buổi học mẫu của một học kỳ trong một tháng: trải mỗi khung ra từng tuần.
 * @param query  học kỳ, tháng
 * @param today  'YYYY-MM-DD' giờ Việt Nam, mặc định hôm nay
 * @returns      buổi sớm trước
 */
export function devMonthSessions(query: SchoolSessionsQuery, today: string = vietnamNow().slice(0, 10)): SchoolSession[] {
  const sessions: SchoolSession[] = [];
  for (const schoolClass of devTermClasses(query, today)) {
    schoolClass.slots.forEach((slot, slotIndex) => {
      for (let day = slot.firstDay, week = 1; day <= slot.lastDay; day = addDays(day, 7), week++) {
        if (!day.startsWith(query.month)) continue;
        sessions.push({
          id: `${slotIndex + 1}-${week}@${schoolClass.id}`,
          classId: schoolClass.id,
          start: `${day}T${slot.startTime}`,
          end: `${day}T${slot.endTime}`,
          periods: slot.periods,
          room: slot.room,
        });
      }
    });
  }
  return sessions.sort((first, second) => first.start.localeCompare(second.start) || first.id.localeCompare(second.id));
}
/* JUST FOR DEMO: END */
