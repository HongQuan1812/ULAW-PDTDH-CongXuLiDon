import { describe, expect, it } from 'vitest';
import { EMPTY_RICH_TEXT_DOC, RichTextDocSchema, isRichTextEmpty, plainTextToRichText, richTextToPlainText, type RichTextDoc } from './rich-text';

const sampleDoc: RichTextDoc = [
  { type: 'heading', props: { level: 4 }, content: [{ type: 'text', text: 'Lưu ý' }] },
  { type: 'bulletListItem', content: [{ type: 'text', text: 'Mục một' }], children: [{ type: 'bulletListItem', content: [{ type: 'text', text: 'Mục con' }] }] },
  { type: 'paragraph', content: [{ type: 'text', text: 'đậm', styles: { bold: true, underline: true, textColor: 'red', backgroundColor: 'yellow' } }] },
  { type: 'divider' },
  { type: 'toggleListItem', content: [{ type: 'text', text: 'Bấm để mở' }], children: [{ type: 'paragraph', content: [{ type: 'text', text: 'bên trong' }] }] },
  {
    type: 'table',
    content: {
      type: 'tableContent',
      columnWidths: [null, 120],
      rows: [{ cells: [{ type: 'tableCell', content: [{ type: 'text', text: 'Tên' }] }, [{ type: 'text', text: 'Hạn' }]] }],
    },
  },
];

describe('RichTextDocSchema', () => {
  it('nhận tiêu đề H4, danh sách lồng nhau, màu, đường kẻ, khối thu gọn, bảng', () => {
    expect(RichTextDocSchema.safeParse(sampleDoc).success).toBe(true);
  });

  it('nhận văn bản trống', () => {
    expect(RichTextDocSchema.safeParse(EMPTY_RICH_TEXT_DOC).success).toBe(true);
  });

  it('từ chối gốc không phải danh sách khối (vd JSON của trình soạn cũ)', () => {
    expect(RichTextDocSchema.safeParse({ type: 'doc', content: [] }).success).toBe(false);
  });

  it('từ chối loại khối lạ, liên kết, màu lạ, tiêu đề H5', () => {
    expect(RichTextDocSchema.safeParse([{ type: 'image' }]).success).toBe(false);
    expect(RichTextDocSchema.safeParse([{ type: 'paragraph', content: [{ type: 'link', href: 'https://a.vn', content: [] }] }]).success).toBe(false);
    expect(RichTextDocSchema.safeParse([{ type: 'paragraph', content: [{ type: 'text', text: 'a', styles: { textColor: 'url(x)' } }] }]).success).toBe(false);
    expect(RichTextDocSchema.safeParse([{ type: 'heading', props: { level: 5 } }]).success).toBe(false);
  });

  it('bỏ thuộc tính lạ khi kiểm (vd id của khối)', () => {
    expect(RichTextDocSchema.parse([{ id: 'x1', type: 'paragraph', props: { onclick: 'a' }, content: [] }])).toEqual([{ type: 'paragraph', props: {}, content: [] }]);
  });
});

describe('richTextToPlainText', () => {
  it('mỗi khối một dòng, danh sách có dấu đầu dòng / số thứ tự, khối con thụt vào, hàng bảng nối bằng |', () => {
    expect(richTextToPlainText(sampleDoc)).toBe('Lưu ý\n- Mục một\n  - Mục con\nđậm\n- Bấm để mở\n  bên trong\nTên | Hạn');
  });

  it('danh sách số đếm tiếp khi liền nhau, đếm lại khi có khối khác chen vào', () => {
    const item = (text: string) => ({ type: 'numberedListItem' as const, content: [{ type: 'text' as const, text }] });
    const doc: RichTextDoc = [item('a'), item('b'), { type: 'paragraph', content: [{ type: 'text', text: 'chen' }] }, item('c')];
    expect(richTextToPlainText(doc)).toBe('1. a\n2. b\nchen\n1. c');
  });

  it('văn bản trống cho chuỗi rỗng', () => {
    expect(richTextToPlainText(EMPTY_RICH_TEXT_DOC)).toBe('');
  });
});

describe('isRichTextEmpty', () => {
  it('trống khi không có chữ hoặc chỉ có khoảng trắng, đường kẻ', () => {
    expect(isRichTextEmpty(EMPTY_RICH_TEXT_DOC)).toBe(true);
    expect(isRichTextEmpty(plainTextToRichText('   '))).toBe(true);
    expect(isRichTextEmpty([{ type: 'divider' }, { type: 'paragraph', content: [] }])).toBe(true);
    expect(isRichTextEmpty(plainTextToRichText('có chữ'))).toBe(false);
  });

  it('có chữ ở khối con hoặc ô bảng thì không trống', () => {
    expect(isRichTextEmpty([{ type: 'paragraph', content: [], children: [{ type: 'paragraph', content: [{ type: 'text', text: 'x' }] }] }])).toBe(false);
    expect(isRichTextEmpty(sampleDoc.slice(5))).toBe(false);
  });
});

describe('plainTextToRichText', () => {
  it('mỗi dòng thành một đoạn; chuỗi rỗng cho văn bản trống', () => {
    expect(plainTextToRichText('a\n\nb')).toEqual([
      { type: 'paragraph', content: [{ type: 'text', text: 'a' }] },
      { type: 'paragraph', content: [] },
      { type: 'paragraph', content: [{ type: 'text', text: 'b' }] },
    ]);
    expect(plainTextToRichText('')).toEqual(EMPTY_RICH_TEXT_DOC);
  });
});
