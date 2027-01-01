import { describe, expect, it, vi } from 'vitest';
import type { BoxCite, EvidenceCite, EvidenceFile, FileRef, FormAnswers, FormEvidence, FormSection, TextCite } from '@ulaw/shared';
import type { AnyCite } from '../ocr/cite-reader.service';
import { formFilesIn, mergeContent, withMachineTexts } from './form-answers';

/** Một phần gồm câu tải tệp 'giay-to' có hai thông tin cần xác minh. */
const SECTIONS = [
  {
    id: 'phan-1',
    title: 'Giấy tờ',
    main: false,
    questions: [
      {
        id: 'giay-to',
        type: 'file',
        label: 'Giấy tờ',
        required: true,
        accept: ['pdf', 'jpg'],
        maxMB: 10,
        checks: [
          { id: 'ho-ten', label: 'Họ tên' },
          { id: 'so-cccd', label: 'Số CCCD' },
        ],
      },
    ],
  },
] as unknown as FormSection[];

const boxCite = (box: BoxCite['box'], machineText = 'TRÌNH DUYỆT GỬI'): BoxCite => ({ checkId: 'so-cccd', kind: 'box', page: 1, box, turn: 0, machineText, typedText: '079' });
const textCite = (quote: string, machineText = 'TRÌNH DUYỆT GỬI'): TextCite => ({ checkId: 'ho-ten', kind: 'text', page: 2, quote, occurrence: 0, machineText, typedText: quote });
const fileRef = (id: string, cites?: FileRef['cites']): FileRef => ({ id, name: `${id}.pdf`, sizeBytes: 1, ...(cites ? { cites } : {}) });
const content = (answers: FormAnswers, evidence: FormEvidence = {}) => ({ answers, evidence });

/** Đoạn trích minh chứng và tệp minh chứng. */
const evidenceCite = (box: BoxCite['box'], machine: Pick<EvidenceCite, 'machineText' | 'cells'> = { machineText: 'TRÌNH DUYỆT GỬI' }): EvidenceCite => ({ kind: 'box', keys: ['diem'], page: 1, box, turn: 0, ...machine });
const evidenceFile = (id: string, cites?: EvidenceCite[]): EvidenceFile => ({ id, name: `${id}.pdf`, sizeBytes: 1, ...(cites && { cites }) });

describe('withMachineTexts', () => {
  it('thay chữ máy trình duyệt gửi bằng chữ máy chủ đọc; tệp không có đoạn trích giữ nguyên', async () => {
    const readMachineText = vi.fn(async (_fileId: string, cite: AnyCite) => ({ text: cite.kind === 'box' ? '079 2O3' : cite.quote }));
    const answers: FormAnswers = { 'giay-to': [fileRef('local-1', [boxCite([10, 10, 20, 5]), textCite('Nguyễn Văn A')]), fileRef('local-2')] };

    const checked = await withMachineTexts(SECTIONS, content(answers), content({}), readMachineText);
    const [first, second] = checked.answers['giay-to'] as FileRef[];
    expect(first!.cites!.map((cite) => cite.machineText)).toEqual(['079 2O3', 'Nguyễn Văn A']);
    expect(second).toEqual(fileRef('local-2'));
    expect(readMachineText).toHaveBeenCalledTimes(2);
  });

  it('sửa đơn: đoạn trích không đổi chỗ giữ chữ máy cũ, đổi khung thì đọc lại', async () => {
    const oldAnswers: FormAnswers = { 'giay-to': [fileRef('file-1', [boxCite([10, 10, 20, 5], 'CŨ'), textCite('Nguyễn Văn A', 'Nguyễn Văn A')])] };
    const answers: FormAnswers = { 'giay-to': [fileRef('file-1', [boxCite([12, 10, 20, 5]), textCite('Nguyễn Văn A')])] };
    const readMachineText = vi.fn(async () => ({ text: 'MỚI' }));

    const checked = await withMachineTexts(SECTIONS, content(answers), content(oldAnswers), readMachineText);
    expect((checked.answers['giay-to'] as FileRef[])[0]!.cites!.map((cite) => cite.machineText)).toEqual(['MỚI', 'Nguyễn Văn A']);
    expect(readMachineText).toHaveBeenCalledTimes(1);
  });

  it('minh chứng: thay chữ máy, giữ chữ người nộp nhập cho key người soạn thêm', async () => {
    const typed = { ...evidenceCite([10, 10, 20, 5]), typedTexts: { 'them-qd': '12/QĐ' } };
    const checked = await withMachineTexts(SECTIONS, content({}, { diem: [evidenceFile('local-1', [typed])] }), content({}), async () => ({ text: '13/QĐ' }));
    expect(checked.evidence['diem']![0]!.cites![0]).toMatchObject({ machineText: '13/QĐ', typedTexts: { 'them-qd': '12/QĐ' } });
  });

  it('câu tải tệp cũng lưu các ô của máy chủ, bỏ ô trình duyệt gửi', async () => {
    const cells = [{ row: 0, value: '079', labels: ['Số CCCD'], inTable: false }];
    const answers: FormAnswers = { 'giay-to': [fileRef('local-1', [{ ...boxCite([10, 10, 20, 5]), cells: [{ ...cells[0]!, value: 'BỊA' }] }])] };
    const checked = await withMachineTexts(SECTIONS, content(answers), content({}), async () => ({ text: '079', cells }));
    expect((checked.answers['giay-to'] as FileRef[])[0]!.cites).toEqual([{ ...boxCite([10, 10, 20, 5]), machineText: '079', cells }]);
  });

  it('minh chứng: chữ và các ô lấy của máy chủ; đoạn không đổi chỗ giữ cả chữ lẫn ô cũ; bôi đen thì không có ô', async () => {
    const old = { machineText: 'CŨ', cells: [{ row: 0, value: 'CŨ', labels: ['Điểm'], inTable: false }] };
    const read = { text: 'MỚI', cells: [{ row: 0, value: 'MỚI', labels: ['Điểm'], inTable: false }] };
    const sentCells = { machineText: 'BỊA', cells: [{ row: 0, value: 'BỊA', labels: ['BỊA'], inTable: false }] };
    const quote: EvidenceCite = { kind: 'text', keys: ['ten'], page: 1, quote: 'An', occurrence: 0, ...sentCells };
    const readMachine = vi.fn(async (_fileId: string, cite: AnyCite) => (cite.kind === 'box' ? read : { text: cite.quote }));

    const { evidence } = await withMachineTexts(
      SECTIONS,
      content({}, { d: [evidenceFile('file-1', [evidenceCite([10, 10, 20, 5], sentCells), evidenceCite([50, 10, 20, 5], sentCells), quote])] }),
      content({}, { d: [evidenceFile('file-1', [evidenceCite([10, 10, 20, 5], old)])] }),
      readMachine,
    );
    const { cells: _sent, ...bareQuote } = quote;
    expect(evidence['d']![0]!.cites).toEqual([
      evidenceCite([10, 10, 20, 5], old),
      evidenceCite([50, 10, 20, 5], { machineText: read.text, cells: read.cells }),
      { ...bareQuote, machineText: 'An' },
    ]);
    expect(readMachine).toHaveBeenCalledTimes(2);
  });

  it('một tệp dùng ở hai câu: mỗi câu giữ chữ máy cũ của đoạn trích câu đó', async () => {
    const first = evidenceFile('file-1', [evidenceCite([10, 10, 20, 5], { machineText: 'CÂU 1' })]);
    const second = evidenceFile('file-1', [evidenceCite([50, 10, 20, 5], { machineText: 'CÂU 2' })]);
    const readMachine = vi.fn(async () => ({ text: 'ĐỌC LẠI' }));
    const { evidence } = await withMachineTexts(SECTIONS, content({}, { a: [first], b: [second] }), content({}, { a: [first], b: [second] }), readMachine);
    expect(evidence).toEqual({ a: [first], b: [second] });
    expect(readMachine).not.toHaveBeenCalled();
  });
});

