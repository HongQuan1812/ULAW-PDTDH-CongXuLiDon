import { describe, expect, test } from 'vitest';
import { FormSectionSchema } from '@ulaw/shared';
import { formFilesOf, whyNotReusable } from './formFiles';

const rules = { accept: ['pdf', 'jpg'], maxMB: 1 };
const sections = [
  FormSectionSchema.parse({
    id: 's',
    title: 'Đơn',
    questions: [
      { id: 'giay', type: 'file', label: 'Giấy tờ', ...rules },
      { id: 'ten', type: 'text', label: 'Tên', evidence: { hasKeys: true, answerKey: { labels: ['Họ tên'] }, ...rules } },
      { id: 'lop', type: 'text', label: 'Lớp', evidence: { hasKeys: false, ...rules } },
    ],
  }),
];
const file = (id: string, name = `${id}.jpg`, sizeBytes = 9) => ({ id, name, sizeBytes });

describe('formFilesOf', () => {
  test('gom tệp mọi câu, tệp dùng chung tính một lần, bỏ đoạn trích; câu phải trích nào dùng thì tệp đã đo', () => {
    const cite = { kind: 'text' as const, keys: ['ten'], page: 1, quote: 'A', occurrence: 0, machineText: 'A' };
    const content = { answers: { giay: [file('a'), file('b')] }, evidence: { ten: [{ ...file('a'), cites: [cite] }], lop: [file('a'), file('c')] } };
    expect(formFilesOf(sections, content)).toEqual([
      { ...file('a'), measured: true },
      { ...file('b'), measured: false },
      { ...file('c'), measured: false },
    ]);
  });
});

describe('whyNotReusable', () => {
  const reasonOf = (id: string, name?: string, sizeBytes?: number) => whyNotReusable({ ...file(id, name, sizeBytes), measured: false }, rules, [file('a')]);
  test('đang dùng, sai đuôi, quá dung lượng, trùng tên thì không lấy được; còn lại lấy được', () => {
    expect(reasonOf('a')).toBe('Đang dùng');
    expect(reasonOf('b', 'b.docx')).toBe('Chỉ nhận PDF · JPG');
    expect(reasonOf('b', 'b.jpg', 2 * 1024 * 1024)).toBe('Quá 1 MB');
    expect(reasonOf('b', 'a.jpg')).toBe('Trùng tên tệp đang dùng');
    expect(reasonOf('b')).toBe('');
  });
});
