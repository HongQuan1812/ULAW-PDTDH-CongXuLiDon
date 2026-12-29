import { describe, expect, it } from 'vitest';
import type { FileRef } from '../aux-schema/forms--answers';
import { findCites, normalizeCiteText, parseCiteDate } from './forms--cite-match';

/** Một đoạn trích mẫu cho thông tin checkId. */
const cite = (checkId: string) => ({ kind: 'box' as const, checkId, page: 1, box: [10, 10, 20, 5] as [number, number, number, number], turn: 0 as const, machineText: 'x', typedText: 'x' });

describe('normalizeCiteText', () => {
  it('bỏ dấu (cả đ), chữ thường, bỏ kí tự lạ, gộp khoảng trắng, bỏ khoảng trắng hai đầu', () => {
    expect(normalizeCiteText('  Nguyễn  Văn-Đức! ')).toBe('nguyen van duc');
    expect(normalizeCiteText('ĐẶNG thị Ánh')).toBe('dang thi anh');
  });
});

describe('parseCiteDate', () => {
  it('đọc ngày với mọi dấu ngăn, năm đầu hoặc cuối, năm 2 chữ số', () => {
    expect(parseCiteDate('06/05/1993', false)).toBe('1993-05-06');
    expect(parseCiteDate('6-5-1993', false)).toBe('1993-05-06');
    expect(parseCiteDate('ngày 06 tháng 05 năm 1993', false)).toBe('1993-05-06');
    expect(parseCiteDate('1993-05-06', false)).toBe('1993-05-06');
    expect(parseCiteDate('06.05.93', false)).toBe('1993-05-06');
    expect(parseCiteDate('06.05.07', false)).toBe('2007-05-06');
  });

  it('bản máy đọc đổi chữ nhầm; ngày không có thật hoặc không đủ ba số thì null', () => {
    expect(parseCiteDate('Sinh: O6/05/l993', true)).toBe('1993-05-06');
    expect(parseCiteDate('31/02/2020', false)).toBeNull();
    expect(parseCiteDate('05/1993', false)).toBeNull();
  });
});

describe('findCites', () => {
  const files: FileRef[] = [
    { id: 'f1', name: 'a.jpg', sizeBytes: 1 },
    { id: 'f2', name: 'b.pdf', sizeBytes: 1, cites: [cite('cccd')] },
  ];

  it('tìm đoạn trích ở tệp nào cũng được', () => {
    expect(findCites(files, ['cccd'])).toMatchObject({ fileIndex: 1, cites: [{ checkId: 'cccd' }] });
    expect(findCites(files, ['ten'])).toBeNull();
  });

  it('key chung khung: phải đủ key và cùng một chỗ', () => {
    const fileWith = (...cites: FileRef['cites'] & object): FileRef[] => [{ id: 'f1', name: 'a.jpg', sizeBytes: 1, cites }];
    expect(findCites(fileWith(cite('so'), cite('ten')), ['ten', 'so'])?.cites.map(({ checkId }) => checkId)).toEqual(['ten', 'so']);
    expect(findCites(fileWith(cite('ten')), ['ten', 'so'])).toBeNull();
    expect(findCites(fileWith(cite('ten'), { ...cite('so'), box: [50, 10, 20, 5] }), ['ten', 'so'])).toBeNull();
  });
});
