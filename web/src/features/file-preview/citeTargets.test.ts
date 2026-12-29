import { describe, expect, it } from 'vitest';
import type { AnswerValue, EvidenceFile, FileRef, Question, QuestionOf } from '@ulaw/shared';
import { evidenceCiting, fileCheckCiting, type CiteInputField, type PlacedCite } from './citeTargets';

const BOX = { kind: 'box', page: 1, box: [10, 10, 20, 5], turn: 0 } as const;
/** Đoạn vừa trích trên tệp thứ fileIndex: một hàng gồm các box trong bảng [nhãn, giá trị]. */
const placed = (fileIndex: number, typedTexts: string[], ...cells: [string, string][]): PlacedCite => ({
  fileIndex,
  place: { ...BOX, box: [...BOX.box] },
  machineText: cells.map(([, value]) => value).join(' ___ '),
  cells: cells.map(([label, value]) => ({ row: 0, value, labels: [label], inTable: true })),
  typedTexts,
});

/** Bảng môn học: tên môn và điểm trích chung một khung, kèm họ tên trên giấy. */
const TABLE = {
  id: 'mon',
  type: 'table',
  label: 'Môn',
  required: true,
  rowName: 'môn',
  evidence: { hasKeys: true, extraKeys: [{ kind: 'name', labels: ['Họ tên'] }], accept: ['jpg'], maxMB: 5 },
  columns: [
    { label: 'Môn học', type: 'text', evidence: { labels: ['Môn học'], group: 1 } },
    { label: 'Điểm', type: 'number', evidence: { labels: ['Điểm'], group: 1 } },
  ],
} as unknown as Question;
const APPLICANT = { name: 'Nguyễn Văn An', studentId: null };
const FILES: EvidenceFile[] = ['a', 'b'].map((id) => ({ id, name: `${id}.jpg`, sizeBytes: 1 }));

describe('evidenceCiting', () => {
  /** Ghi một đoạn trích, trả các tệp mới. */
  const change = (files: EvidenceFile[], targetIndex: number, cite: PlacedCite | null): EvidenceFile[] => {
    let nextFiles = files;
    const citing = evidenceCiting(TABLE, [['Tin học', 7]], files, APPLICANT, (changed) => (nextFiles = changed));
    citing.onCiteChange!(citing.targets[targetIndex]!.id, cite);
    return nextFiles;
  };
  const targetsOf = (files: EvidenceFile[]) => evidenceCiting(TABLE, [['Tin học', 7]], files, APPLICANT).targets;

  it('định danh một lần dù nhiều tệp, rồi từng dòng; ghi rõ khung phải chứa gì', () => {
    const targets = targetsOf(FILES);
    expect(targets.map(({ label }) => label)).toEqual(['Họ tên trên giấy', 'Dòng 1 · Môn học + Điểm']);
    expect(targets[1]!.parts).toMatchObject([{ name: 'Môn học', source: 'Nhập tay', text: 'Tin học', isTyped: false }, { name: 'Điểm', source: 'Nhập tay', text: '7', isTyped: false }]);
  });

  it('lưu đoạn trích: ra kết quả từng ô; trích lại ở tệp khác thì đoạn cũ mất', () => {
    const first = change(FILES, 1, placed(0, [], ['Môn học', 'Tin học'], ['Điểm', '9.5']));
    const target = targetsOf(first)[1]!;
    expect(target.readingOf(target.found!).parts.map(({ match }) => match)).toEqual(['match', 'mismatch']);
    const second = change(first, 1, placed(1, [], ['Môn học', 'Tin học'], ['Điểm', '7.0']));
    expect(second.map((file) => file.cites?.length ?? 0)).toEqual([0, 1]);
  });

  it('xoá đoạn trích họ tên thì đoạn trích của câu trả lời còn nguyên', () => {
    const both = change(change(FILES, 0, placed(0, [], ['Họ tên', 'Nguyễn Văn An'])), 1, placed(1, [], ['Môn học', 'Tin học'], ['Điểm', '7.0']));
    expect(both.map((file) => file.cites?.length ?? 0)).toEqual([1, 1]);
    expect(change(both, 0, null).map((file) => file.cites?.length ?? 0)).toEqual([0, 1]);
  });
});

