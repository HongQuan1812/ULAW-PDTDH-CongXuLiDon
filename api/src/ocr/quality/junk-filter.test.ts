import { describe, expect, it } from 'vitest';
import { cleanWord, withoutJunk } from './junk-filter';

describe('cleanWord', () => {
  it.each(['|', '~', '—', '...', '=_', 'l', 'x', 'đ'])('%s là rác', (text) => expect(cleanWord(text)).toBe(''));

  it.each(['ý', 'y', 'ở', 'A', 'Đ', '3', '8.4', '6,25', 'A+', 'B-', '(Start', 'Up)', '95%', '06/05/1993', '079-203'])('%s giữ nguyên', (text) =>
    expect(cleanWord(text)).toBe(text),
  );

  it('bỏ rác dính ở hai đầu', () => {
    expect(cleanWord('|Triết')).toBe('Triết');
    expect(cleanWord('8.4|')).toBe('8.4');
    expect(cleanWord(':6.25')).toBe('6.25');
  });
});

it('withoutJunk giữ thứ tự, khung, độ tự tin', () => {
  const word = (text: string, left: number) => ({ text, confidence: 90, left, top: 0, width: 10, height: 10, line: '1.1.1.1' });
  expect(withoutJunk([word('|', 0), word('học|', 20), word('8.4', 40)])).toEqual([word('học', 20), word('8.4', 40)]);
});
