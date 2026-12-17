/* Test dựng thư: thay mã, đổi văn bản có định dạng sang HTML (thoát kí tự đặc biệt), bản chữ thường. */
import { describe, expect, it } from 'vitest';
import { EMAIL_SAMPLE_VALUES, plainTextToRichText, type EmailTagValues, type RichTextDoc } from '@ulaw/shared';
import { buildEmailContent } from './email-content';

/** Dữ liệu mẫu kèm chữ kí. */
const VALUES: EmailTagValues = { ...EMAIL_SAMPLE_VALUES, chu_ki: 'Phòng Đào tạo' };

describe('buildEmailContent', () => {
  it('thay mã ở tiêu đề và nội dung; mã lạ giữ nguyên', () => {
    const content = buildEmailContent('[{ma_don}] {la}', plainTextToRichText('Chào {ho_ten},\n{chu_ki}'), VALUES);
    expect(content.subject).toBe(`[${VALUES.ma_don}] {la}`);
    expect(content.text).toBe(`Chào ${VALUES.ho_ten},\nPhòng Đào tạo`);
    expect(content.html).toContain(`<p style="margin:0;padding:3px 0;">Chào ${VALUES.ho_ten},</p>`);
  });

  it('định dạng chữ, màu, tiêu đề, danh sách, khối con, đường kẻ, bảng thành thẻ HTML', () => {
    const body: RichTextDoc = [
      { type: 'heading', props: { level: 2 }, content: [{ type: 'text', text: 'Kết quả' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'Mã', styles: { bold: true, italic: true } }, { type: 'text', text: '\n{ma_don}', styles: { textColor: 'red' } }] },
      { type: 'numberedListItem', props: { start: 3 }, content: [{ type: 'text', text: 'Một' }], children: [{ type: 'bulletListItem', content: [{ type: 'text', text: 'Con' }] }] },
      { type: 'numberedListItem', content: [{ type: 'text', text: 'Hai' }] },
      { type: 'divider' },
      { type: 'table', content: { type: 'tableContent', columnWidths: [null], rows: [{ cells: [[{ type: 'text', text: '{ho_ten}' }]] }] } },
      { type: 'paragraph', content: [] },
    ];
    const { html, text } = buildEmailContent('x', body, VALUES);
    expect(html).toContain('<h2 style="margin:0;padding:12px 0 3px;font-size:1.3em;line-height:1.35;font-weight:700;">Kết quả</h2>');
    expect(html).toContain(`<em><strong>Mã</strong></em><span style="color:#e03e3e;"><br>${VALUES.ma_don}</span>`);
    expect(html).toContain('>3.</td>');
    expect(html).toContain('>4.</td>');
    expect(html).toContain('<div style="margin-left:22px"><table role="presentation"');
    expect(html).toContain('<hr ');
    expect(html).toContain(`>${VALUES.ho_ten}</td></tr></tbody></table>`);
    expect(html).toContain('<p style="margin:0;padding:3px 0;"><br></p>');
    expect(text).toContain('3. Một\n   - Con\n4. Hai');
  });

  it('chữ có kí tự HTML (kể cả dữ liệu thay vào mã) không thành thẻ', () => {
    const { html } = buildEmailContent('x', plainTextToRichText('<b>{ly_do}</b>'), { ...VALUES, ly_do: '<script>"x" & \'y\'</script>' });
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;b&gt;&lt;script&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/script&gt;&lt;/b&gt;');
  });
});
