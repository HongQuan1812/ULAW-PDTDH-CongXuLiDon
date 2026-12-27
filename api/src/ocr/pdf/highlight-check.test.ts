import PizZip from 'pizzip';
import { describe, expect, it } from 'vitest';
import { containsQuote, docxText } from './highlight-check';

/**
 * Dựng một tệp .docx tối giản.
 * @param bodyXml    các đoạn <w:p> của thân văn bản
 * @param headerXml  các đoạn của đầu trang; không có: bỏ trống
 * @returns          nội dung tệp
 */
function makeDocx(bodyXml: string, headerXml?: string): Buffer {
  const zip = new PizZip();
  const namespace = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  zip.file('word/document.xml', `<?xml version="1.0"?><w:document ${namespace}><w:body>${bodyXml}</w:body></w:document>`);
  if (headerXml) zip.file('word/header1.xml', `<?xml version="1.0"?><w:hdr ${namespace}>${headerXml}</w:hdr>`);
  return zip.generate({ type: 'nodebuffer' });
}

describe('docxText', () => {
  it('lấy chữ thân văn bản, đầu trang; chữ một đoạn bị chia nhiều mảnh vẫn liền; đổi kí tự XML viết thay', () => {
    const docx = makeDocx(
      '<w:p><w:r><w:t>Họ tên: Nguyễn </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Văn A</w:t></w:r></w:p><w:p><w:r><w:t>R&amp;D &#273;&#x1ED3;ng</w:t></w:r></w:p>',
      '<w:p><w:r><w:t>TRƯỜNG ĐH LUẬT</w:t></w:r></w:p>',
    );
    const text = docxText(docx);
    expect(text).toContain('Họ tên: Nguyễn Văn A\nR&D đồng');
    expect(text).toContain('TRƯỜNG ĐH LUẬT');
  });

  it('không phải .docx: rỗng', () => {
    expect(docxText(Buffer.from('%PDF-1.7'))).toBe('');
  });
});

describe('containsQuote', () => {
  it('so bỏ khoảng trắng, xuống dòng; dấu viết kiểu tổ hợp vẫn khớp', () => {
    expect(containsQuote('Nguyễn Văn\nA', 'Họ tên: Nguyễn  Văn A, sinh năm')).toBe(true);
    expect(containsQuote('Nguyê\u0303n', 'Nguyễn')).toBe(true);
    expect(containsQuote('Nguyễn Văn B', 'Họ tên: Nguyễn Văn A')).toBe(false);
    expect(containsQuote('  ', 'abc')).toBe(false);
  });
});
