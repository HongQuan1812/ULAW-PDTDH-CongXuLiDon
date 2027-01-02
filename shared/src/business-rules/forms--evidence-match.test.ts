import { describe, expect, it } from 'vitest';
import { QuestionSchema, type FileCheck } from '../aux-schema/form-types--question-types';
import { FormSectionSchema } from '../aux-schema/form-types--sections';
import type { AnswerValue, EvidenceCite, EvidenceFile, MachineCell } from '../aux-schema/forms--answers';
import type { EvidencePart } from './forms--evidence-items';
import { countSparePieces, fileCheckPart, formMatchOf, matchEvidenceItem, questionEvidenceResult, readEvidenceItem, suggestTypedTexts } from './forms--evidence-match';

/** Box chữ mẫu, trong bảng. */
const cell = (row: number, value: string, ...labels: string[]): MachineCell => ({ row, value, labels, inTable: true });
/** Đoạn trích đã đọc. */
const read = (...cells: MachineCell[]) => ({ machineText: cells.map(({ value }) => value).join(' ___ '), cells });
/** Một giá trị cần có trong khung. */
const part = (value: string, ...labels: string[]): EvidencePart => ({ key: labels[0]!, label: labels[0]!, value, labels });
/** So một giá trị với một box đã ghép được nhãn. */
const compare = (paper: string, expected: string) => matchEvidenceItem([part(expected, 'Nhãn')], read(cell(0, paper, 'Nhãn')))[0];

describe('bước 1: ghép nhãn', () => {
  /** Số mảnh thừa của box trong bảng, ngoài bảng. */
  const inside = (pieces: string[], ...labels: string[]) => countSparePieces({ labels: pieces, inTable: true }, labels);
  const outside = (pieces: string[], ...labels: string[]) => countSparePieces({ labels: pieces, inTable: false }, labels);

  it('trùng một nhãn trong list, bỏ qua hoa thường, dấu, dấu câu, khoảng trắng', () => {
    expect(inside(['ĐIỂM  THI:'], 'Điểm', 'Điểm thi')).toBe(0);
    expect(outside(['ĐIỂM  THI:'], 'Điểm', 'Điểm thi')).toBe(0);
  });

  it('không tính chứa một phần, không đoán gần giống; nhãn trống không trùng nhãn trống', () => {
    for (const spare of [inside, outside]) {
      expect(spare(['Điểm rèn luyện'], 'Điểm')).toBeNull();
      expect(spare(['Diem thl'], 'Điểm thi')).toBeNull();
      expect(spare([' - '], '')).toBeNull();
    }
  });

  it('trong bảng: ghép các mảnh theo thứ tự đọc, đếm mảnh không dùng tới', () => {
    expect(inside(['Tên', 'môn học'], 'Tên môn học')).toBe(0);
    expect(inside(['Mã MH', 'Tên', 'môn học'], 'Tên môn học')).toBe(1);
    expect(inside(['môn học', 'Tên'], 'Tên môn học')).toBeNull();
    expect(inside(['Điểm', 'Đ.10'], 'Điểm', 'Đ.10')).toBe(0);
    expect(inside(['Điểm', 'Đ.4'], 'Điểm', 'Đ.10')).toBe(1);
  });

  it('ngoài bảng: so từng nhãn, không ghép, không đếm mảnh thừa', () => {
    expect(outside(['Họ tên', 'BẢNG ĐIỂM'], 'Họ tên')).toBe(0);
    expect(outside(['Họ', 'tên'], 'Họ tên')).toBeNull();
  });

  it('trên 10 mảnh thì chỉ thử từng mảnh', () => {
    const junk = Array.from({ length: 40 }, (_, index) => `rác ${index}`);
    expect(inside([...junk, 'Điểm'], 'Điểm')).toBe(40);
    expect(inside([...junk, 'Điểm', 'thi'], 'Điểm thi')).toBeNull();
  });

  it('nhiều cột cùng trùng: lấy cột ít mảnh thừa nhất', () => {
    const frame = read(cell(0, '8.2', 'Điểm', 'Đ.10'), cell(0, '3.0', 'Điểm', 'Đ.4'));
    const compareScore = (answer: string, ...labels: string[]) => matchEvidenceItem([part(answer, ...labels)], frame)[0];
    expect(compareScore('8.2', 'Điểm', 'Đ.10')).toBe('match');
    expect(compareScore('3', 'Điểm', 'Đ.10')).toBe('mismatch');
    // List chỉ có 'Điểm': hai cột thừa bằng nhau nên lấy cả hai, khác giá trị thì chưa chắc
    expect(compareScore('3', 'Điểm')).toBe('match');
    expect(compareScore('9', 'Điểm')).toBe('review');
  });
});

