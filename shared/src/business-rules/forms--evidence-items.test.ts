import { describe, expect, it } from 'vitest';
import { QuestionSchema, type Question } from '../aux-schema/form-types--question-types';
import { FormSectionSchema } from '../aux-schema/form-types--sections';
import type { EvidenceCite, EvidenceFile } from '../aux-schema/forms--answers';
import { plainTextToRichText } from '../aux-schema/rich-text';
import { evidenceAfterChoicesChanged, evidenceAfterRowRemoved, evidenceInUse, evidenceItems, identityItems, isCiteOf } from './forms--evidence-items';

/** Tùy chọn minh chứng mẫu, có key. */
const evidence = { required: true, hasKeys: true, labels: ['Nhãn'], accept: ['pdf'], maxMB: 5 };
/** Bảng học phần: Môn học + Điểm đi đôi, Tín chỉ không có key, Mã trích riêng. */
const table = QuestionSchema.parse({
  id: 'q1',
  type: 'table',
  label: 'Học phần',
  tag: 'hp',
  rowName: 'môn',
  evidence: { ...evidence, identities: [{ kind: 'name', labels: ['Họ tên'] }] },
  columns: [
    { label: 'Mã', type: 'text', evidence: { labels: ['Mã'] } },
    { label: 'Môn học', type: 'text', evidence: { labels: ['Môn học'], group: 1 } },
    { label: 'Tín chỉ', type: 'number' },
    { label: 'Điểm', type: 'number', evidence: { labels: ['Điểm', 'Mark'], group: 1 } },
  ],
});
const ROWS = [
  ['T1', 'Triết học', 3, 8.4],
  ['T2', 'Tin học', 2, 7],
];
/** Câu hỏi một câu trả lời. */
const questionOf = (raw: object): Question => QuestionSchema.parse({ id: 'q', label: 'Câu hỏi', tag: 'cau', evidence, ...raw });
/** Các key của câu trả lời, mỗi mục một mảng. */
const keysOf = (question: Question, answer: Parameters<typeof evidenceItems>[1]) => evidenceItems(question, answer).map((item) => item.parts.map((part) => part.key));
/** Tệp có một đoạn trích cho mỗi bộ key; page để nhận ra đoạn trích sau khi đổi key. */
const fileWith = (...keyLists: string[][]): EvidenceFile => ({
  id: 'f1',
  name: 'a.pdf',
  sizeBytes: 1,
  cites: keyLists.map((keys, index): EvidenceCite => ({ kind: 'box', keys, page: index + 1, box: [1, 1, 10, 5], turn: 0, machineText: 'x' })),
});
/** Key và trang của các đoạn trích. */
const citesOf = (files: EvidenceFile[]) => files.flatMap((file) => (file.cites ?? []).map((cite) => [cite.page, ...cite.keys]));

