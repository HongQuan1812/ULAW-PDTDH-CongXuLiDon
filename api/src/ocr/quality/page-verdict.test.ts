import { describe, expect, it } from 'vitest';
import type { PhotoMeasure } from '../photo/measure-planes';
import type { PageMeasure } from './page-quality';
import { photoIssues, photoWarnings, readingIssue } from './page-verdict';

/** Ảnh vừa đủ đạt mọi ngưỡng: một ô 100 chữ, 14 chữ mờ. */
const goodPhoto: PhotoMeasure = { tilt: 4, letterHeight: 12, paperLight: 155, sharpness: [{ letters: 100, blurred: 14 }] };
/** Chữ đọc được vừa đủ đạt cả ba ngưỡng. */
const goodReading: PageMeasure = { hasText: true, confidence: 60, realWords: 65, coverage: 65 };
const cells = [{ text: 'Triết học' }];

describe('photoIssues', () => {
  it('đúng ngưỡng 4°, 12 px, 60% chữ dính dòng là đạt; quá thì báo, dính mấy mục báo mấy mục', () => {
    expect(photoIssues(goodPhoto, 60)).toEqual([]);
    expect(photoIssues({ ...goodPhoto, tilt: 4.1 }, 60)).toEqual(['tilted']);
    expect(photoIssues({ ...goodPhoto, letterHeight: 11.5 }, 60)).toEqual(['tinyText']);
    expect(photoIssues({ ...goodPhoto, tilt: 9, letterHeight: 5 }, 60)).toEqual(['tilted', 'tinyText']);
    expect(photoIssues(goodPhoto, 61)).toEqual(['mergedLines']);
    expect(photoIssues({ ...goodPhoto, tilt: 9 }, 90)).toEqual(['tilted', 'mergedLines']);
  });

  it('không có ô chữ nào thì không chê chữ nhỏ, để bước đọc báo không có chữ', () => {
    expect(photoIssues({ ...goodPhoto, letterHeight: null }, 60)).toEqual([]);
  });
});

describe('readingIssue', () => {
  it('ngưỡng 60 / 65 / 65, đúng ngưỡng là đạt', () => {
    expect(readingIssue(goodReading)).toBeNull();
    expect(readingIssue({ ...goodReading, confidence: 59 })).toBe('unclear');
    expect(readingIssue({ ...goodReading, realWords: 64 })).toBe('unclear');
    expect(readingIssue({ ...goodReading, coverage: 64 })).toBe('missingText');
    expect(readingIssue({ ...goodReading, hasText: false })).toBe('noText');
  });
});

describe('photoWarnings', () => {
  it('từ 15% chữ mờ, nền dưới 155 thì cảnh báo', () => {
    expect(photoWarnings(goodPhoto, cells)).toEqual([]);
    expect(photoWarnings({ ...goodPhoto, sharpness: [{ letters: 100, blurred: 15 }] }, cells)).toEqual(['blurry']);
    expect(photoWarnings({ ...goodPhoto, paperLight: 154 }, cells)).toEqual(['dark']);
    expect(photoWarnings({ ...goodPhoto, paperLight: 100, sharpness: [{ letters: 10, blurred: 9 }] }, cells)).toEqual(['blurry', 'dark']);
  });

  it('không tính ô chỉ có dấu, trang dưới 8 chữ, nền không đo được', () => {
    expect(photoWarnings({ ...goodPhoto, sharpness: [{ letters: 100, blurred: 90 }] }, [{ text: '—' }])).toEqual([]);
    expect(photoWarnings({ ...goodPhoto, sharpness: [{ letters: 7, blurred: 7 }] }, cells)).toEqual([]);
    expect(photoWarnings({ ...goodPhoto, paperLight: null }, cells)).toEqual([]);
  });
});