describe('bước 2: so giá trị', () => {
  it.each([
    ['TRIẾT HỌC', 'Triết học', 'match'],
    ['Triết  học Mác - Lênin:', 'Triết học Mác – Lênin', 'match'],
    ['Triết học Mác', 'Triết học', 'mismatch'],
    ['Triết', 'Triết học', 'mismatch'],
    ['Triết học', '–', 'review'],
    ['7.0', '7', 'match'],
    ['8,40', '8.4', 'match'],
    ['84', '8.4', 'mismatch'],
    ['-5', '5', 'mismatch'],
    ['2.500', '2500', 'mismatch'],
    ['2.500.000', '2500000', 'mismatch'],
    ['3.2/4', '3.2', 'mismatch'],
    ['3 TC', '3', 'mismatch'],
    ['079', '79', 'mismatch'],
    ['079', '079', 'match'],
    ['O7,5', '7.5', 'mismatch'],
    ['7.0 em học sinh', '7 em học sinh', 'mismatch'],
    ['6/5/1993', '06/05/1993', 'match'],
    ['ngày 6 tháng 05 năm 1993', '06/05/1993', 'match'],
    ['05/06/1993', '06/05/1993', 'mismatch'],
    ['Cấp ngày 6/5/1993', '06/05/1993', 'mismatch'],
    ['1993', '06/05/1993', 'mismatch'],
  ])('giấy "%s", so với "%s" → %s', (paper, expected, match) => {
    expect(compare(paper, expected)).toBe(match);
  });

  it('không box nào ghép được nhãn: Cần xem lại; máy không đọc ra chữ: Không đọc được', () => {
    const score = [part('3', 'Điểm')];
    expect(matchEvidenceItem(score, read(cell(0, 'Triết học', 'Môn học'), cell(0, '3', 'Tín chỉ')))).toEqual(['review']);
    expect(matchEvidenceItem(score, { machineText: '3' })).toEqual(['review']);
    expect(matchEvidenceItem(score, { machineText: ' ', cells: [] })).toEqual(['unread']);
  });
});

describe('không thấy nhãn', () => {
  const rowOf = (subject: string, score: string): EvidencePart[] => [{ ...part(subject, 'Môn học'), isCell: true, isMain: true }, { ...part(score, 'Điểm'), isCell: true }];

  it('khoanh thiếu cột gom chung: Chưa thấy trong khung; giá trị có ở box khác: Cần xem lại', () => {
    expect(matchEvidenceItem(rowOf('Tin học', '7'), read(cell(0, 'Tin học', 'Môn học')))).toEqual(['match', 'absent']);
    expect(matchEvidenceItem(rowOf('Tin học', '7'), read(cell(0, 'Tin học', 'Môn học'), cell(0, '7.0')))).toEqual(['match', 'review']);
    expect(matchEvidenceItem(rowOf('Tin học', '7'), read(cell(0, 'Tin học', 'Môn học'), cell(0, '7.5')))).toEqual(['match', 'absent']);
  });

  it('chữ dài xuống dòng thành nhiều box, đoạn bôi đen: tìm trong cả khung', () => {
    expect(matchEvidenceItem([part('Nguyễn Văn An', 'Họ tên')], read(cell(0, 'Nguyễn Văn'), cell(1, 'An')))).toEqual(['review']);
    expect(matchEvidenceItem([part('Nguyễn Văn An', 'Họ tên')], { machineText: 'Sinh viên: Nguyễn Văn An, khóa 45' })).toEqual(['review']);
    expect(matchEvidenceItem([part('Nguyễn Văn An', 'Họ tên')], { machineText: 'Sinh viên: Nguyễn Văn Anh' })).toEqual(['absent']);
    expect(matchEvidenceItem([part('8', 'Điểm')], { machineText: 'Điểm: 8.4' })).toEqual(['absent']);
  });
});

