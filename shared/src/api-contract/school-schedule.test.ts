import { describe, expect, it } from 'vitest';
import { filterOptionsOf, filterRows } from '../business-rules/lists--query';
import { ONLINE_ROOM } from './schedule';
import { SCHOOL_CLASS_FIELDS, classesDateSpan, type SchoolClass } from './school-schedule';

/**
 * Một lớp mẫu.
 * @param overrides  phần khác mặc định
 * @returns          lớp học phần
 */
const classOf = (overrides: Partial<SchoolClass>): SchoolClass => ({
  id: 'L1',
  classCode: 'LDS30101',
  subjectId: 'LDS301',
  subjectName: 'Luật Dân sự 1',
  credits: 3,
  lecturers: [],
  studentClasses: [],
  slots: [],
  ...overrides,
});

const slotOf = (weekday: number, room: string | null, firstDay: string, lastDay: string) => ({
  weekday,
  periods: '1 - 3',
  startTime: '07:00',
  endTime: '09:25',
  room,
  firstDay,
  lastDay,
  sessionCount: 4,
});

const classes = [
  classOf({ id: 'A', lecturers: ['Nguyễn An', 'Trần Bình'], studentClasses: ['TM48'], slots: [slotOf(1, 'B.101', '2026-09-07', '2026-12-28')] }),
  classOf({ id: 'B', classCode: 'LDS30102', lecturers: ['Trần Bình'], studentClasses: ['HC51'], slots: [slotOf(3, 'C.204', '2026-09-02', '2026-11-25'), slotOf(6, ONLINE_ROOM, '2026-10-03', '2026-10-24')] }),
];

/**
 * Nhóm lọc một điều kiện bằng.
 * @param fieldKey  cột
 * @param value     giá trị
 * @returns         nhóm lọc
 */
const equalsFilter = (fieldKey: string, value: string) => ({ join: 'and' as const, children: [{ fieldKey, operator: 'equals' as const, value, from: '', to: '' }] });

describe('lọc Lịch học toàn trường', () => {
  it('cột nhiều giá trị: lọc khớp khi một giá trị bằng', () => {
    expect(filterRows(classes, SCHOOL_CLASS_FIELDS, '', equalsFilter('lecturer', 'Trần Bình')).map((row) => row.id)).toEqual(['A', 'B']);
    expect(filterRows(classes, SCHOOL_CLASS_FIELDS, '', equalsFilter('lecturer', 'Nguyễn An')).map((row) => row.id)).toEqual(['A']);
    expect(filterRows(classes, SCHOOL_CLASS_FIELDS, '', equalsFilter('weekday', '6')).map((row) => row.id)).toEqual(['B']);
    expect(filterRows(classes, SCHOOL_CLASS_FIELDS, '', equalsFilter('room', 'B.101')).map((row) => row.id)).toEqual(['A']);
  });

  it('lựa chọn lọc: từng giá trị, xếp theo tên; thứ là lựa chọn cố định', () => {
    const options = filterOptionsOf(SCHOOL_CLASS_FIELDS, classes);
    expect(options.lecturer?.map((option) => option.value)).toEqual(['Nguyễn An', 'Trần Bình']);
    expect(options.room?.map((option) => option.value)).toEqual(['B.101', 'C.204']);
    expect(options.weekday).toBeUndefined();
  });

  it('trực tuyến lọc riêng ở Hình thức học, không nằm trong lựa chọn Phòng', () => {
    expect(filterRows(classes, SCHOOL_CLASS_FIELDS, '', equalsFilter('studyMode', 'online')).map((row) => row.id)).toEqual(['B']);
    expect(filterRows(classes, SCHOOL_CLASS_FIELDS, '', equalsFilter('studyMode', 'inPerson')).map((row) => row.id)).toEqual(['A', 'B']);
    expect(filterRows(classes, SCHOOL_CLASS_FIELDS, '', equalsFilter('room', ONLINE_ROOM))).toEqual([]);
  });

  it('ô tìm tìm cả tên thứ, giảng viên, lớp sinh hoạt', () => {
    expect(filterRows(classes, SCHOOL_CLASS_FIELDS, 'thu bay', { join: 'and', children: [] }).map((row) => row.id)).toEqual(['B']);
    expect(filterRows(classes, SCHOOL_CLASS_FIELDS, 'hc51', { join: 'and', children: [] }).map((row) => row.id)).toEqual(['B']);
  });
});

describe('classesDateSpan', () => {
  it('từ buổi đầu sớm nhất tới ngày sau buổi cuối muộn nhất', () => {
    expect(classesDateSpan(classes)).toEqual({ from: '2026-09-02', to: '2026-12-29' });
  });

  it('không có khung học nào thì null', () => {
    expect(classesDateSpan([classOf({})])).toBeNull();
  });
});
