import { describe, expect, it } from 'vitest';
import type { FormEventAction } from '../aux-schema/forms--events';
import type { FormStatus } from '../aux-schema/forms--statuses';
import type { DeadlineEvent } from './forms--deadlines';
import { PORTAL_NOT_RUNNING_TEXT, formsStatsTab, type StatsForm } from './stats--forms';

/* Lịch dùng trong test: Thứ Hai 30/11/2026, Thứ Ba 01/12, Thứ Tư 02/12; không có ngày nghỉ. */
const NO_HOLIDAYS = new Set<string>();
const NOW = '2026-12-22T09:00';
const FORM_TYPE_NAMES = new Map([
  ['x', 'Xin bảo lưu'],
  ['y', 'Xin cấp bảng điểm'],
]);

/**
 * Một dòng lịch sử cho test.
 * @param action  việc
 * @param at      lúc làm 'YYYY-MM-DDTHH:mm'
 * @param status  trạng thái sau việc đó
 * @returns       dòng lịch sử
 */
const event = (action: FormEventAction, at: string, status: FormStatus): DeadlineEvent => ({ action, at, status });

/* Năm 2026-2027: A duyệt đúng hạn sau 2 ngày · B từng bổ sung, từ chối trễ hạn sau 2 ngày · C không có hạn, chưa xử lí.
   Năm 2025-2026: D quá hạn, chưa xử lí. */
const FORMS: StatsForm[] = [
  {
    submittedAt: '2026-11-30T08:00',
    formTypeId: 'x',
    maxDays: 3,
    history: [event('submit', '2026-11-30T08:00', 'nop'), event('receive', '2026-11-30T09:00', 'xet'), event('approve', '2026-12-02T08:00', 'duyet')],
  },
  {
    submittedAt: '2026-11-30T08:00',
    formTypeId: 'x',
    maxDays: 1,
    history: [
      event('submit', '2026-11-30T08:00', 'nop'),
      event('receive', '2026-11-30T09:00', 'xet'),
      event('requestSupplement', '2026-11-30T10:00', 'bs'),
      event('supplement', '2026-11-30T12:00', 'bsg'),
      event('receive', '2026-11-30T13:00', 'xet'),
      event('reject', '2026-12-02T08:00', 'tc'),
    ],
  },
  { submittedAt: '2026-12-01T08:00', formTypeId: 'y', maxDays: null, history: [event('submit', '2026-12-01T08:00', 'nop')] },
  { submittedAt: '2025-09-01T08:00', formTypeId: 'y', maxDays: 2, history: [event('submit', '2025-09-01T08:00', 'nop')] },
];

/**
 * Số các năm của một thẻ.
 * @param tab  kết quả formsStatsTab
 * @param key  khóa thẻ
 * @returns    số theo năm, cũ trước
 */
const valuesOf = (tab: ReturnType<typeof formsStatsTab>, key: string) => tab.cards.find((card) => card.key === key)!.history.map((point) => point.value);

describe('formsStatsTab', () => {
  const tab = formsStatsTab(FORMS, FORM_TYPE_NAMES, '2026-2027', NOW, NO_HOLIDAYS);

  it('5 năm, năm trước khi cổng chạy không có số', () => {
    expect(tab.cards[0]!.history.map((point) => point.year)).toEqual(['2022-2023', '2023-2024', '2024-2025', '2025-2026', '2026-2027']);
    expect(valuesOf(tab, 'total')).toEqual([null, null, null, 1, 3]);
  });

  it('thời gian xử lí trung bình chỉ tính đơn đã duyệt / từ chối, theo ngày làm việc', () => {
    expect(valuesOf(tab, 'avgDays')).toEqual([null, null, null, null, 2]);
  });

  it('trễ hạn: xong trễ hạn hoặc quá hạn, trên đơn có hạn', () => {
    expect(valuesOf(tab, 'lateRate')).toEqual([null, null, null, 100, 50]);
  });

  it('phải bổ sung: đơn từng có Yêu cầu bổ sung, trên mọi đơn', () => {
    expect(valuesOf(tab, 'supplementRate')).toEqual([null, null, null, 0, 33.3]);
  });

  it('vành khuyên theo loại đơn và tình trạng hạn của năm đang chọn', () => {
    expect(tab.blocks[0]).toMatchObject({
      kind: 'donut',
      items: [
        { key: 'x', name: 'Xin bảo lưu', count: 2 },
        { key: 'y', name: 'Xin cấp bảng điểm', count: 1 },
      ],
    });
    expect(tab.blocks[1]).toMatchObject({ kind: 'deadline', byDeadline: { doneOnTime: 1, doneLate: 1, none: 1, overdue: 0 } });
  });

  it('câu thay số: năm cổng chưa chạy, năm có chạy mà không tính được', () => {
    const avgDays = tab.cards.find((card) => card.key === 'avgDays')!;
    expect(avgDays.missingText).toBe('Chưa có đơn được duyệt hoặc từ chối');
    const before = formsStatsTab(FORMS, FORM_TYPE_NAMES, '2023-2024', NOW, NO_HOLIDAYS);
    expect(before.cards.every((card) => card.missingText === PORTAL_NOT_RUNNING_TEXT)).toBe(true);
    expect(before.blocks[0]).toMatchObject({ items: [] });
  });

  it('chưa có đơn nào: mọi năm không có số', () => {
    const empty = formsStatsTab([], FORM_TYPE_NAMES, '2026-2027', NOW, NO_HOLIDAYS);
    expect(valuesOf(empty, 'total')).toEqual([null, null, null, null, null]);
  });
});