describe('chữ xuống dòng thành nhiều box', () => {
  const inBlock = (at: number, box: MachineCell, id = 0): MachineCell => ({ ...box, block: { id, at } });
  const rowOf = (subject: string, score: string): EvidencePart[] => [{ ...part(subject, 'Môn học'), isCell: true, isMain: true }, { ...part(score, 'Điểm'), isCell: true }];
  /** Hai môn sát nhau, không có đường kẻ nên chung một cụm; môn đầu hai dòng, điểm ở giữa. */
  const wrapped = read(
    inBlock(0, cell(0, 'Marketing', 'Môn học')), cell(1, '8.4', 'Điểm'), inBlock(1, cell(2, 'căn bản', 'Môn học')),
    inBlock(2, cell(3, 'Kinh tế vi mô', 'Môn học')), cell(3, '7.0', 'Điểm'),
  );

  it('ghép ra đúng nguyên tên: Khớp, điểm ngang dòng nào của tên cũng là cùng hàng; điểm của môn khác: Cần xem lại', () => {
    expect(readEvidenceItem(rowOf('Marketing căn bản', '8.4'), wrapped)).toEqual({ parts: [{ match: 'match', machineText: 'Marketing căn bản' }, { match: 'match', machineText: '8.4' }], unassigned: [] });
    expect(matchEvidenceItem(rowOf('Marketing căn bản', '7'), wrapped)).toEqual(['match', 'review']);
    expect(matchEvidenceItem(rowOf('Kinh tế vi mô', '7'), wrapped)).toEqual(['match', 'match']);
  });

  it('ghép thiếu, ghép thừa, nhảy cóc thì không tính; không có cụm thì không ghép', () => {
    for (const subject of ['Marketing căn', 'Marketing Kinh tế vi mô', 'căn bản Marketing']) expect(matchEvidenceItem([part(subject, 'Môn học')], wrapped)).toEqual(['mismatch']);
    expect(matchEvidenceItem([part('Marketing căn bản', 'Môn học')], read(cell(0, 'Marketing', 'Môn học'), cell(1, 'căn bản', 'Môn học')))).toEqual(['mismatch']);
  });

  it('không ghép số, ngày', () => {
    expect(matchEvidenceItem([part('85', 'Điểm')], read(inBlock(0, cell(0, '8', 'Điểm')), inBlock(1, cell(1, '5', 'Điểm'))))).toEqual(['mismatch']);
  });

  it('không thấy nhãn mà ghép ra đúng tên: Cần xem lại', () => {
    expect(matchEvidenceItem([part('Marketing căn bản', 'Môn học')], read(inBlock(0, cell(0, 'Marketing')), cell(0, '3'), inBlock(1, cell(1, 'căn bản'))))).toEqual(['review']);
  });
});

describe("nhãn có sẵn '#tiêu đề'", () => {
  const title = (row: number, value: string): MachineCell => ({ row, value, labels: [], inTable: false, isTitle: true });
  const resultOf = (value: string, labels: string[], ...cells: MachineCell[]) => readEvidenceItem([part(value, ...labels)], read(...cells)).parts[0]!.match;

  it('chọn nhãn này thì so với tiêu đề của giấy; không chọn thì tiêu đề không có nhãn: Cần xem lại', () => {
    expect(resultOf('Bảng điểm', ['#tiêu đề'], title(0, 'BẢNG ĐIỂM'))).toBe('match');
    expect(resultOf('Bảng điểm', ['Loại giấy'], title(0, 'BẢNG ĐIỂM'))).toBe('review');
    expect(resultOf('Bảng điểm', ['Loại giấy', '#tiêu đề'], title(0, 'CỘNG HÒA'), title(1, 'BẢNG ĐIỂM'))).toBe('match');
  });

  it('tiêu đề dài hơn, hoặc máy không biết đó là tiêu đề: Cần xem lại; chữ khác hẳn: Lệch', () => {
    expect(resultOf('Bảng điểm', ['#tiêu đề'], title(0, 'BẢNG ĐIỂM HỌC TẬP'))).toBe('review');
    expect(resultOf('Bảng điểm', ['#tiêu đề'], title(0, 'CỘNG HÒA'), { ...title(1, 'Bảng điểm'), isTitle: undefined })).toBe('review');
    expect(resultOf('Bảng điểm', ['#tiêu đề'], title(0, 'GIẤY XÁC NHẬN'))).toBe('mismatch');
  });

  it('tiêu đề xuống dòng thì ghép lại', () => {
    const lines = ['GIẤY XÁC NHẬN', 'KẾT QUẢ HỌC TẬP'].map((line, at) => ({ ...title(at, line), block: { id: 0, at } }));
    expect(resultOf('Giấy xác nhận kết quả học tập', ['#tiêu đề'], ...lines)).toBe('match');
  });

  it("chữ 'Tiêu đề:' in trên giấy không phải nhãn này", () => {
    expect(resultOf('Bảng điểm', ['#tiêu đề'], { ...cell(0, 'Bảng điểm', 'Tiêu đề'), inTable: false })).toBe('review');
  });
});

