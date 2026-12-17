/* Dựng một bức thư từ cấu hình email: thay mã {...} bằng dữ liệu, đổi nội dung (văn bản có định dạng, danh sách khối của BlockNote) sang HTML.
   Kèm bản chữ thường cho trình đọc thư không hiện HTML. Mã chèn vào thư: shared/src/business-rules/email--tags.ts.
   Trình đọc thư bỏ qua CSS ngoài nên mọi kiểu ghi thẳng vào thẻ; khoảng cách khối, thụt khối con giống ô xem trên trang (RichTextView). */
import {
  fillEmailTemplate,
  numberedListIndexes,
  richTextToPlainText,
  tableCellInline,
  type EmailTagValues,
  type RichTextBlock,
  type RichTextColor,
  type RichTextDoc,
  type RichTextInline,
  type RichTextStyles,
} from '@ulaw/shared';

/** Kiểu chữ của cả thư. */
const LETTER_STYLE = 'font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#1f2933';

/** Cỡ chữ tiêu đề theo cấp, như ô xem. */
const HEADING_SIZE: Record<number, string> = { 1: '1.5em', 2: '1.3em', 3: '1.15em', 4: '1em' };

/** Màu chữ / màu nền (bảng màu sáng của BlockNote; thư không đổi theo giao diện tối). */
const LETTER_COLORS: Record<Exclude<RichTextColor, 'default'>, { text: string; background: string }> = {
  gray: { text: '#9b9a97', background: '#ebeced' },
  brown: { text: '#64473a', background: '#e9e5e3' },
  red: { text: '#e03e3e', background: '#fbe4e4' },
  orange: { text: '#d9730d', background: '#f6e9d9' },
  yellow: { text: '#dfab01', background: '#fbf3db' },
  green: { text: '#4d6461', background: '#ddedea' },
  blue: { text: '#0b6e99', background: '#ddebf1' },
  purple: { text: '#6940a5', background: '#eae4f2' },
  pink: { text: '#ad1a72', background: '#f4dfeb' },
};

/** Viền đường kẻ, ô bảng. */
const LINE_COLOR = '#d0d7de';

/** Một bức thư đã dựng xong, sẵn để gửi. */
export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

/**
 * Thoát các kí tự đặc biệt của HTML, để chữ trong thư (kể cả dữ liệu người nộp đơn) không thành thẻ.
 * @param text  chữ thường
 * @returns     chữ an toàn để đặt vào HTML; xuống dòng thành <br>
 */
function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
    .replaceAll('\n', '<br>');
}

/**
 * Kiểu màu chữ, màu nền, căn lề để ghi vào thuộc tính style.
 * @param props  màu chữ, màu nền, căn lề; "default" / "left" / không có: bỏ qua
 * @returns      chuỗi kiểu, vd "color:#e03e3e;"; không có gì thì ""
 */
function colorCss(props: { textColor?: RichTextColor; backgroundColor?: RichTextColor; textAlignment?: string } | undefined): string {
  if (!props) return '';
  const textColor = props.textColor && props.textColor !== 'default' ? `color:${LETTER_COLORS[props.textColor].text};` : '';
  const background = props.backgroundColor && props.backgroundColor !== 'default' ? `background-color:${LETTER_COLORS[props.backgroundColor].background};` : '';
  const align = props.textAlignment && props.textAlignment !== 'left' ? `text-align:${props.textAlignment};` : '';
  return textColor + background + align;
}

/**
 * Thay mã trong mọi khúc chữ của văn bản (cả ô bảng, khối con).
 * Mã phải nằm gọn trong một khúc chữ cùng định dạng (vd cả "{ho_ten}" cùng in đậm); trình soạn giữ nguyên mã khi chèn bằng nút.
 * @param blocks  các khối cần thay
 * @param values  giá trị của từng mã
 * @returns       các khối mới, đã thay mã
 */
function fillBlocks(blocks: readonly RichTextBlock[], values: EmailTagValues): RichTextBlock[] {
  const fillInline = (inline: readonly RichTextInline[]) => inline.map((part) => ({ ...part, text: fillEmailTemplate(part.text, values) }));
  return blocks.map((block) => {
    let content = block.content;
    if (Array.isArray(content)) content = fillInline(content);
    else if (content) {
      const rows = content.rows.map((row) => ({ cells: row.cells.map((cell) => (Array.isArray(cell) ? fillInline(cell) : { ...cell, content: fillInline(cell.content) })) }));
      content = { ...content, rows };
    }
    return { ...block, content, children: block.children && fillBlocks(block.children, values) };
  });
}

