import { describe, expect, test } from 'vitest';
import type { FormTypeStatus } from '../aux-schema/form-types--statuses';
import { mainVersionOf } from './form-types--stats';

/** Các phiên bản 1, 2, 3… theo trạng thái cho sẵn. */
const versionsOf = (...statuses: FormTypeStatus[]) => statuses.map((status, index) => ({ version: index + 1, status }));

describe('phiên bản chính của loại đơn', () => {
  test('có phiên bản đang mở thì lấy phiên bản đó, dù phiên bản mới nhất đã đóng hay còn nháp', () => {
    expect(mainVersionOf(versionsOf('closed', 'open', 'closed'))).toEqual({ version: 2, status: 'open' });
    expect(mainVersionOf(versionsOf('open', 'draft'))).toEqual({ version: 1, status: 'open' });
  });

  test('không phiên bản nào đang mở thì lấy phiên bản mới nhất, danh sách xếp chiều nào cũng vậy', () => {
    expect(mainVersionOf(versionsOf('closed', 'draft'))).toEqual({ version: 2, status: 'draft' });
    expect(mainVersionOf(versionsOf('closed', 'closed').reverse())).toEqual({ version: 2, status: 'closed' });
    expect(mainVersionOf(versionsOf('closed'))).toEqual({ version: 1, status: 'closed' });
  });
});