describe('bước 3: key chính của dòng (nhóm cột đi đôi)', () => {
  /** Khung trùm hai dòng của bảng điểm. */
  const twoRows = read(
    cell(0, 'Triết học', 'Môn học'), cell(0, '3', 'Tín chỉ'), cell(0, '8.4', 'Điểm'),
    cell(1, 'Tin học', 'Môn học'), cell(1, '2', 'Tín chỉ'), cell(1, '7.0', 'Điểm'),
  );
  const rowOf = (subject: string, score: string): EvidencePart[] => [{ ...part(subject, 'Môn học'), isCell: true, isMain: true }, { ...part(score, 'Điểm'), isCell: true }];

  it('đúng dòng: Khớp · sai điểm: Lệch ở Điểm · điểm của dòng khác: Cần xem lại', () => {
    expect(matchEvidenceItem(rowOf('Tin học', '7'), twoRows)).toEqual(['match', 'match']);
    expect(matchEvidenceItem(rowOf('Tin học', '9.5'), twoRows)).toEqual(['match', 'mismatch']);
    expect(matchEvidenceItem(rowOf('Tin học', '8.4'), twoRows)).toEqual(['match', 'review']);
  });

  it('key chính chưa Khớp thì cả dòng Cần xem lại, dù ô khác giống hay khác', () => {
    const noSubjectName = read(...twoRows.cells.map((box) => (box.labels[0] === 'Môn học' ? { ...box, labels: [] } : box)));
    for (const score of ['8.4', '7', '9.5']) expect(matchEvidenceItem(rowOf('Tin học', score), noSubjectName)).toEqual(['review', 'review']);
    expect(matchEvidenceItem(rowOf('Hóa học', '7'), twoRows)).toEqual(['mismatch', 'review']);
  });

  it('key chính Khớp thì ô khác xét riêng; cột nào là key chính do người soạn chọn', () => {
    const noScoreName = read(...twoRows.cells.map((box) => (box.labels[0] === 'Điểm' ? { ...box, labels: [] } : box)));
    expect(matchEvidenceItem(rowOf('Tin học', '7'), noScoreName)).toEqual(['match', 'review']);
    const scoreIsMain = rowOf('Tin học', '7').map(({ isMain: _, ...cellPart }, index) => (index === 1 ? { ...cellPart, isMain: true as const } : cellPart));
    expect(matchEvidenceItem(scoreIsMain, noScoreName)).toEqual(['review', 'review']);
  });

  it('key thêm gom chung khung: họ tên ở hàng khác vẫn Khớp; nhầm dòng thì chỉ ô nhầm Cần xem lại', () => {
    const frame = read({ ...cell(9, 'Nguyễn Văn An', 'Họ tên'), inTable: false }, ...twoRows.cells);
    const name = part('Nguyễn Văn An', 'Họ tên');
    expect(matchEvidenceItem([...rowOf('Tin học', '7'), name], frame)).toEqual(['match', 'match', 'match']);
    expect(matchEvidenceItem([...rowOf('Tin học', '8.4'), name], frame)).toEqual(['match', 'review', 'match']);
  });
});

it('chữ máy đọc của từng giá trị; còn giá trị chưa tìm ra thì các chữ dư là chưa xác định, tìm ra đủ thì bỏ chữ dư', () => {
  const parts = [part('Tin học', 'Môn học'), part('7', 'Điểm')];
  const machineOf = (cite: Parameters<typeof readEvidenceItem>[1]) => {
    const reading = readEvidenceItem(parts, cite);
    return [reading.parts.map(({ machineText }) => machineText), reading.unassigned];
  };
  expect(machineOf(read(cell(0, 'Tin học', 'Môn học'), cell(0, '3', 'Tín chỉ'), cell(0, '5.0', 'Điểm')))).toEqual([['Tin học', '5.0'], []]);
  expect(machineOf(read(cell(0, 'Tin học', 'Môn học'), cell(0, '3', 'Tín chỉ'), cell(0, '5.0')))).toEqual([['Tin học', ''], ['3', '5.0']]);
  expect(machineOf(read(cell(0, 'Tin học'), cell(0, '7.0')))).toEqual([['', ''], ['Tin học', '7.0']]);
  expect(machineOf({ machineText: 'Tin học 7.0' })).toEqual([['', ''], ['Tin học 7.0']]);
  expect(machineOf(read())).toEqual([['', ''], []]);
});

