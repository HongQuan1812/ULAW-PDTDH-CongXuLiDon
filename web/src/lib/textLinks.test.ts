import { describe, expect, it } from 'vitest';
import { findTextLinks } from './textLinks';

describe('findTextLinks', () => {
  it('tìm đường dẫn giữa chữ', () => {
    expect(findTextLinks('Xem https://drive.google.com/drive/folders/1brQ_ab nhé')).toEqual([
      { start: 4, end: 50, url: 'https://drive.google.com/drive/folders/1brQ_ab' },
    ]);
  });

  it('bỏ dấu câu cuối, giữ ngoặc của đường dẫn', () => {
    expect(findTextLinks('(https://a.vn/x).').map((link) => link.url)).toEqual(['https://a.vn/x']);
    expect(findTextLinks('https://vi.wikipedia.org/wiki/A_(B)').map((link) => link.url)).toEqual(['https://vi.wikipedia.org/wiki/A_(B)']);
  });

  it('nhiều đường dẫn, không có đường dẫn', () => {
    expect(findTextLinks('http://a.vn, https://b.vn').map((link) => link.url)).toEqual(['http://a.vn', 'https://b.vn']);
    expect(findTextLinks('không có link, https://')).toEqual([]);
  });
});