/**
 * Các khúc chữ thành HTML: thoát kí tự, rồi bọc định dạng.
 * @param inline  các khúc chữ đã thay mã
 * @returns       đoạn HTML; không có chữ thì <br> để giữ một dòng
 */
function inlineHtml(inline: readonly RichTextInline[]): string {
  if (!inline.length) return '<br>';
  return inline
    .map((part) => {
      const styles: RichTextStyles = part.styles ?? {};
      let html = escapeHtml(part.text);
      if (styles.bold) html = `<strong>${html}</strong>`;
      if (styles.italic) html = `<em>${html}</em>`;
      if (styles.underline) html = `<u>${html}</u>`;
      if (styles.strike) html = `<s>${html}</s>`;
      const color = colorCss(styles);
      return color ? `<span style="${color}">${html}</span>` : html;
    })
    .join('');
}

/**
 * Bảng thành HTML.
 * @param block  khối bảng
 * @returns      thẻ <table>
 */
function tableHtml(block: RichTextBlock): string {
  const table = block.content && !Array.isArray(block.content) ? block.content : null;
  if (!table) return '';
  const rows = table.rows.map((row) => {
    const cells = row.cells.map((cell) => {
      const cellCss = colorCss(Array.isArray(cell) ? undefined : cell.props);
      return `<td style="border:1px solid ${LINE_COLOR};padding:5px 10px;vertical-align:top;${cellCss}">${inlineHtml(tableCellInline(cell))}</td>`;
    });
    return `<tr>${cells.join('')}</tr>`;
  });
  return `<table style="border-collapse:collapse;margin:3px 0"><tbody>${rows.join('')}</tbody></table>`;
}

/**
 * Một dãy khối anh em và khối con thành HTML.
 * Danh sách: dấu • / số đứng ở cột riêng (bảng một hàng, trình đọc thư nào cũng giữ đúng); khối thu gọn hiện mở sẵn (thư không bấm được).
 * @param blocks  các khối đã thay mã
 * @returns       đoạn HTML
 */
function blocksHtml(blocks: readonly RichTextBlock[]): string {
  const numbers = numberedListIndexes(blocks);
  return blocks
    .map((block, index) => {
      const inline = Array.isArray(block.content) ? block.content : [];
      const children = block.children?.length ? `<div style="margin-left:22px">${blocksHtml(block.children)}</div>` : '';
      const blockCss = colorCss(block.props);

      // Nội dung riêng của khối
      let own: string;
      if (block.type === 'divider') {
        own = `<hr style="border:0;border-top:1px solid ${LINE_COLOR};margin:12px 0">`;
      } else if (block.type === 'table') {
        own = tableHtml(block);
      } else if (block.type === 'heading') {
        const level = block.props?.level ?? 1;
        own = `<h${level} style="margin:0;padding:12px 0 3px;font-size:${HEADING_SIZE[level]};line-height:1.35;font-weight:700;${blockCss}">${inlineHtml(inline)}</h${level}>`;
      } else if (block.type === 'bulletListItem' || block.type === 'numberedListItem') {
        const marker = block.type === 'bulletListItem' ? '•' : `${numbers[index]}.`;
        own =
          `<table role="presentation" style="border-collapse:collapse"><tr>` +
          `<td style="padding:3px 4px 3px 0;vertical-align:top;min-width:18px;color:#6b7280">${marker}</td>` +
          `<td style="padding:3px 0;vertical-align:top;${blockCss}">${inlineHtml(inline)}</td></tr></table>`;
      } else {
        own = `<p style="margin:0;padding:3px 0;${blockCss}">${inlineHtml(inline)}</p>`;
      }
      return own + children;
    })
    .join('');
}

/**
 * Dựng bức thư: thay mã trong tiêu đề và nội dung, đổi nội dung sang HTML và chữ thường.
 * @param subject  tiêu đề có mã, vd '[{ma_don}] Đã nhận đơn'
 * @param body     nội dung có mã (văn bản có định dạng)
 * @param values   giá trị của từng mã
 * @returns        tiêu đề, HTML, chữ thường của thư
 */
export function buildEmailContent(subject: string, body: RichTextDoc, values: EmailTagValues): EmailContent {
  const filledBody = fillBlocks(body, values);
  return {
    subject: fillEmailTemplate(subject, values),
    html: `<div style="${LETTER_STYLE}">${blocksHtml(filledBody)}</div>`,
    text: richTextToPlainText(filledBody),
  };
}
