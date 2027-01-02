import { describe, expect, it } from 'vitest';
import { EMPTY_RICH_TEXT_DOC, QuestionSchema, evidenceKeyFrames, evidenceKeySlots, mainKeyOf, type EvidenceQuestion, type EvidenceSettings, type Question, type QuestionOf } from '@ulaw/shared';
import {
  addEvidenceKey,
  addEvidenceLabels,
  changeQuestionType,
  chooseEvidenceKey,
  cleanPrefix,
  copyFormTypeDraft,
  duplicateQuestion,
  evidenceLabelsAfterRename,
  insertEmptyOption,
  moveItem,
  moveQuestion,
  newFormTypeDraft,
  newQuestion,
  optionLimitList,
  optionLimitsOf,
  parseOptionLimit,
  pasteOptions,
  tickEvidenceLabels,
  removeTableColumn,
  renameColumn,
  renameEvidenceKey,
  renameQuestion,
  setEvidenceHasKeys,
  setEvidenceKey,
  setKeysTogether,
  setMainKey,
  setNeedsEvidence,
} from './formTypeDraft';

describe('bản soạn loại đơn', () => {
  it('loại đơn mới: Nháp, một phần, một câu hỏi trống', () => {
    const draft = newFormTypeDraft();
    expect(draft.status).toBe('draft');
    expect(draft.sections).toHaveLength(1);
    expect(draft.sections[0]!.questions).toHaveLength(1);
  });

  it('đổi loại câu hỏi: giữ id, nội dung; thêm cài đặt mặc định hợp lệ theo schema', () => {
    const question = { ...newQuestion(), label: 'Lí do', required: true };
    (['radio', 'check', 'select', 'file', 'table', 'para'] as const).forEach((type) => {
      const changed = changeQuestionType(question, type);
      expect(changed).toMatchObject({ id: question.id, label: 'Lí do', type });
      expect(QuestionSchema.safeParse(changed).success).toBe(true);
    });
  });

  it('khối thông báo chỉ có id, loại và nội dung trống (không còn tiêu đề, không có "Bắt buộc")', () => {
    const question = { ...newQuestion(), label: 'Lí do', required: true };
    const info = changeQuestionType(question, 'info');
    expect(info).toEqual({ id: question.id, type: 'info', content: EMPTY_RICH_TEXT_DOC });
    expect(QuestionSchema.safeParse(info).success).toBe(true);
  });

  it('đổi khối thông báo sang loại khác thì câu hỏi trống tên; đổi lại khối thông báo thì giữ nguyên nội dung', () => {
    const info = { id: 'i1', type: 'info', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Lưu ý' }] }] } as Question;
    expect(changeQuestionType(info, 'text')).toMatchObject({ id: 'i1', type: 'text', label: '' });
    expect(changeQuestionType(info, 'info')).toBe(info);
  });

  it('đổi giữa các loại có lựa chọn thì giữ các lựa chọn', () => {
    const radio = { ...changeQuestionType(newQuestion(), 'radio'), options: ['Có', 'Không'] } as Question;
    expect(changeQuestionType(radio, 'select')).toMatchObject({ type: 'select', options: ['Có', 'Không'] });
  });

  it('đổi thứ tự, nhân bản', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveItem(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    const questions = [newQuestion(), newQuestion()];
    const duplicated = duplicateQuestion(questions, 0);
    expect(duplicated).toHaveLength(3);
    expect(duplicated[1]!.id).not.toBe(questions[0]!.id);
    expect(duplicated[2]).toBe(questions[1]);
  });

  it('mã đơn bỏ dấu, chỉ giữ chữ in hoa A–Z, tối đa 10 chữ', () => {
    expect(cleanPrefix('bl1')).toBe('BL');
    expect(cleanPrefix('Xét miễn')).toBe('XETMIEN');
    expect(cleanPrefix('đơn')).toBe('DON');
    expect(cleanPrefix('abcdefg')).toBe('ABCDEFG');
    expect(cleanPrefix('Xét miễn học phần')).toBe('XETMIENHOC');
  });
});

describe('tạo bản sao loại đơn', () => {
  it('giữ mô tả, các phần; tên thêm (bản sao), mã đơn trống, Nháp; không dùng chung đối tượng với bản gốc', () => {
    const original = { ...newFormTypeDraft(), name: 'Thôi học', prefix: 'TH', description: 'Mô tả', status: 'open' as const };
    const copied = copyFormTypeDraft(original);
    expect(copied).toMatchObject({ name: 'Thôi học (bản sao)', prefix: '', description: 'Mô tả', status: 'draft' });
    expect(copied.sections).toEqual(original.sections);
    expect(copied.sections[0]).not.toBe(original.sections[0]);
  });
});

describe('đưa câu hỏi lên / xuống', () => {
  const question = (id: string) => ({ ...newQuestion(), id });
  const sections = [
    { ...newFormTypeDraft().sections[0]!, id: 's1', questions: [question('a'), question('b')] },
    { ...newFormTypeDraft().sections[0]!, id: 's2', questions: [question('c')] },
  ];
  const ids = (next: typeof sections) => next.map((section) => section.questions.map((q) => q.id));

  it('trong phần thì đổi chỗ trong phần', () => {
    expect(ids(moveQuestion(sections, 0, 0, 1))).toEqual([['b', 'a'], ['c']]);
  });

  it('câu cuối phần đi xuống thì sang đầu phần dưới, câu đầu phần đi lên thì sang cuối phần trên', () => {
    expect(ids(moveQuestion(sections, 0, 1, 1))).toEqual([['a'], ['b', 'c']]);
    expect(ids(moveQuestion(sections, 1, 0, -1))).toEqual([['a', 'b', 'c'], []]);
  });

  it('câu đầu của phần đầu, câu cuối của phần cuối thì không đổi', () => {
    expect(ids(moveQuestion(sections, 0, 0, -1))).toEqual([['a', 'b'], ['c']]);
    expect(ids(moveQuestion(sections, 1, 0, 1))).toEqual([['a', 'b'], ['c']]);
  });
});

describe('soạn lựa chọn bằng bàn phím', () => {
  it('Enter ở cuối lựa chọn: thêm lựa chọn trống ngay dưới', () => {
    expect(insertEmptyOption(['A', 'B'], 0)).toEqual(['A', '', 'B']);
  });

  it('dán nhiều dòng: mỗi dòng một lựa chọn, bỏ dòng trống, ghép chữ quanh con trỏ', () => {
    expect(pasteOptions(['A', 'xy'], 1, 1, 1, 'B\n\n C \nD')).toEqual({ options: ['A', 'xB', 'C', 'Dy'], lastIndex: 3 });
  });

  it('dán một dòng: để ô tự dán như thường', () => {
    expect(pasteOptions(['A'], 0, 0, 0, 'B')).toBeNull();
  });
});

describe('số lượng tối đa của lựa chọn', () => {
  it('theo thứ tự lựa chọn, rồi ghép lại theo chữ; không giới hạn nào thì undefined', () => {
    const options = ['Lớp A', 'Lớp B'];
    expect(optionLimitList(options, { 'Lớp B': 30 })).toEqual([null, 30]);
    expect(optionLimitsOf(options, [50, null])).toEqual({ 'Lớp A': 50 });
    expect(optionLimitsOf(options, [null, null])).toBeUndefined();
  });

  it('sửa chữ lựa chọn thì số lượng đi theo; lựa chọn trống chữ thì chưa có số lượng', () => {
    expect(optionLimitsOf(['Lớp A1', 'Lớp B'], [50, null])).toEqual({ 'Lớp A1': 50 });
    expect(optionLimitsOf(['', 'Lớp B'], [50, 30])).toEqual({ 'Lớp B': 30 });
  });

  it('thêm ô ngay dưới: ô mới không giới hạn', () => {
    expect(insertEmptyOption<number | null>([50, 30], 0, null)).toEqual([50, null, 30]);
  });

  it('ô Tối đa chỉ nhận số nguyên dương; trống hoặc 0 là không giới hạn', () => {
    expect(parseOptionLimit('50')).toBe(50);
    expect(parseOptionLimit('5a0')).toBe(50);
    expect(parseOptionLimit('')).toBeNull();
    expect(parseOptionLimit('0')).toBeNull();
  });

  it('đổi Chọn một sang Chọn nhiều giữ số lượng tối đa', () => {
    const radio: Question = { id: 'q', type: 'radio', label: 'Lớp', required: false, options: ['Lớp A'], optionLimits: { 'Lớp A': 2 } };
    expect(changeQuestionType(radio, 'check')).toMatchObject({ type: 'check', options: ['Lớp A'], optionLimits: { 'Lớp A': 2 } });
  });
});

describe('xóa cột của bảng', () => {
  it('cột đang tính riêng theo cột bị xóa thì bỏ cột đó, cột phía sau lùi số thứ tự', () => {
    const columns = [
      { label: 'Lớp', type: 'select' as const, options: ['A'], optionLimits: { A: 50 }, limitGroupColumns: [1, 2] },
      { label: 'Môn', type: 'text' as const },
      { label: 'Loại', type: 'select' as const, options: ['C'] },
    ];
    expect(removeTableColumn(columns, 1)[0]!.limitGroupColumns).toEqual([1]);
    expect(removeTableColumn(removeTableColumn(columns, 1), 1)[0]!.limitGroupColumns).toBeUndefined();
  });
});

describe('key của câu Tải tệp', () => {
  /** Câu Tải tệp mới, thêm hai key: Họ tên, Số CCCD. */
  const withKeys = () => {
    const first = addEvidenceKey(newQuestion('file') as QuestionOf<'file'>);
    const second = addEvidenceKey(renameEvidenceKey(first.question, evidenceKeySlots(first.question)[0]!, 'Họ tên'));
    const slot = evidenceKeySlots(second.question)[1]!;
    return renameEvidenceKey(second.question, slot, 'Số CCCD');
  };

  it('câu mới không có key nào sẵn; key thêm vào: id riêng, nhãn đi theo tên', () => {
    expect(evidenceKeySlots(newQuestion('file') as QuestionOf<'file'>)).toEqual([]);
    const { checks } = withKeys();
    expect(checks).toMatchObject([{ label: 'Họ tên', labels: ['Họ tên'] }, { label: 'Số CCCD', labels: ['Số CCCD'] }]);
    expect(checks![0]!.id).not.toBe(checks![1]!.id);
    expect(QuestionSchema.parse(withKeys())).toMatchObject({ checks: [{ labels: ['Họ tên'] }, { labels: ['Số CCCD'] }] });
  });

  it('gom chung khung giữ tên; tách ra thì về như cũ; xóa hết key thì bỏ trường checks', () => {
    const question = withKeys();
    const grouped = setKeysTogether(question, evidenceKeySlots(question), true);
    expect(grouped.checks).toMatchObject([{ label: 'Họ tên', group: 1 }, { label: 'Số CCCD', group: 1 }]);
    expect(setKeysTogether(grouped, evidenceKeySlots(grouped), false)).toEqual(question);
    expect(evidenceKeySlots(question).reduce((rest, slot) => setEvidenceKey(rest, slot, null), question)).not.toHaveProperty('checks');
  });

  it('bỏ tick key tự thêm: còn trong danh sách, giữ tên và nhãn, không tính là khung phải trích; tick lại thì như cũ', () => {
    const question = withKeys();
    const off = chooseEvidenceKey(question, evidenceKeySlots(question)[1]!, false);
    expect(off.checks![1]).toMatchObject({ label: 'Số CCCD', labels: ['Số CCCD'], unused: true });
    expect(evidenceKeyFrames(evidenceKeySlots(off))).toHaveLength(1);
    const renamed = renameEvidenceKey(off, evidenceKeySlots(off)[1]!, 'CCCD');
    expect(renamed.checks![1]).toMatchObject({ label: 'CCCD', labels: ['CCCD'], unused: true });
    expect(chooseEvidenceKey(off, evidenceKeySlots(off)[1]!, true)).toEqual(question);
  });

  it('đổi câu Tải tệp sang loại khác rồi đổi lại thì không còn key cũ', () => {
    expect(changeQuestionType(changeQuestionType(withKeys(), 'text'), 'file')).not.toHaveProperty('checks');
  });
});

describe('minh chứng đi theo câu trả lời', () => {
  /** Câu Số tên Điểm đã bật minh chứng cần khớp. */
  const score = () => {
    const question = setNeedsEvidence({ ...newQuestion('number'), label: 'Điểm' } as EvidenceQuestion, true);
    return setEvidenceHasKeys(question as EvidenceQuestion & { evidence: EvidenceSettings }, true);
  };

  /** Key theo id của câu hỏi. */
  const slotOf = (question: EvidenceQuestion, id: string) => evidenceKeySlots(question).find((slot) => slot.id === id)!;
  /** Chọn nhiều key một lượt. */
  const choose = (question: EvidenceQuestion, ...ids: string[]) => ids.reduce((changed, id) => chooseEvidenceKey(changed, slotOf(changed, id), true), question);
  /** Id các key trong từng khung. */
  const framesOf = (question: EvidenceQuestion) => evidenceKeyFrames(evidenceKeySlots(question)).map((frame) => frame.map(({ id }) => id));

  it('bật: nhãn điền sẵn theo tên câu hỏi, đúng schema; tắt: bỏ hết, kể cả ở cột', () => {
    expect(score().evidence).toEqual({ hasKeys: true, accept: ['pdf', 'jpg', 'png'], maxMB: 10, answerKey: { labels: ['Điểm'] } });
    expect(QuestionSchema.safeParse(score()).success).toBe(true);
    const table = setNeedsEvidence(newQuestion('table') as QuestionOf<'table'>, true) as QuestionOf<'table'>;
    const chosen = choose(table, 'column-0') as QuestionOf<'table'>;
    expect(chosen.columns[0]!.evidence).toEqual({ labels: ['Cột 1'] });
    expect(setNeedsEvidence(chosen, false)).toEqual({ ...table, evidence: undefined });
  });

  it('đổi loại câu hỏi: giữ tùy chọn; sang bảng thì nhãn theo cột; Tải tệp, khối thông báo thì bỏ', () => {
    expect(changeQuestionType(score(), 'text')).toMatchObject({ evidence: { hasKeys: true, answerKey: { labels: ['Điểm'] } } });
    const table = changeQuestionType(score(), 'table') as QuestionOf<'table'>;
    expect(table.evidence).toMatchObject({ hasKeys: true });
    expect(table.evidence).not.toHaveProperty('answerKey');
    expect(changeQuestionType(table, 'number')).toMatchObject({ evidence: { answerKey: { labels: ['Điểm'] } } });
    expect(changeQuestionType(score(), 'file')).not.toHaveProperty('evidence');
    expect(changeQuestionType(score(), 'info')).not.toHaveProperty('evidence');
  });

  it('đổi tên câu hỏi, cột: chỉ nhãn điền sẵn đổi theo', () => {
    expect(renameQuestion(score(), 'Điểm thi')).toMatchObject({ label: 'Điểm thi', evidence: { answerKey: { labels: ['Điểm thi'] } } });
    expect(renameColumn({ label: 'Điểm', type: 'number', evidence: { labels: ['Mark', 'Điểm'], group: 1 } }, 'Điểm thi').evidence).toEqual({ labels: ['Mark', 'Điểm thi'], group: 1 });
    // Đã bỏ nhãn theo tên cũ thì không thêm lại; xóa trắng rồi gõ tên mới thì có lại
    expect(evidenceLabelsAfterRename(['Mark'], 'Điểm', 'Điểm thi')).toEqual(['Mark']);
    expect(evidenceLabelsAfterRename(evidenceLabelsAfterRename(['Điểm', 'Mark'], 'Điểm', ''), '', 'Số')).toEqual(['Số', 'Mark']);
  });

  it('thêm nhãn: mỗi dòng một nhãn, bỏ nhãn trống, nhãn trùng (không dấu, không hoa thường)', () => {
    expect(addEvidenceLabels(['Điểm'], ' Điểm thi \n\nĐIỂM:\n...\nMark')).toEqual(['Điểm', 'Điểm thi', 'Mark']);
  });

  it("nhãn có sẵn '#tiêu đề': gõ kiểu nào cũng ra một nhãn, không trùng với chữ 'Tiêu đề' in trên giấy", () => {
    expect(addEvidenceLabels([], '#tieude\n#Tiêu đề\n#tieu de')).toEqual(['#tiêu đề']);
    expect(addEvidenceLabels(['Tiêu đề'], '#tiêu đề')).toEqual(['Tiêu đề', '#tiêu đề']);
    expect(addEvidenceLabels(['#tiêu đề'], 'Tiêu đề')).toEqual(['#tiêu đề', 'Tiêu đề']);
  });

  it('tick nhãn gợi ý: thêm nhãn chưa có; bỏ tick thì gỡ, không xét hoa thường, không đụng #tiêu đề', () => {
    expect(tickEvidenceLabels(['ĐIỂM'], ['Điểm', 'Mark'], true)).toEqual(['ĐIỂM', 'Mark']);
    expect(tickEvidenceLabels(['ĐIỂM', 'GPA', 'Mark'], ['Điểm', 'Mark'], false)).toEqual(['GPA']);
    expect(tickEvidenceLabels(['#tiêu đề', 'Tiêu đề'], ['Tiêu đề'], false)).toEqual(['#tiêu đề']);
  });

  it('gom key: chung một nhóm mới; gom thêm vào nhóm cũ; tách ra thì mỗi key một khung', () => {
    const base = setNeedsEvidence({ ...newQuestion('table'), columns: ['Môn', 'Tín chỉ', 'Điểm'].map((label) => ({ label, type: 'text' })) } as QuestionOf<'table'>, true);
    const question = choose(base, 'column-0', 'column-2', 'name');
    const together = (changed: EvidenceQuestion, ...ids: string[]) => setKeysTogether(changed, ids.map((id) => slotOf(changed, id)), true);
    const pair = together(question, 'column-0', 'column-2');
    expect(framesOf(pair)).toEqual([['column-0', 'column-2'], ['name']]);
    const all = together(pair, 'column-0', 'column-2', 'name');
    expect(framesOf(all)).toEqual([['column-0', 'column-2', 'name']]);
    expect(setKeysTogether(all, evidenceKeySlots(all).filter(({ key }) => key), false)).toEqual(question);
  });

  it('key chính: mặc định cột đầu; chọn cột khác thì chỉ cột đó; gom thêm vẫn giữ, tách ra thì bỏ; khung một cột thì không có', () => {
    const base = setNeedsEvidence({ ...newQuestion('table'), columns: ['Môn', 'Điểm'].map((label) => ({ label, type: 'text' })) } as QuestionOf<'table'>, true);
    const pick = (changed: EvidenceQuestion, ...ids: string[]) => ids.map((id) => slotOf(changed, id));
    const mainOf = (changed: EvidenceQuestion) => evidenceKeyFrames(evidenceKeySlots(changed)).map((frame) => mainKeyOf(frame)?.id ?? null);
    const question = choose(base, 'column-0', 'column-1', 'name');
    expect(mainOf(question)).toEqual([null, null, null]);
    const pair = setKeysTogether(question, pick(question, 'column-0', 'column-1'), true);
    expect(mainOf(pair)).toEqual(['column-0', null]);
    const scoreIsMain = setMainKey(pair, pick(pair, 'column-0', 'column-1'), slotOf(pair, 'column-1'));
    expect(mainOf(scoreIsMain)).toEqual(['column-1', null]);
    expect(QuestionSchema.parse(scoreIsMain)).toMatchObject({ columns: [{ evidence: { group: 1 } }, { evidence: { group: 1, isMain: true } }] });
    expect(mainOf(setMainKey(scoreIsMain, pick(scoreIsMain, 'column-0', 'column-1'), slotOf(scoreIsMain, 'column-0')))).toEqual(['column-0', null]);
    const all = setKeysTogether(scoreIsMain, pick(scoreIsMain, 'column-0', 'column-1', 'name'), true);
    expect(mainOf(all)).toEqual(['column-1']);
    expect(setKeysTogether(all, pick(all, 'column-0', 'column-1', 'name'), false)).toEqual(question);
  });

  it('key thêm: định danh có nhãn sẵn; key tự đặt thêm, đổi tên, xóa; bỏ hết thì không còn extraKeys', () => {
    const { question: added, keyId } = addEvidenceKey(choose(score(), 'name'));
    expect(slotOf(added, 'name').key!.labels).toContain('Họ tên');
    const named = setEvidenceKey(added, { ...slotOf(added, keyId), label: 'Số quyết định' }, { labels: ['Số QĐ'] });
    expect(named.evidence!.extraKeys![1]).toEqual({ kind: 'custom', id: keyId, label: 'Số quyết định', labels: ['Số QĐ'] });
    // Đổi tên: nhãn điền sẵn theo tên, như key của câu Tải tệp
    expect(slotOf(renameEvidenceKey(added, slotOf(added, keyId), 'Số QĐ'), keyId).key).toEqual({ labels: ['Số QĐ'] });
    expect(QuestionSchema.safeParse(named).success).toBe(true);
    expect(changeQuestionType(named, 'table')).toMatchObject({ evidence: { extraKeys: named.evidence!.extraKeys } });
    expect(chooseEvidenceKey(setEvidenceKey(named, slotOf(named, keyId), null), slotOf(named, 'name'), false)).toEqual({ ...named, evidence: { ...named.evidence, extraKeys: undefined } });
  });
});
