/* Văn bản có định dạng, soạn theo khối như Notion (trình soạn BlockNote ở web/src/components/rich-text/): mỗi dòng một khối, khối có thể chứa khối con (Tab).
   Lưu dạng danh sách khối của BlockNote: khối thông báo của loại đơn, câu trả lời Đoạn văn, ghi chú của đơn, nội dung thư (Cấu hình email).
   Chỉ nhận các loại khối, định dạng trình soạn đang bật, để máy chủ không lưu nội dung lạ rồi trả về cho người khác xem; thuộc tính lạ bị bỏ khi kiểm.
   Thêm loại khối / định dạng mới: thêm vào các danh sách bên dưới và bật ở web/src/components/rich-text/richTextSchema.ts. */
import { z } from 'zod';

/** Các loại khối: đoạn, tiêu đề (H1–H4), gạch đầu dòng, danh sách số, khối thu gọn ▸, đường kẻ, bảng. */
export const RICH_TEXT_BLOCK_TYPES = ['paragraph', 'heading', 'bulletListItem', 'numberedListItem', 'toggleListItem', 'divider', 'table'] as const;
export type RichTextBlockType = (typeof RICH_TEXT_BLOCK_TYPES)[number];

/** Các cấp tiêu đề: "# " đến "#### ". */
export const RICH_TEXT_HEADING_LEVELS = [1, 2, 3, 4] as const;

