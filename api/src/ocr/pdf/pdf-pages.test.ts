import { describe, expect, it } from 'vitest';
import { imageAreas, splitPdfPages } from './pdf-pages';

describe('splitPdfPages', () => {
  it('mỗi dấu ngắt trang là hết một trang; trang không có lớp chữ thành rỗng', () => {
    expect(splitPdfPages('Trang một\n\fTrang hai\n\f\f')).toEqual(['Trang một\n', 'Trang hai\n', '']);
  });

  it('một trang không có dấu ngắt', () => {
    expect(splitPdfPages('Chỉ một trang')).toEqual(['Chỉ một trang']);
  });
});

describe('imageAreas', () => {
  it('cộng diện tích các ảnh của từng trang, bỏ lớp trong suốt và ảnh không rõ cỡ', () => {
    const listing = `page   num  type   width height color comp bpc  enc interp  object ID x-ppi y-ppi size ratio
--------------------------------------------------------------------------------------------
   1     0 image    1200   600  rgb     3   8  jpeg   no         8  0   300   300 41.5K 2.9%
   1     1 smask    1200   600  gray    1   8  image  no         8  0   300   300 1041B 0.1%
   1     2 image     300   300  rgb     3   8  jpeg   no         9  0   300   150 41.5K 2.9%
   3     3 image     300   300  rgb     3   8  jpeg   no        10  0     0     0 41.5K 2.9%
   3     4 stencil   100   200  -       1   1  ccitt  no        11  0   100   100 1.5K  2.9%
`;
    expect([...imageAreas(listing)]).toEqual([[1, 10], [3, 2]]);
  });
});