/* ---------- Cả câu hỏi ---------- */

const settings = { hasKeys: true, accept: ['pdf'], maxMB: 5 };
const score = QuestionSchema.parse({
  id: 'diem',
  tag: 'diem',
  type: 'number',
  label: 'Điểm',
  evidence: { ...settings, answerKey: { labels: ['Điểm'] }, extraKeys: [{ kind: 'name', labels: ['Họ tên'] }, { kind: 'studentId', labels: ['MSSV'] }] },
});
const applicant = { name: 'Võ Minh Khang', studentId: '2453801012345' };

const cite = (key: string, value: string, label: string): EvidenceCite => ({ kind: 'box', keys: [key], page: 1, box: [1, 1, 10, 5], turn: 0, ...read(cell(0, value, label)) });
const identityCites = [cite('ho_ten', 'VÕ MINH KHANG', 'Họ tên'), cite('mssv', '2453801012345', 'MSSV')];
const file = (id: string, ...cites: EvidenceCite[]): EvidenceFile => ({ id, name: `${id}.pdf`, sizeBytes: 1, cites });

describe('questionEvidenceResult', () => {
  it('key thêm, câu trả lời: mỗi mục một lần, ở tệp nào cũng được', () => {
    const files = [file('a', cite('diem', '8.4', 'Điểm')), file('b', identityCites[0]!)];
    const result = questionEvidenceResult(score, 8.4, files, applicant)!;
    expect(result.keys.map(({ key, fileIndex, match }) => [key, fileIndex, match])).toEqual([
      ['ho_ten', 1, 'match'],
      ['mssv', null, 'missing'],
      ['diem', 0, 'match'],
    ]);
  });

  it('chưa nộp tệp: Không có minh chứng; để trống câu trả lời: không xét; đơn không có MSSV: Cần xem lại', () => {
    expect(questionEvidenceResult(score, 8.4, [], applicant)).toMatchObject({ hasFiles: false, keys: [{ key: 'ho_ten', match: 'missing' }, { key: 'mssv', match: 'missing' }, { key: 'diem', match: 'missing' }] });
    expect(questionEvidenceResult(score, null, [], applicant)).toBeNull();
    const result = questionEvidenceResult(score, 8.4, [file('a', ...identityCites)], { ...applicant, studentId: null })!;
    expect(result.keys.find(({ key }) => key === 'mssv')!.match).toBe('review');
  });
});

it('key người soạn thêm so với chữ người nộp nhập lúc trích, cùng luật với mọi key', () => {
  const question = QuestionSchema.parse({ ...score, evidence: { ...settings, extraKeys: [{ kind: 'custom', id: 'qd', label: 'Số quyết định', labels: ['Số'] }] } });
  const matchOf = (typed: string, label = 'Số') => questionEvidenceResult(question, 8.4, [file('a', { ...cite('them-qd', '12/QĐ', label), typedTexts: { 'them-qd': typed } })], applicant)!.keys[0]!.match;
  expect(matchOf('12/QĐ')).toBe('match');
  expect(matchOf('13/QĐ')).toBe('mismatch');
  expect(matchOf('12/QĐ', 'Ngày')).toBe('review');
});

