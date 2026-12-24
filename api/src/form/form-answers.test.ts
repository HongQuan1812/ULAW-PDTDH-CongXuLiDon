import { describe, expect, it, vi } from 'vitest';
import type { BoxCite, FileRef, FormAnswers, FormSection, TextCite } from '@ulaw/shared';
import { mergeAnswers, withMachineTexts } from './form-answers';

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
          { id: 'ho-ten', label: 'Họ tên', kind: 'text' },
          { id: 'so-cccd', label: 'Số CCCD', kind: 'number' },
        ],
      },
    ],
  },
] as unknown as FormSection[];

const boxCite = (box: BoxCite['box'], machineText = 'TRÌNH DUYỆT GỬI'): BoxCite => ({ checkId: 'so-cccd', kind: 'box', page: 1, box, turn: 0, machineText, typedText: '079' });
const textCite = (quote: string, machineText = 'TRÌNH DUYỆT GỬI'): TextCite => ({ checkId: 'ho-ten', kind: 'text', page: 2, quote, occurrence: 0, machineText, typedText: quote });
const fileRef = (id: string, cites?: FileRef['cites']): FileRef => ({ id, name: `${id}.pdf`, sizeBytes: 1, ...(cites ? { cites } : {}) });

describe('withMachineTexts', () => {
  it('thay chữ máy trình duyệt gửi bằng chữ máy chủ đọc; tệp không có đoạn trích giữ nguyên', async () => {
    const readMachineText = vi.fn(async (_file: FileRef, cite: BoxCite | TextCite) => (cite.kind === 'box' ? '079 2O3' : cite.quote));
    const answers: FormAnswers = { 'giay-to': [fileRef('local-1', [boxCite([10, 10, 20, 5]), textCite('Nguyễn Văn A')]), fileRef('local-2')] };

    const checked = await withMachineTexts(SECTIONS, answers, {}, readMachineText);
    const [first, second] = checked['giay-to'] as FileRef[];
    expect(first!.cites!.map((cite) => cite.machineText)).toEqual(['079 2O3', 'Nguyễn Văn A']);
    expect(second).toEqual(fileRef('local-2'));
    expect(readMachineText).toHaveBeenCalledTimes(2);
  });

  it('sửa đơn: đoạn trích không đổi chỗ giữ chữ máy cũ, đổi khung thì đọc lại', async () => {
    const oldAnswers: FormAnswers = { 'giay-to': [fileRef('file-1', [boxCite([10, 10, 20, 5], 'CŨ'), textCite('Nguyễn Văn A', 'Nguyễn Văn A')])] };
    const answers: FormAnswers = { 'giay-to': [fileRef('file-1', [boxCite([12, 10, 20, 5]), textCite('Nguyễn Văn A')])] };
    const readMachineText = vi.fn(async () => 'MỚI');

    const checked = await withMachineTexts(SECTIONS, answers, oldAnswers, readMachineText);
    expect((checked['giay-to'] as FileRef[])[0]!.cites!.map((cite) => cite.machineText)).toEqual(['MỚI', 'Nguyễn Văn A']);
    expect(readMachineText).toHaveBeenCalledTimes(1);
  });
});

describe('mergeAnswers', () => {
  it('tệp đã lưu và tệp mới lấy thông tin ở máy chủ, đoạn trích theo câu trả lời mới; hết đoạn trích thì bỏ cites', () => {
    const oldAnswers: FormAnswers = { 'giay-to': [fileRef('file-1', [textCite('Cũ', 'Cũ')]), fileRef('file-2', [textCite('Bỏ', 'Bỏ')])] };
    const answers: FormAnswers = {
      'giay-to': [{ ...fileRef('file-1', [textCite('Mới', 'Mới')]), name: 'doi-ten.pdf' }, fileRef('file-2'), fileRef('local-1', [boxCite([0, 0, 10, 10], '079')])],
    };
    const saved = new Map([['local-1', { id: 'file-3', name: 'Ảnh.jpg', sizeBytes: 9 }]]);

    expect(mergeAnswers(SECTIONS, answers, oldAnswers, saved)['giay-to']).toEqual([
      fileRef('file-1', [textCite('Mới', 'Mới')]),
      fileRef('file-2'),
      { id: 'file-3', name: 'Ảnh.jpg', sizeBytes: 9, cites: [boxCite([0, 0, 10, 10], '079')] },
    ]);
  });
});