describe('mergeContent', () => {
  it('một tệp mới dùng ở hai câu: lưu thành một tệp, mỗi câu giữ đoạn trích riêng', () => {
    const saved = new Map([['local-1', { id: 'file-3', name: 'Ảnh.jpg', sizeBytes: 9 }]]);
    const cite = evidenceCite([10, 10, 20, 5], { machineText: '8.4' });
    const merged = mergeContent(SECTIONS, content({}, { a: [evidenceFile('local-1', [cite])], b: [evidenceFile('local-1')] }), content({}), saved);
    const stored = { id: 'file-3', name: 'Ảnh.jpg', sizeBytes: 9 };
    expect(merged.evidence).toEqual({ a: [{ ...stored, cites: [cite] }], b: [stored] });
  });

  it('tệp đã lưu và tệp mới lấy thông tin ở máy chủ, đoạn trích theo câu trả lời mới; hết đoạn trích thì bỏ cites', () => {
    const oldAnswers: FormAnswers = { 'giay-to': [fileRef('file-1', [textCite('Cũ', 'Cũ')]), fileRef('file-2', [textCite('Bỏ', 'Bỏ')])] };
    const answers: FormAnswers = {
      'giay-to': [{ ...fileRef('file-1', [textCite('Mới', 'Mới')]), name: 'doi-ten.pdf' }, fileRef('file-2'), fileRef('local-1', [boxCite([0, 0, 10, 10], '079')])],
    };
    const saved = new Map([['local-1', { id: 'file-3', name: 'Ảnh.jpg', sizeBytes: 9 }]]);

    expect(mergeContent(SECTIONS, content(answers), content(oldAnswers), saved).answers['giay-to']).toEqual([
      fileRef('file-1', [textCite('Mới', 'Mới')]),
      fileRef('file-2'),
      { id: 'file-3', name: 'Ảnh.jpg', sizeBytes: 9, cites: [boxCite([0, 0, 10, 10], '079')] },
    ]);
  });

  it('minh chứng: tệp nào cũng lấy thông tin ở máy chủ; câu không gửi nữa thì mất', () => {
    const old = content({}, { d: [evidenceFile('file-1')], bo: [evidenceFile('file-2')] });
    const sent = content({}, { d: [{ ...evidenceFile('file-1', []), name: 'doi-ten.pdf' }, evidenceFile('local-1', [evidenceCite([0, 0, 10, 10])])] });
    const saved = new Map([['local-1', { id: 'file-3', name: 'Ảnh.jpg', sizeBytes: 9 }]]);

    const merged = mergeContent(SECTIONS, sent, old, saved);
    expect(merged.evidence).toEqual({ d: [evidenceFile('file-1'), { id: 'file-3', name: 'Ảnh.jpg', sizeBytes: 9, cites: [evidenceCite([0, 0, 10, 10])] }] });
    expect(formFilesIn(SECTIONS, merged).map((file) => file.id)).toEqual(['file-1', 'file-3']);
  });
});