describe('formMatchOf: kết quả cả đơn lấy chỗ xấu nhất', () => {
  const papers = QuestionSchema.parse({ id: 'giay', type: 'file', label: 'Giấy tờ', required: false, accept: ['pdf'], maxMB: 5, checks: [{ id: 'so', label: 'Số' }] });
  const sections = [FormSectionSchema.parse({ id: 's', title: 'Phần', questions: [score, papers] })];
  const typedPaper = (typedText: string) => [{ id: 'g', name: 'g.pdf', sizeBytes: 1, cites: [{ checkId: 'so', kind: 'box', page: 1, box: [1, 1, 10, 5], turn: 0, typedText, ...read(cell(0, '15', 'Số')) }] }] as AnswerValue;
  /** Kết quả cả đơn với điểm trên giấy (8.4 là đúng) và câu Tải tệp. */
  const resultOf = (paperScore: string, paperLabel: string, giay?: AnswerValue) =>
    formMatchOf(sections, { answers: { diem: 8.4, ...(giay && { giay }) }, evidence: { diem: [file('a', ...identityCites, cite('diem', paperScore, paperLabel))] } }, applicant);

  it('mọi chỗ Khớp: Khớp; có chỗ không chắc: Cần xem lại; có chỗ Lệch: Lệch', () => {
    expect(resultOf('8.4', 'Điểm')).toBe('match');
    expect(resultOf('8.4', 'Số tiết')).toBe('review');
    expect(resultOf('9.0', 'Điểm')).toBe('mismatch');
  });

  it('tính cả câu Tải tệp có key; chưa trích là Cần xem lại, Lệch thắng Cần xem lại', () => {
    expect(resultOf('8.4', 'Điểm', typedPaper('15'))).toBe('match');
    expect(resultOf('8.4', 'Số tiết', typedPaper('16'))).toBe('mismatch');
    expect(resultOf('8.4', 'Điểm', [{ id: 'g', name: 'g.pdf', sizeBytes: 1 }])).toBe('review');
  });

  it('chưa có minh chứng: Cần xem lại; không có chỗ nào cần so: không có kết quả', () => {
    expect(formMatchOf(sections, { answers: { diem: 8.4 }, evidence: {} }, applicant)).toBe('review');
    expect(formMatchOf(sections, { answers: {}, evidence: {} }, applicant)).toBeNull();
  });
});

/** So một key câu Tải tệp với chữ người nộp ghi. */
const matchFileCheck = (check: FileCheck, cite: Parameters<typeof matchEvidenceItem>[1] & { typedText: string }) => matchEvidenceItem([fileCheckPart(check, cite.typedText)], cite)[0];

it('câu Tải tệp so chữ người nộp ghi cùng luật, chưa có list nhãn thì lấy tên key', () => {
  const idNumber = { id: 'so', label: 'Số CCCD' };
  expect(matchFileCheck(idNumber, { ...read(cell(0, '079203001234', 'SỐ CCCD')), typedText: '079203001234' })).toBe('match');
  expect(matchFileCheck(idNumber, { ...read(cell(0, '079203001234', 'Số')), typedText: '079203001234' })).toBe('review');
  expect(matchFileCheck({ ...idNumber, labels: ['Số CCCD', 'Số'] }, { ...read(cell(0, '079203001234', 'Số')), typedText: '079203001234' })).toBe('match');
});

it('chữ hiện cho người xem đủ cả box, kể cả nhãn; so khớp chỉ xét giá trị', () => {
  const name = fileCheckPart({ id: 'ten', label: 'Họ tên' }, 'Nguyễn Văn A');
  const box: MachineCell = { row: 0, value: 'Nguyễn Văn A', text: 'Họ tên: Nguyễn Văn A', labels: ['Họ tên'], inTable: false };
  expect(readEvidenceItem([name], read(box)).parts).toEqual([{ match: 'match', machineText: 'Họ tên: Nguyễn Văn A' }]);
  expect(readEvidenceItem([name], read({ ...box, labels: [] })).unassigned).toEqual(['Họ tên: Nguyễn Văn A']);
});

it('chữ điền sẵn: giá trị của box đúng nhãn; không ghép được nhãn thì khung một key lấy cả đoạn', () => {
  const name = fileCheckPart({ id: 'ten', label: 'Họ tên' }, '');
  const birth = fileCheckPart({ id: 'ns', label: 'Ngày sinh', labels: ['Sinh ngày'] }, '');
  const { machineText, cells } = { machineText: 'Họ tên: Nguyễn Văn A ___ Nam', cells: [cell(0, 'Nguyễn Văn A', 'Họ tên'), cell(0, 'Nam')] };
  expect(suggestTypedTexts([name], { machineText, cells })).toEqual(['Nguyễn Văn A']);
  expect(suggestTypedTexts([name], { machineText, cells: [cell(0, 'Nam')] })).toEqual([machineText]);
  expect(suggestTypedTexts([name], { machineText: 'bôi đen' })).toEqual(['bôi đen']);
  // Khung nhiều key: key nào có nhãn thì điền giá trị của nó, không thì để trống; key của câu trả lời thì không phải nhập
  expect(suggestTypedTexts([name, birth], { machineText, cells: [...cells, cell(1, '06/05/1993', 'Sinh ngày')] })).toEqual(['Nguyễn Văn A', '06/05/1993']);
  expect(suggestTypedTexts([name, birth], { machineText, cells })).toEqual(['Nguyễn Văn A', '']);
  expect(suggestTypedTexts([part('7', 'Điểm'), birth], { machineText, cells })).toEqual(['']);
});
