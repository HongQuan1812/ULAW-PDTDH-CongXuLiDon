import { describe, expect, test } from 'vitest';
import type { FormSection } from '../aux-schema/form-types--sections';
import {
  countLimitedChoices,
  findOverLimitChoice,
  hasOptionLimits,
  isOptionFull,
  optionSlotKey,
  sumOptionUsage,
  takesOptionSlots,
} from './forms--option-limits';

/** Loại đơn thử: một câu Chọn một, một câu Chọn nhiều, một bảng có cột Chọn giới hạn. */
const SECTIONS: FormSection[] = [
  {
    id: 's1',
    title: 'Đăng kí',
    main: true,
    questions: [
      { id: 'lop', type: 'radio', label: 'Lớp', required: true, options: ['Lớp A', 'Lớp B'], optionLimits: { 'Lớp A': 2 } },
      { id: 'buoi', type: 'check', label: 'Buổi', required: false, options: ['Sáng', 'Chiều'], optionLimits: { Chiều: 1 } },
      {
        id: 'mon',
        type: 'table',
        label: 'Các môn',
        required: false,
        rowName: 'môn',
        columns: [
          { label: 'Tên môn', type: 'text' },
          { label: 'Học kì', type: 'select', options: ['HK1', 'HK2'], optionLimits: { HK1: 3 } },
        ],
      },
      { id: 'ghi', type: 'select', label: 'Không giới hạn', required: false, options: ['X'] },
    ],
  },
];

describe('countLimitedChoices', () => {
  test('chỉ đếm lựa chọn có giới hạn; cột Chọn của bảng mỗi dòng một chỗ', () => {
    const usage = countLimitedChoices(SECTIONS, {
      lop: 'Lớp A',
      buoi: ['Sáng', 'Chiều'],
      mon: [
        ['Luật Dân sự', 'HK1'],
        ['Luật Hình sự', 'HK1'],
        ['Luật Đất đai', 'HK2'],
      ],
      ghi: 'X',
    });
    expect(usage).toEqual({ lop: { 'Lớp A': 1 }, buoi: { Chiều: 1 }, [optionSlotKey('mon', 1)]: { HK1: 2 } });
  });

  test('chưa chọn gì thì không chiếm chỗ', () => {
    expect(countLimitedChoices(SECTIONS, { lop: '', buoi: [], mon: [] })).toEqual({});
  });

  test('giới hạn của lựa chọn không còn trong danh sách thì bỏ qua', () => {
    const sections: FormSection[] = [
      { id: 's', title: 'T', main: true, questions: [{ id: 'q', type: 'radio', label: 'Q', required: false, options: ['Mới'], optionLimits: { Cũ: 1 } }] },
    ];
    expect(hasOptionLimits(sections)).toBe(false);
    expect(countLimitedChoices(sections, { q: 'Cũ' })).toEqual({});
  });
});

describe('findOverLimitChoice', () => {
  test('còn chỗ thì không báo', () => {
    expect(findOverLimitChoice(SECTIONS, { lop: 'Lớp A' }, { lop: { 'Lớp A': 1 } })).toBeNull();
  });

  test('đơn khác đã dùng hết chỗ thì báo lựa chọn đầu tiên vượt', () => {
    expect(findOverLimitChoice(SECTIONS, { lop: 'Lớp A', buoi: ['Chiều'] }, { lop: { 'Lớp A': 2 }, buoi: { Chiều: 1 } })).toEqual({
      questionLabel: 'Lớp',
      option: 'Lớp A',
    });
  });

  test('bảng: chính lá đơn chọn nhiều dòng cũng tính vào số lượng', () => {
    const rows = [
      ['a', 'HK1'],
      ['b', 'HK1'],
    ];
    const othersKey = optionSlotKey('mon', 1);
    expect(findOverLimitChoice(SECTIONS, { mon: rows }, { [othersKey]: { HK1: 1 } })).toBeNull();
    expect(findOverLimitChoice(SECTIONS, { mon: rows }, { [othersKey]: { HK1: 2 } })).toEqual({ questionLabel: 'Các môn', option: 'HK1' });
  });
});

describe('sumOptionUsage, isOptionFull, takesOptionSlots', () => {
  test('cộng số chỗ nhiều đơn', () => {
    expect(sumOptionUsage([{ lop: { 'Lớp A': 1 } }, { lop: { 'Lớp A': 1, 'Lớp B': 1 }, buoi: { Chiều: 1 } }])).toEqual({
      lop: { 'Lớp A': 2, 'Lớp B': 1 },
      buoi: { Chiều: 1 },
    });
  });

  test('đủ khi số chỗ đã dùng (kể cả dòng khác của chính đơn) bằng giới hạn', () => {
    expect(isOptionFull(undefined, 99)).toBe(false);
    expect(isOptionFull(2, 1)).toBe(false);
    expect(isOptionFull(2, 2)).toBe(true);
    expect(isOptionFull(2, 1, 1)).toBe(true);
  });

  test('chỉ đơn Từ chối trả chỗ lại', () => {
    expect(takesOptionSlots('tc')).toBe(false);
    for (const status of ['nop', 'xet', 'bs', 'bsg', 'duyet'] as const) expect(takesOptionSlots(status)).toBe(true);
  });
});