it('minh chứng có key người soạn thêm gom chung với câu trả lời: chỉ key đó phải nhập, lưu theo key, so như mọi key', () => {
  const question = {
    id: 'd', type: 'number', label: 'Điểm', tag: 'diem',
    evidence: { hasKeys: true, answerKey: { labels: ['Điểm'], group: 1 }, extraKeys: [{ kind: 'custom', id: 'qd', label: 'Số quyết định', labels: ['Số'], group: 1 }], accept: ['jpg'], maxMB: 5 },
  } as unknown as Question;
  let files = FILES;
  const target = () => evidenceCiting(question, 7, files, APPLICANT, (changed) => (files = changed)).targets[0]!;
  const cite = placed(0, ['13/QĐ'], ['Điểm', '7.0'], ['Số', '12/QĐ']);
  expect(target().parts.map(({ input }) => input?.kind)).toEqual(['answer', 'typed']);
  expect(target().suggest!(cite)).toEqual(['12/QĐ']);
  evidenceCiting(question, 7, files, APPLICANT, (changed) => (files = changed)).onCiteChange!(target().id, cite);
  expect(files[0]!.cites![0]!.typedTexts).toEqual({ 'them-qd': '13/QĐ' });
  expect(target().found!.typedTexts).toEqual(['13/QĐ']);
  expect(target().parts.map(({ text }) => text)).toEqual(['7', '13/QĐ']);
  expect(target().readingOf(target().found!).parts.map(({ match }) => match)).toEqual(['match', 'mismatch']);
});

describe('sửa Nhập tay trong trình xem', () => {
  const evidence = { hasKeys: true, answerKey: { labels: ['Nhãn'] }, accept: ['jpg'], maxMB: 5 };
  const questionOf = (question: object) => ({ id: 'q', label: 'Câu', tag: 'cau', required: true, evidence, ...question }) as unknown as Question;
  /** Phần trích giữ câu trả lời, các tệp mới nhất như trên trang. */
  const pageOf = (question: Question, answer: AnswerValue) => {
    const page = { answer, files: FILES };
    const citing = () =>
      evidenceCiting(question, page.answer, page.files, APPLICANT, (files, nextAnswer) => {
        page.files = files;
        if (nextAnswer !== undefined) page.answer = nextAnswer;
      });
    return { page, citing };
  };
  /** Ô của câu trả lời; không phải thì báo lỗi. */
  const answerField = (input: CiteInputField | null | undefined) => {
    if (input?.kind !== 'answer') throw new Error('không phải ô của câu trả lời');
    return input;
  };

  it('ô cùng loại với câu trả lời; Chọn một, Chọn nhiều là ô chọn; hồ sơ không có ô', () => {
    const typeOf = (question: object, answer: AnswerValue) => answerField(pageOf(questionOf(question), answer).citing().targets[0]!.parts[0]!.input).question.type;
    expect(typeOf({ type: 'text' }, 'a')).toBe('text');
    expect(typeOf({ type: 'number' }, 7)).toBe('number');
    expect(typeOf({ type: 'date' }, '2003-05-07')).toBe('date');
    expect(typeOf({ type: 'para' }, 'a')).toBe('para');
    expect(['radio', 'select'].map((type) => typeOf({ type, options: ['A', 'B'] }, 'A'))).toEqual(['select', 'select']);
    expect(typeOf({ type: 'check', options: ['A', 'B'] }, ['A'])).toBe('select');
    const [name, row] = pageOf(TABLE, [['Tin học', 7]]).citing().targets;
    expect(name!.parts[0]!.input).toBeNull();
    expect(row!.parts.map(({ input }) => answerField(input).question.type)).toEqual(['text', 'number']);
  });

  it('bảng: sửa đúng ô của dòng, nhãn đổi ngay theo ô đang sửa, lưu thì câu trả lời đổi theo', () => {
    const { page, citing } = pageOf(TABLE, [['Toán', 5], ['Tin học', 7]]);
    const target = citing().targets[2]!;
    const answer = answerField(target.parts[1]!.input).answerWith(9.5);
    const cite = placed(0, [], ['Môn học', 'Tin học'], ['Điểm', '9.5']);
    expect(target.readingOf(cite).parts.map(({ match }) => match)).toEqual(['match', 'mismatch']);
    expect(target.readingOf({ ...cite, answer }).parts.map(({ match }) => match)).toEqual(['match', 'match']);
    citing().onCiteChange!(target.id, cite, answer);
    expect(page.answer).toEqual([['Toán', 5], ['Tin học', 9.5]]);
    expect(citing().targets[2]!.found).not.toBeNull();
  });

  it('xoá trắng ô: mục vẫn còn, giá trị trống', () => {
    const [target] = pageOf(questionOf({ type: 'text' }), 'a').citing().targets;
    expect(target!.partsWith({ answer: '', typedTexts: [] })).toMatchObject([{ name: 'Câu', text: '' }]);
  });

  it('Chọn nhiều: không chọn trùng; đổi lựa chọn thì đoạn trích theo lựa chọn mới, đoạn của lựa chọn khác còn nguyên, xếp như danh sách', () => {
    const { page, citing } = pageOf(questionOf({ type: 'check', options: ['A', 'B', 'C'] }), ['A', 'B']);
    citing().onCiteChange!('A', placed(0, [], ['Nhãn', 'A']));
    citing().onCiteChange!('B', placed(1, [], ['Nhãn', 'B']));
    const input = answerField(citing().targets[0]!.parts[0]!.input);
    expect((input.question as unknown as { options: string[] }).options).toEqual(['A', 'C']);
    citing().onCiteChange!('A', placed(0, [], ['Nhãn', 'C']), input.answerWith('C'));
    expect(page.answer).toEqual(['B', 'C']);
    expect(citing().targets.map(({ id, found }) => [id, found!.machineText])).toEqual([['B', 'B'], ['C', 'C']]);
  });
});

