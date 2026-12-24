import { describe, expect, it } from 'vitest';
import { splitPdfPages } from './pdf-pages';

describe('splitPdfPages', () => {
  it('mỗi dấu ngắt trang là hết một trang; trang không có lớp chữ thành rỗng', () => {
    expect(splitPdfPages('Trang một\n\fTrang hai\n\f\f')).toEqual(['Trang một\n', 'Trang hai\n', '']);
  });

  it('một trang không có dấu ngắt', () => {
    expect(splitPdfPages('Chỉ một trang')).toEqual(['Chỉ một trang']);
  });
});
