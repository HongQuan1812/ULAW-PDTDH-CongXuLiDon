import { describe, expect, it } from 'vitest';
import { revertToDraftBlock } from './form-types--revert-draft';

describe('revertToDraftBlock', () => {
  const versions = [
    { version: 1, status: 'closed' as const },
    { version: 2, status: 'open' as const },
  ];

  it('phiên bản mới nhất, đang mở hoặc đã đóng, chưa có đơn thì đưa về Nháp được', () => {
    expect(revertToDraftBlock(versions, 2, [1])).toBeNull();
    expect(revertToDraftBlock([{ version: 1, status: 'closed' }], 1, [])).toBeNull();
  });

  it('đã có đơn nộp theo phiên bản thì không được', () => {
    expect(revertToDraftBlock(versions, 2, [2])).toBe('hasForms');
  });

  it('không phải phiên bản mới nhất thì không được (kể cả khi đang có bản Nháp mới hơn)', () => {
    expect(revertToDraftBlock(versions, 1, [])).toBe('notLatest');
    expect(revertToDraftBlock([{ version: 1, status: 'open' }, { version: 2, status: 'draft' }], 1, [])).toBe('notLatest');
  });

  it('còn là Nháp hoặc không có phiên bản thì không có gì để đưa về', () => {
    expect(revertToDraftBlock([{ version: 1, status: 'draft' }], 1, [])).toBe('alreadyDraft');
    expect(revertToDraftBlock(versions, 9, [])).toBe('alreadyDraft');
  });
});
