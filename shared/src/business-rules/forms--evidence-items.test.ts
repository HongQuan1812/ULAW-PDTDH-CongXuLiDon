import { describe, expect, it } from 'vitest';
import { QuestionSchema, type Question } from '../aux-schema/form-types--question-types';
import { FormSectionSchema } from '../aux-schema/form-types--sections';
import type { EvidenceCite, EvidenceFile } from '../aux-schema/forms--answers';
import { plainTextToRichText } from '../aux-schema/rich-text';
import { evidenceAfterChoicesChanged, evidenceAfterRowRemoved, evidenceInUse, evidenceItems, evidenceKeyFrames, evidenceKeySlots, isCiteOf } from './forms--evidence-items';

/** Tùy chọn minh chứng mẫu, có key. */
const evidence = { required: true, hasKeys: true, answerKey: { labels: ['Nhãn'] }, accept: ['pdf'], maxMB: 5 };
/** Bảng học phần: Môn học + Điểm đi đôi, Tín chỉ không có key, Mã trích riêng. */
const table = QuestionSchema.parse({
  id: 'q1',
  type: 'table',
  label: 'Học phần',
  tag: 'hp',
  rowName: 'môn',
  evidence: { ...evidence, answerKey: undefined, extraKeys: [{ kind: 'name', labels: ['Họ tên'] }] },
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
    expect(items.map((item) => item.label)).toEqual(['Họ tên trên giấy', 'Dòng 1 · Mã', 'Dòng 1 · Môn học + Điểm', 'Dòng 2 · Mã', 'Dòng 2 · Môn học + Điểm']);
    expect(items[2]!.parts).toEqual([
      { key: 'hp_mon_hoc_1', label: 'Môn học', kind: 'text', value: 'Triết học', labels: ['Môn học'], isCell: true },
      { key: 'hp_diem_1', label: 'Điểm', kind: 'number', value: '8.4', labels: ['Điểm', 'Mark'], isCell: true },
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

  it('khung chỉ có key thêm: trích một lần, chưa trả lời vẫn có; định danh lấy giá trị ở hồ sơ', () => {
    expect(evidenceItems(table, [], { name: 'Võ Minh Khang', studentId: null })).toEqual([
      { label: 'Họ tên trên giấy', parts: [{ key: 'ho_ten', label: 'Họ tên', kind: 'text', value: 'Võ Minh Khang', labels: ['Họ tên'] }] },
    ]);
  });

  it('gom key: Họ tên chung khung với key tự đặt; gom với cột thì dòng nào cũng phải có', () => {
    const paper = { kind: 'custom', id: 'c-1', label: 'Loại giấy tờ', labels: ['Bảng điểm', 'Phiếu điểm'], group: 2 };
    const withExtra = (nameGroup: number) => QuestionSchema.parse({ ...table, evidence: { ...evidence, extraKeys: [{ kind: 'name', labels: ['Họ tên'], group: nameGroup }, paper] } });
    expect(evidenceItems(withExtra(2), [ROWS[0]!]).map((item) => item.label)).toEqual(['Họ tên + Loại giấy tờ trên giấy', 'Dòng 1 · Mã', 'Dòng 1 · Môn học + Điểm']);
    expect(evidenceItems(withExtra(2), [])[0]!.parts[1]).toEqual({ key: 'them-c-1', label: 'Loại giấy tờ', kind: 'text', value: 'Bảng điểm hoặc Phiếu điểm', labels: [], anyOf: paper.labels });
    expect(keysOf(withExtra(1), ROWS)).toEqual([['them-c-1'], ['hp_ma_1'], ['hp_mon_hoc_1', 'hp_diem_1', 'ho_ten'], ['hp_ma_2'], ['hp_mon_hoc_2', 'hp_diem_2', 'ho_ten']]);
    const choices = questionOf({ type: 'check', options: ['A', 'B'], evidence: { ...evidence, answerKey: { labels: ['Nhãn'], group: 1 }, extraKeys: [{ kind: 'name', labels: ['Họ tên'], group: 1 }] } });
    expect(evidenceItems(choices, ['B']).map((item) => item.label)).toEqual(['B + Họ tên']);
  });

  it('mọi key chọn được, kể cả chưa chọn; khung chỉ gồm key đã chọn', () => {
    const slots = evidenceKeySlots(table as Parameters<typeof evidenceKeySlots>[0]);
    expect(slots.map(({ id, key }) => [id, Boolean(key)])).toEqual([['column-0', true], ['column-1', true], ['column-2', false], ['column-3', true], ['name', true], ['studentId', false]]);
    expect(evidenceKeyFrames(slots).map((frame) => frame.map(({ id }) => id))).toEqual([['column-0'], ['column-1', 'column-3'], ['name']]);
  });

  it('isCiteOf: cùng bộ key, không xét thứ tự; thiếu key của nhóm thì không phải', () => {
    const item = evidenceItems(table, ROWS)[2]!;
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
