import { describe, expect, it } from 'vitest';
import type { FileRef } from '../aux-schema/forms--answers';
import { findCite, matchCite, missingChecks, normalizeCiteNumber, normalizeCiteText, parseCiteDate } from './forms--cite-match';

/** Một đoạn trích mẫu cho thông tin checkId. */
const cite = (checkId: string) => ({ kind: 'box' as const, checkId, page: 1, box: [10, 10, 20, 5] as [number, number, number, number], turn: 0 as const, machineText: 'x', typedText: 'x' });

describe('normalizeCiteText', () => {
  it('bỏ dấu (cả đ), chữ thường, bỏ kí tự lạ, gộp khoảng trắng, bỏ khoảng trắng hai đầu', () => {
    expect(normalizeCiteText('  Nguyễn  Văn-Đức! ')).toBe('nguyen van duc');
    expect(normalizeCiteText('ĐẶNG thị Ánh')).toBe('dang thi anh');
  });
});

describe('normalizeCiteNumber', () => {
  it('chỉ giữ chữ số', () => {
    expect(normalizeCiteNumber('079 203-001.234', false)).toBe('079203001234');
  });

  it('bản máy đọc đổi chữ hay nhầm trong cụm có số, không đổi chữ thường', () => {
    expect(normalizeCiteNumber('Số: 079 2O3 OOl234', true)).toBe('079203001234');
    expect(normalizeCiteNumber('079 2O3', false)).toBe('07923');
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

describe('matchCite', () => {
  it('Chữ: khớp khi khác dấu, hoa thường, kí tự lạ', () => {
    expect(matchCite('text', 'NGUYEN VAN AN', 'Nguyễn Văn An')).toBe('match');
    expect(matchCite('text', 'NGUYỄN VĂN AN', 'Nguyễn Văn Ân')).toBe('match');
    expect(matchCite('text', 'NGUYỄN VĂN BÌNH', 'Nguyễn Văn An')).toBe('mismatch');
  });

  it('Số: so chữ số', () => {
    expect(matchCite('number', '079 2O3 OO1234', '079203001234')).toBe('match');
    expect(matchCite('number', '079203001234', '079203001235')).toBe('mismatch');
  });

  it('Ngày: so theo ngày, không theo cách viết', () => {
    expect(matchCite('date', '06/05/1993', '6-5-1993')).toBe('match');
    expect(matchCite('date', '06/05/1993', '07/05/1993')).toBe('mismatch');
  });

  it('máy không đọc ra chữ nào thì Không đọc được', () => {
    expect(matchCite('text', ' ', 'An')).toBe('unread');
    expect(matchCite('number', 'không có số', '123')).toBe('unread');
  });
});

describe('findCite, missingChecks', () => {
  const files: FileRef[] = [
    { id: 'f1', name: 'a.jpg', sizeBytes: 1 },
    { id: 'f2', name: 'b.pdf', sizeBytes: 1, cites: [cite('cccd')] },
  ];

  it('tìm đoạn trích ở tệp nào cũng được', () => {
    expect(findCite(files, 'cccd')).toMatchObject({ fileIndex: 1, file: { id: 'f2' } });
    expect(findCite(files, 'ten')).toBeNull();
  });

  it('các thông tin chưa trích, theo thứ tự câu hỏi', () => {
    const checks = [
      { id: 'ten', label: 'Họ tên', kind: 'text' as const },
      { id: 'cccd', label: 'Số CCCD', kind: 'number' as const },
    ];
    expect(missingChecks(checks, files).map((check) => check.id)).toEqual(['ten']);
  });
});
