/* Test gom nhóm nhãn và xếp nhóm gợi ý. */
import { describe, expect, it } from 'vitest';
import { BUILT_IN_LABELS, TITLE_LABEL } from '@ulaw/shared';
import { groupLabels, rankGroups } from './label-groups';

/** Các nhóm, chỉ lấy chữ hiện ra, xếp theo bảng chữ cái cho dễ so. */
const namesOf = (keyLabels: string[][]) => groupLabels(keyLabels).map((group) => group.map(({ label }) => label).sort());

describe('BUILT_IN_LABELS', () => {
  it('không nhãn nào nằm ở hai nhóm (sẽ gom nhầm hai nghĩa), không nhãn nào ghi hai lần', () => {
    const groups = groupLabels(BUILT_IN_LABELS);
    expect(groups).toHaveLength(BUILT_IN_LABELS.length);
    expect(groups.flat()).toHaveLength(BUILT_IN_LABELS.flat().length);
  });
});

describe('groupLabels', () => {
  it('mỗi key một nhóm; chung một nhãn (không xét hoa thường, dấu) thì gom', () => {
    expect(namesOf([['Điểm', 'Điểm hệ 10'], ['Môn học'], ['ĐIỂM', 'Mark']])).toEqual([['Môn học'], ['Mark', 'Điểm', 'Điểm hệ 10']]);
  });

  it('key chung nhãn với hai nhóm thì hai nhóm thành một; bỏ nhãn nhầm thì tách lại', () => {
    const [grade, course] = [['Điểm', 'Mark'], ['Môn học', 'Học phần']];
    expect(namesOf([grade, course, ['Điểm', 'Môn học']])).toHaveLength(1);
    expect(namesOf([grade, course, ['Điểm']])).toHaveLength(2);
  });

  it('chỉ giống một phần thì không gom', () => {
    expect(namesOf([['Điểm'], ['Điểm rèn luyện']])).toHaveLength(2);
  });

  it('#tiêu đề không phải nhãn cùng nghĩa: không gom, không nằm trong nhóm', () => {
    expect(namesOf([['Số QĐ', TITLE_LABEL], ['Tên giấy', TITLE_LABEL], [TITLE_LABEL]])).toEqual([['Số QĐ'], ['Tên giấy']]);
  });

  it('cách viết được nhiều key dùng nhất thì hiện ra', () => {
    expect(groupLabels([['ĐIỂM'], ['Điểm'], ['Điểm']])).toEqual([[{ label: 'Điểm', normalized: 'diem', useCount: 3 }]]);
  });
});

describe('rankGroups', () => {
  const groups = groupLabels([['Điểm', 'Mark', 'Grade'], ['Mark', 'GPA'], ['Điểm rèn luyện'], ['Môn học']]);
  const closeness = new Map([['diem', 1], ['diem ren luyen', 0.6]]);

  it('nhóm của nhãn giống nhất trước, đủ cả nhóm; nhóm không giống thì không ra', () => {
    expect(rankGroups(groups, closeness, [], 30)).toEqual([['Điểm', 'Mark', 'Grade', 'GPA'], ['Điểm rèn luyện']]);
  });

  it('nhãn key đã có vẫn nằm trong nhóm; nhóm key đã có đủ thì bỏ', () => {
    expect(rankGroups(groups, closeness, ['điểm', 'ĐIỂM RÈN LUYỆN'], 30)).toEqual([['Điểm', 'Mark', 'Grade', 'GPA']]);
  });

  it('đủ số nhãn thì không lấy thêm nhóm, nhưng không cắt ngang nhóm', () => {
    expect(rankGroups(groups, closeness, [], 2)).toEqual([['Điểm', 'Mark', 'Grade', 'GPA']]);
  });
});