describe('evidenceItems', () => {
  it('bảng: mỗi dòng một bộ mục, chỉ cột có key, cột cùng nhóm chung một mục', () => {
    const items = evidenceItems(table, ROWS);
    expect(items.map((item) => item.label)).toEqual(['Dòng 1 · Mã', 'Dòng 1 · Môn học + Điểm', 'Dòng 2 · Mã', 'Dòng 2 · Môn học + Điểm']);
    expect(items[1]!.parts).toEqual([
      { key: 'hp_mon_hoc_1', label: 'Môn học', kind: 'text', value: 'Triết học', labels: ['Môn học'] },
      { key: 'hp_diem_1', label: 'Điểm', kind: 'number', value: '8.4', labels: ['Điểm', 'Mark'] },
    ]);
  });

  it('câu một câu trả lời, câu chọn nhiều, đoạn văn', () => {
    expect(evidenceItems(questionOf({ type: 'date' }), '2026-05-06')[0]!.parts[0]).toEqual({ key: 'cau', label: 'Câu hỏi', kind: 'date', value: '2026-05-06', labels: ['Nhãn'] });
    expect(keysOf(questionOf({ type: 'check', options: ['A', 'B', 'C'] }), ['A', 'C'])).toEqual([['cau_1'], ['cau_2']]);
    expect(evidenceItems(questionOf({ type: 'para' }), plainTextToRichText('Khen thưởng'))[0]!.parts[0]!.value).toBe('Khen thưởng');
  });

  it('không bật minh chứng, không key, hoặc chưa trả lời thì không có mục nào', () => {
    expect(evidenceItems(questionOf({ type: 'text', evidence: undefined }), 'x')).toEqual([]);
    expect(evidenceItems(questionOf({ type: 'text', evidence: { ...evidence, hasKeys: false } }), 'x')).toEqual([]);
    expect(evidenceItems(questionOf({ type: 'text' }), '  ')).toEqual([]);
    expect(evidenceItems(questionOf({ type: 'number' }), null)).toEqual([]);
    expect(evidenceItems(questionOf({ type: 'number' }), 0)).toHaveLength(1);
    expect(evidenceItems(questionOf({ type: 'para' }), plainTextToRichText(' '))).toEqual([]);
  });

  it('định danh lấy giá trị ở hồ sơ của đơn', () => {
    expect(identityItems(table, { name: 'Võ Minh Khang', studentId: null })).toEqual([
      { label: 'Họ tên trên giấy', parts: [{ key: 'ho_ten', label: 'Họ tên', kind: 'text', value: 'Võ Minh Khang', labels: ['Họ tên'] }] },
    ]);
  });

  it('isCiteOf: cùng bộ key, không xét thứ tự; thiếu key của nhóm thì không phải', () => {
    const item = evidenceItems(table, ROWS)[1]!;
    expect(isCiteOf({ keys: ['hp_diem_1', 'hp_mon_hoc_1'] }, item)).toBe(true);
    expect(isCiteOf({ keys: ['hp_diem_1'] }, item)).toBe(false);
    expect(isCiteOf({ keys: ['hp_diem_1', 'hp_mon_hoc_2'] }, item)).toBe(false);
  });
});

describe('giữ đúng đoạn trích', () => {
  it('xóa dòng: bỏ đoạn trích của dòng, dồn số các dòng dưới, giữ định danh', () => {
    const files = [fileWith(['ho_ten'], ['hp_mon_hoc_1', 'hp_diem_1'], ['hp_mon_hoc_2', 'hp_diem_2'], ['hp_mon_hoc_10', 'hp_diem_10'])];
    expect(citesOf(evidenceAfterRowRemoved(files, 0))).toEqual([
      [1, 'ho_ten'],
      [3, 'hp_mon_hoc_1', 'hp_diem_1'],
      [4, 'hp_mon_hoc_9', 'hp_diem_9'],
    ]);
    expect(citesOf(evidenceAfterRowRemoved(files, 1)).map(([page]) => page)).toEqual([1, 2, 4]);
  });

  it('tick thêm ở giữa, bỏ tick: đoạn trích đi theo lựa chọn của nó', () => {
    const files = [fileWith(['cau_1'], ['cau_2'])];
    expect(citesOf(evidenceAfterChoicesChanged(files, ['A', 'C'], ['A', 'B', 'C']))).toEqual([[1, 'cau_1'], [2, 'cau_3']]);
    expect(citesOf(evidenceAfterChoicesChanged(files, ['A', 'C'], ['C']))).toEqual([[2, 'cau_1']]);
  });

  it('minh chứng đem gửi: bỏ câu để trống, câu không bật, câu không có tệp', () => {
    const sections = [FormSectionSchema.parse({ id: 's', title: 'P', questions: [table, questionOf({ type: 'text' }), questionOf({ id: 'tat', type: 'text', evidence: undefined }), questionOf({ id: 'khong-tep', type: 'text' })] })];
    const files = [fileWith()];
    expect(Object.keys(evidenceInUse(sections, { q1: ROWS, q: '', tat: 'x', 'khong-tep': 'x' }, { q1: files, q: files, tat: files, 'khong-tep': [], la: files }))).toEqual(['q1']);
  });
});
