import { describe, expect, it } from 'vitest';
import { EMPTY_RICH_TEXT_DOC, FormSectionSchema, type EvidenceFile, type FormAnswers, type QuestionOf } from '@ulaw/shared';
import { contentChanged, contentWithAnswer, initialAnswers, sumColumn, tableTotalText } from './formAnswers';

/* Một phần có đủ các kiểu câu trả lời trống. */
const SECTION = FormSectionSchema.parse({
  id: 's',
  title: 'Phần thử',
  questions: [
    { id: 'thong-bao', type: 'info', content: EMPTY_RICH_TEXT_DOC },
    { id: 'ten', type: 'text', label: 'Tên' },
    { id: 'so', type: 'number', label: 'Số' },
    { id: 'chon', type: 'check', label: 'Chọn', options: ['A'] },
    { id: 'tep', type: 'file', label: 'Tệp', accept: ['pdf'], maxMB: 1 },
    {
      id: 'mon',
      type: 'table',
      label: 'Môn',
      required: true,
      rowName: 'môn',
      columns: [
        { label: 'Tên môn', type: 'text' },
        { label: 'Số tín chỉ', type: 'number', sum: true, sumLabel: 'tín chỉ' },
      ],
    },
    { id: 'bang-phu', type: 'table', label: 'Bảng phụ', rowName: 'dòng', columns: [{ label: 'Ghi chú', type: 'text' }] },
  ],
});
const TABLE = SECTION.questions[5] as QuestionOf<'table'>;

describe('initialAnswers', () => {
  it('mỗi câu một câu trả lời trống, bỏ khối thông báo; bảng chưa có dòng nào, kể cả bảng bắt buộc', () => {
    expect(initialAnswers([SECTION])).toEqual({
      ten: '',
      so: null,
      chon: [],
      tep: [],
      mon: [],
      'bang-phu': [],
    });
  });
});

describe('dòng tổng của bảng', () => {
  it('cộng cột số, ô trống tính là 0', () => {
    const rows = [
      ['Triết học', 3],
      ['Kinh tế chính trị', null],
      ['Luật Hiến pháp', 2],
    ];
    expect(sumColumn(rows, 1)).toBe(5);
    expect(tableTotalText(TABLE, rows)).toBe('3 môn · tổng 5 tín chỉ');
    expect(tableTotalText(TABLE, [])).toBe('0 môn · tổng 0 tín chỉ');
  });
});

/** Tệp minh chứng có một đoạn trích cho mỗi key. */
const evidenceFile = (...keys: string[]): EvidenceFile => ({
  id: 'f',
  name: 'bang-diem.jpg',
  sizeBytes: 1,
  cites: keys.map((key) => ({ kind: 'box', keys: [key], page: 1, box: [0, 0, 10, 10], turn: 0, machineText: key })),
});
const keysOf = (files: readonly EvidenceFile[] | undefined) => files![0]!.cites!.map((cite) => cite.keys[0]);

describe('contentWithAnswer', () => {
  it('xóa dòng 1 của bảng: đoạn trích dòng 1 mất, dòng 2 thành dòng 1', () => {
    const content = { answers: { mon: [['A', 1], ['B', 2]] }, evidence: { mon: [evidenceFile('mon_ten_1', 'mon_ten_2')] } };
    const next = contentWithAnswer(content, TABLE, 'mon', [['B', 2]], 0);
    expect(next.answers.mon).toEqual([['B', 2]]);
    expect(keysOf(next.evidence.mon)).toEqual(['mon_ten_1']);
    expect(next.evidence.mon![0]!.cites![0]!.machineText).toBe('mon_ten_2');
  });

  it('sửa chữ trong bảng thì đoạn trích giữ nguyên; bỏ lựa chọn thì đoạn trích của nó mất', () => {
    const evidence = { mon: [evidenceFile('mon_ten_1')], chon: [evidenceFile('chon_1', 'chon_2')] };
    const content = { answers: { mon: [['A', 1]], chon: ['A', 'B'] }, evidence };
    expect(contentWithAnswer(content, TABLE, 'mon', [['C', 1]]).evidence).toBe(evidence);
    const next = contentWithAnswer(content, SECTION.questions[3], 'chon', ['B']);
    expect(next.evidence.chon![0]!.cites!.map((cite) => cite.machineText)).toEqual(['chon_2']);
  });
});

describe('contentChanged', () => {
  const saved = { answers: { ten: 'An', so: 3, 'thong-bao-cu': 'giữ' }, evidence: {} };
  const changed = (answers: FormAnswers) => contentChanged([SECTION], saved, { answers, evidence: {} });

  it('câu trả lời như đã lưu: không đổi; câu hỏi không còn trong loại đơn không tính', () => {
    expect(changed({ ...saved.answers })).toBe(false);
    expect(changed({ ten: 'An', so: 3 })).toBe(false);
  });

  it('sửa một câu: có đổi', () => {
    expect(changed({ ...saved.answers, so: 4 })).toBe(true);
  });

  it('thêm tệp minh chứng: có đổi', () => {
    const section = { ...SECTION, questions: [{ ...TABLE, evidence: { required: true, hasKeys: false, accept: ['pdf'], maxMB: 1 } }] };
    const content = { answers: {}, evidence: {} };
    expect(contentChanged([section], content, { answers: {}, evidence: { mon: [] } })).toBe(false);
    expect(contentChanged([section], content, { answers: {}, evidence: { mon: [evidenceFile()] } })).toBe(true);
  });
});
