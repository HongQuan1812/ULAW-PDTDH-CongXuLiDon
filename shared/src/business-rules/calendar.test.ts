import { describe, expect, it } from 'vitest';
import { calendarDayLanes, calendarItemsIn, calendarMonths, calendarRange, calendarTimeText, calendarWeekBars } from './calendar';

describe('bố cục lịch', () => {
  it('lịch tháng đọc đủ các tuần của lưới; tuần, năm đọc đúng kì', () => {
    expect(calendarRange('month', '2026-12-15')).toEqual({ from: '2026-11-30', to: '2027-01-04' });
    expect(calendarRange('week', '2026-12-18')).toEqual({ from: '2026-12-14', to: '2026-12-21' });
    expect(calendarRange('year', '2026-12-18')).toEqual({ from: '2026-01-01', to: '2027-01-01' });
  });

  it('chỉ lấy ô trong khoảng, sớm trước', () => {
    const items = [
      { start: '2026-12-21T07:00', end: '2026-12-21T09:00' },
      { start: '2026-12-15T13:00', end: '2026-12-15T15:00' },
      { start: '2026-12-15T07:00', end: '2026-12-15T09:00' },
      { start: '2026-12-13T07:00', end: '2026-12-13T09:00' },
    ];
    expect(calendarItemsIn(items, '2026-12-14', '2026-12-21').map((item) => item.start)).toEqual(['2026-12-15T07:00', '2026-12-15T13:00']);
    expect(calendarTimeText(items[0]!)).toBe('07:00–09:00');
  });

  it('ô trùng giờ đứng cạnh nhau', () => {
    const slots = calendarDayLanes([
      { start: '2026-12-07T08:00', end: '2026-12-07T10:00' },
      { start: '2026-12-07T09:00', end: '2026-12-07T11:00' },
      { start: '2026-12-07T13:00', end: '2026-12-07T14:00' },
    ]);
    expect(slots.map(({ lane, lanes }) => [lane, lanes])).toEqual([[0, 2], [1, 2], [0, 1]]);
  });

  it('lịch tháng: mỗi ngày xếp ô theo giờ từ làn 0', () => {
    const bars = calendarWeekBars(
      [
        { start: '2026-12-09T08:00', end: '2026-12-09T09:00' },
        { start: '2026-12-09T13:00', end: '2026-12-09T15:00' },
        { start: '2026-12-13T18:00', end: '2026-12-13T20:00' },
        { start: '2026-12-14T08:00', end: '2026-12-14T09:00' },
      ],
      '2026-12-07',
    );
    expect(bars.map(({ column, lane }) => [column, lane])).toEqual([[2, 0], [2, 1], [6, 0]]);
  });
});

describe('calendarMonths', () => {
  it('lấy mọi tháng khoảng ngày chạm tới, kể cả tháng trước / sau của lưới lịch tháng', () => {
    expect(calendarMonths('2026-11-30', '2027-01-04')).toEqual(['2026-11', '2026-12', '2027-01']);
    expect(calendarMonths('2026-12-07', '2026-12-14')).toEqual(['2026-12']);
  });

  it('khoảng rỗng thì không có tháng nào', () => {
    expect(calendarMonths('2026-12-07', '2026-12-07')).toEqual([]);
  });
});
