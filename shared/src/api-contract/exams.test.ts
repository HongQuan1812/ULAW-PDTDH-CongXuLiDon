import { describe, expect, it } from 'vitest';
import { filterRows } from '../business-rules/lists--query';
import { EXAM_FIELDS, examCalendarSlot, examDateLabel, examRoomsLabel, examTimeLabel, type Exam } from './exams';

/**
 * Một ca thi mẫu.
 * @param changes  các mục khác mẫu
 * @returns        ca thi
 */
const exam = (changes: Partial<Exam>): Exam => ({
  id: '215482',
  studentId: '2253801011001',
  date: '2027-05-08',
  beginTime: '13:30',
  endTime: '15:30',
  timeText: null,
  rooms: ['C.203NTT', 'C.204NTT'],
  attempt: 1,
  subjectId: '15TTD',
  subjectName: 'Luật Tố tụng dân sự',
  classCode: '15TTD07',
  schoolYear: '2026-2027',
  term: 'HK01',
  ...changes,
});

describe('chữ hiện của ca thi', () => {
  it('ngày thi kèm thứ', () => {
    expect(examDateLabel(exam({}))).toBe('Thứ Bảy, 08/05/2027');
    expect(examDateLabel(exam({ date: '2027-05-09' }))).toBe('Chủ nhật, 09/05/2027');
  });

  it('giờ thi: có giờ kết thúc, chỉ giờ bắt đầu, buổi, không ghi gì', () => {
    expect(examTimeLabel(exam({}))).toBe('13:30–15:30');
    expect(examTimeLabel(exam({ endTime: null }))).toBe('13:30');
    expect(examTimeLabel(exam({ beginTime: null, endTime: null, timeText: 'Sáng' }))).toBe('Sáng');
    expect(examTimeLabel(exam({ beginTime: null, endTime: null }))).toBe('Chưa có giờ');
  });

  it('ghi hết các phòng; chưa xếp phòng', () => {
    expect(examRoomsLabel(exam({}))).toBe('Phòng C.203NTT, C.204NTT');
    expect(examRoomsLabel(exam({ rooms: [] }))).toBe('Chưa xếp phòng');
  });
});

describe('EXAM_FIELDS', () => {
  it('tìm theo phòng thứ hai của ca thi', () => {
    const exams = [exam({}), exam({ id: '2', rooms: ['B.101'] })];
    expect(filterRows(exams, EXAM_FIELDS, 'C.204', { join: 'and', children: [] }).map((found) => found.id)).toEqual(['215482']);
  });
});

describe('examCalendarSlot', () => {
  it('có giờ thì theo giờ; thiếu giờ kết thúc thì 2 tiếng; chỉ ghi buổi thì theo buổi', () => {
    expect(examCalendarSlot(exam({}))).toEqual({ start: '2027-05-08T13:30', end: '2027-05-08T15:30' });
    expect(examCalendarSlot(exam({ beginTime: '09:30', endTime: null }))).toEqual({ start: '2027-05-08T09:30', end: '2027-05-08T11:30' });
    expect(examCalendarSlot(exam({ beginTime: null, endTime: null, timeText: 'Sáng' }))).toEqual({ start: '2027-05-08T07:00', end: '2027-05-08T11:30' });
    expect(examCalendarSlot(exam({ beginTime: null, endTime: null, timeText: 'Chiều' }))).toEqual({ start: '2027-05-08T13:00', end: '2027-05-08T17:00' });
    expect(examCalendarSlot(exam({ beginTime: null, endTime: null, timeText: 'Cả ngày' }))).toEqual({ start: '2027-05-08T07:00', end: '2027-05-08T17:00' });
  });
});