describe('fileCheckCiting', () => {
  /** Câu Tải tệp có các key này. */
  const questionWith = (checks: QuestionOf<'file'>['checks']) => ({ id: 'q', type: 'file', label: 'CCCD', required: true, accept: ['jpg'], maxMB: 5, checks }) as QuestionOf<'file'>;

  it('lưu chữ người nộp ghi kèm các box, so cùng luật', () => {
    let files: FileRef[] = [{ id: 'a', name: 'cccd.jpg', sizeBytes: 1 }];
    const question = questionWith([{ id: 'so', label: 'Số CCCD' }]);
    fileCheckCiting(question, files, (changed) => (files = changed)).onCiteChange!('so', placed(0, ['079'], ['Số CCCD', '079']));
    expect(files[0]!.cites![0]).toMatchObject({ checkId: 'so', typedText: '079', cells: [{ value: '079' }] });
    const [target] = fileCheckCiting(question, files).targets;
    expect(target!.readingOf(target!.found!).parts.map(({ match }) => match)).toEqual(['match']);
  });

  it('key gom chung: một mục, mỗi key một chữ, một kết quả; xoá thì mất cả khung', () => {
    let files: FileRef[] = [{ id: 'a', name: 'cccd.jpg', sizeBytes: 1 }];
    const question = questionWith([
      { id: 'ten', label: 'Họ tên', group: 1 },
      { id: 'so', label: 'Số CCCD', labels: ['Số'], group: 1 },
    ]);
    const citing = () => fileCheckCiting(question, files, (changed) => (files = changed));
    const cite = placed(0, ['Nguyễn Văn An', '078'], ['Họ tên', 'Nguyễn Văn An'], ['Số', '079']);
    expect(citing().targets).toHaveLength(1);
    expect(citing().targets[0]!.suggest!(cite)).toEqual(['Nguyễn Văn An', '079']);
    citing().onCiteChange!('ten+so', cite);
    expect(files[0]!.cites!.map(({ checkId, typedText }) => [checkId, typedText])).toEqual([['ten', 'Nguyễn Văn An'], ['so', '078']]);
    const [target] = citing().targets;
    expect(target!.readingOf(target!.found!).parts.map(({ match }) => match)).toEqual(['match', 'mismatch']);
    citing().onCiteChange!('ten+so', null);
    expect(files[0]).not.toHaveProperty('cites');
  });
});
