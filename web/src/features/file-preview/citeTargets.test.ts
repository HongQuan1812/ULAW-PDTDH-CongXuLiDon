import { describe, expect, it } from 'vitest';
import type { EvidenceFile, FileRef, Question, QuestionOf } from '@ulaw/shared';
import { evidenceCiting, fileCheckCiting, type PlacedCite } from './citeTargets';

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
  evidence: { required: true, hasKeys: true, extraKeys: [{ kind: 'name', labels: ['Họ tên'] }], accept: ['jpg'], maxMB: 5 },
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
    expect(targets[1]!.parts).toEqual([{ name: 'Môn học', text: 'Tin học' }, { name: 'Điểm', text: '7' }]);
  });

  it('lưu đoạn trích: ra kết quả từng ô; trích lại ở tệp khác thì đoạn cũ mất', () => {
    const first = change(FILES, 1, placed(0, [], ['Môn học', 'Tin học'], ['Điểm', '9.5']));
    const target = targetsOf(first)[1]!;
    expect(target.matchesOf(target.found!)).toEqual(['match', 'mismatch']);
    const second = change(first, 1, placed(1, [], ['Môn học', 'Tin học'], ['Điểm', '7.0']));
    expect(second.map((file) => file.cites?.length ?? 0)).toEqual([0, 1]);
  });

  it('xoá đoạn trích họ tên thì đoạn trích của câu trả lời còn nguyên', () => {
    const both = change(change(FILES, 0, placed(0, [], ['Họ tên', 'Nguyễn Văn An'])), 1, placed(1, [], ['Môn học', 'Tin học'], ['Điểm', '7.0']));
    expect(both.map((file) => file.cites?.length ?? 0)).toEqual([1, 1]);
    expect(change(both, 0, null).map((file) => file.cites?.length ?? 0)).toEqual([0, 1]);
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
    expect(target!.matchesOf(target!.found!)).toEqual(['match']);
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
    expect(citing().targets[0]!.typing!.suggest(cite)).toEqual(['Nguyễn Văn An', '079']);
    citing().onCiteChange!('ten+so', cite);
    expect(files[0]!.cites!.map(({ checkId, typedText }) => [checkId, typedText])).toEqual([['ten', 'Nguyễn Văn An'], ['so', '078']]);
    const [target] = citing().targets;
    expect(target!.matchesOf(target!.found!)).toEqual(['match', 'mismatch']);
    citing().onCiteChange!('ten+so', null);
    expect(files[0]).not.toHaveProperty('cites');
  });
});