/** Màu chữ, màu nền (bảng màu của BlockNote); "default" là không tô. */
export const RICH_TEXT_COLORS = ['default', 'gray', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink'] as const;
export type RichTextColor = (typeof RICH_TEXT_COLORS)[number];

const ColorSchema = z.enum(RICH_TEXT_COLORS);

/** Định dạng của một khúc chữ: đậm, nghiêng, gạch chân, gạch ngang, màu chữ, màu nền. */
const RichTextStylesSchema = z.object({
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  underline: z.boolean().optional(),
  strike: z.boolean().optional(),
  textColor: ColorSchema.optional(),
  backgroundColor: ColorSchema.optional(),
});
export type RichTextStyles = z.infer<typeof RichTextStylesSchema>;

/** Một khúc chữ cùng định dạng. "\n" trong chữ là xuống dòng trong khối (Shift+Enter). Không lưu liên kết: đường dẫn lúc hiện mới thành liên kết. */
const RichTextInlineSchema = z.object({ type: z.literal('text'), text: z.string(), styles: RichTextStylesSchema.optional() });
export type RichTextInline = z.infer<typeof RichTextInlineSchema>;

/** Một ô của bảng: chữ, kèm màu, căn lề của ô. */
const RichTextTableCellSchema = z.object({
  type: z.literal('tableCell'),
  props: z.object({ backgroundColor: ColorSchema.optional(), textColor: ColorSchema.optional(), textAlignment: z.enum(['left', 'center', 'right', 'justify']).optional() }).optional(),
  content: z.array(RichTextInlineSchema),
});
export type RichTextTableCell = z.infer<typeof RichTextTableCellSchema>;

/** Nội dung của khối bảng: các hàng, mỗi hàng các ô; độ rộng cột (px, trống = mặc định). */
const RichTextTableSchema = z.object({
  type: z.literal('tableContent'),
  columnWidths: z.array(z.number().nullable().optional()),
  rows: z.array(z.object({ cells: z.array(z.union([RichTextTableCellSchema, z.array(RichTextInlineSchema)])) })),
});
export type RichTextTable = z.infer<typeof RichTextTableSchema>;

/** Thuộc tính của khối; thuộc tính không có là giá trị mặc định. */
const RichTextBlockPropsSchema = z.object({
  textColor: ColorSchema.optional(),
  backgroundColor: ColorSchema.optional(),
  textAlignment: z.enum(['left', 'center', 'right', 'justify']).optional(),
  /** Cấp tiêu đề */
  level: z.union(RICH_TEXT_HEADING_LEVELS.map((level) => z.literal(level))).optional(),
  /** Tiêu đề thu gọn được (▸) */
  isToggleable: z.boolean().optional(),
  /** Số bắt đầu của danh sách số */
  start: z.number().int().optional(),
});

/** Một khối. */
export interface RichTextBlock {
  type: RichTextBlockType;
  props?: z.infer<typeof RichTextBlockPropsSchema>;
  /** Chữ của khối; bảng: các hàng; đường kẻ: không có */
  content?: RichTextInline[] | RichTextTable;
  /** Khối con (thụt vào bằng Tab) */
  children?: RichTextBlock[];
}

const RichTextBlockSchema: z.ZodType<RichTextBlock> = z.lazy(() =>
  z.object({
    type: z.enum(RICH_TEXT_BLOCK_TYPES),
    props: RichTextBlockPropsSchema.optional(),
    content: z.union([z.array(RichTextInlineSchema), RichTextTableSchema]).optional(),
    children: z.array(RichTextBlockSchema).optional(),
  }),
);

/** Cả văn bản: danh sách khối. */
export const RichTextDocSchema = z.array(RichTextBlockSchema);
export type RichTextDoc = RichTextBlock[];

/** Văn bản trống. */
export const EMPTY_RICH_TEXT_DOC: RichTextDoc = [];

/**
 * Chữ của các khúc chữ nối liền.
 * @param inline  các khúc chữ
 * @returns       chữ; xuống dòng trong khối giữ "\n"
 */
function inlineText(inline: readonly RichTextInline[]): string {
  return inline.map((part) => part.text).join('');
}

/**
 * Các khúc chữ của một ô bảng (ô có thể là ô đầy đủ hoặc chỉ danh sách khúc chữ).
 * @param cell  ô bảng
 * @returns     các khúc chữ
 */
export function tableCellInline(cell: RichTextTableCell | RichTextInline[]): RichTextInline[] {
  return Array.isArray(cell) ? cell : cell.content;
}

/**
 * Số thứ tự của từng khối danh sách số trong một dãy khối anh em: dãy liền nhau đếm tiếp, khối khác chen vào thì đếm lại (như BlockNote).
 * @param blocks  các khối anh em
 * @returns       số thứ tự theo vị trí khối; khối không phải danh sách số: 0
 */
export function numberedListIndexes(blocks: readonly RichTextBlock[]): number[] {
  let current = 0;
  return blocks.map((block, index) => {
    if (block.type !== 'numberedListItem') return 0;
    const continues = index > 0 && blocks[index - 1]?.type === 'numberedListItem';
    current = !continues || block.props?.start !== undefined ? (block.props?.start ?? 1) : current + 1;
    return current;
  });
}

/**
 * Các dòng chữ của một dãy khối anh em và khối con của chúng.
 * @param blocks  các khối anh em
 * @param indent  khoảng thụt đầu dòng của cấp này
 * @returns       các dòng chữ
 */
function blockLines(blocks: readonly RichTextBlock[], indent: string): string[] {
  const numbers = numberedListIndexes(blocks);
  return blocks.flatMap((block, index) => {
    const prefix = block.type === 'bulletListItem' || block.type === 'toggleListItem' ? '- ' : block.type === 'numberedListItem' ? `${numbers[index]}. ` : '';
    let own: string[] = [];
    if (block.type === 'table' && block.content && !Array.isArray(block.content)) {
      own = block.content.rows.map((row) => row.cells.map((cell) => inlineText(tableCellInline(cell))).join(' | '));
    } else if (block.type !== 'divider') {
      own = inlineText(Array.isArray(block.content) ? block.content : []).split('\n').map((line, lineIndex) => (lineIndex === 0 ? prefix : ' '.repeat(prefix.length)) + line);
    }
    return [...own.map((line) => indent + line), ...blockLines(block.children ?? [], indent + ' '.repeat(Math.max(prefix.length, 2)))];
  });
}

/**
 * Văn bản có định dạng thành chữ thường, để điền vào file Word, thư dạng chữ thường, thống kê, kiểm tra "có trả lời chưa".
 * @param doc  văn bản có định dạng
 * @returns    chữ, mỗi khối một dòng; danh sách có "- " hoặc "1. " đầu dòng, khối con thụt vào; hàng bảng nối ô bằng " | "; trống thì ""
 */
export function richTextToPlainText(doc: RichTextDoc): string {
  return blockLines(doc, '').join('\n').trim();
}

/**
 * Văn bản có định dạng có trống không (không có chữ nào ngoài khoảng trắng; chỉ có đường kẻ cũng là trống).
 * @param doc  văn bản có định dạng
 * @returns    true nếu trống
 */
export function isRichTextEmpty(doc: RichTextDoc): boolean {
  return doc.every((block) => {
    const content = block.content ?? [];
    const inline = Array.isArray(content) ? content : content.rows.flatMap((row) => row.cells.flatMap(tableCellInline));
    return inlineText(inline).trim() === '' && isRichTextEmpty(block.children ?? []);
  });
}

/**
 * Chữ thường thành văn bản có định dạng (mỗi dòng một đoạn), để hiện câu trả lời cũ lưu dạng chuỗi, dựng dữ liệu mẫu.
 * @param text  chữ thường
 * @returns     văn bản có định dạng; chuỗi rỗng cho văn bản trống
 */
export function plainTextToRichText(text: string): RichTextDoc {
  if (!text) return EMPTY_RICH_TEXT_DOC;
  return text.split('\n').map((line): RichTextBlock => ({ type: 'paragraph', content: line ? [{ type: 'text', text: line }] : [] }));
}
