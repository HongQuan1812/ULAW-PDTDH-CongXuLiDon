/* Bộ khối của trình soạn BlockNote: chỉ bật các loại khối, định dạng mà RichTextDocSchema (shared/src/aux-schema/rich-text.ts) nhận,
   và đổi qua lại giữa khối của trình soạn và văn bản lưu trên máy chủ (bỏ id, bỏ thuộc tính mặc định cho gọn). */
import { BlockNoteSchema, createHeadingBlockSpec, defaultBlockSpecs, defaultInlineContentSpecs, defaultStyleSpecs } from '@blocknote/core';
import { RICH_TEXT_HEADING_LEVELS, type RichTextBlock, type RichTextDoc, type RichTextInline, type RichTextStyles } from '@ulaw/shared';

/** Các loại khối, định dạng của trình soạn. Không có: ảnh, tệp, code, trích dẫn, checklist; định dạng code. */
export const richTextSchema = BlockNoteSchema.create({
  blockSpecs: {
    paragraph: defaultBlockSpecs.paragraph,
    heading: createHeadingBlockSpec({ levels: [...RICH_TEXT_HEADING_LEVELS], allowToggleHeadings: false }),
    bulletListItem: defaultBlockSpecs.bulletListItem,
    numberedListItem: defaultBlockSpecs.numberedListItem,
    toggleListItem: defaultBlockSpecs.toggleListItem,
    divider: defaultBlockSpecs.divider,
    table: defaultBlockSpecs.table,
  },
  inlineContentSpecs: defaultInlineContentSpecs,
  styleSpecs: {
    bold: defaultStyleSpecs.bold,
    italic: defaultStyleSpecs.italic,
    underline: defaultStyleSpecs.underline,
    strike: defaultStyleSpecs.strike,
    textColor: defaultStyleSpecs.textColor,
    backgroundColor: defaultStyleSpecs.backgroundColor,
  },
});

type EditorBlock = typeof richTextSchema.Block;
type EditorPartialBlock = typeof richTextSchema.PartialBlock;

/** Khúc chữ của trình soạn: chữ có định dạng, hoặc liên kết (không lưu, chỉ lấy chữ). */
type EditorInline = { type: 'text'; text: string; styles: Record<string, unknown> } | { type: 'link'; content: { text: string; styles: Record<string, unknown> }[] };

/** Thuộc tính khối khác mặc định thì mới lưu. */
const DEFAULT_PROPS: Record<string, unknown> = { textColor: 'default', backgroundColor: 'default', textAlignment: 'left', isToggleable: false, colspan: 1, rowspan: 1 };

/**
 * Bỏ các thuộc tính đang là giá trị mặc định (và giá trị trống).
 * @param props  thuộc tính của khối / ô / khúc chữ
 * @returns      thuộc tính còn lại; không còn gì thì undefined
 */
function compact<T extends object>(props: object): T | undefined {
  const kept = Object.entries(props).filter(([key, value]) => value !== undefined && value !== false && value !== DEFAULT_PROPS[key]);
  return kept.length ? (Object.fromEntries(kept) as T) : undefined;
}

/**
 * Khúc chữ của trình soạn thành khúc chữ lưu; liên kết thành chữ thường (văn bản không lưu link).
 * @param inline  các khúc chữ của trình soạn
 * @returns       các khúc chữ lưu
 */
function toStoredInline(inline: readonly EditorInline[]): RichTextInline[] {
  return inline.flatMap((part) => (part.type === 'link' ? part.content : [part])).map((part) => {
    const styles = compact<RichTextStyles>(part.styles);
    return styles ? { type: 'text', text: part.text, styles } : { type: 'text', text: part.text };
  });
}

/**
 * Một khối của trình soạn thành khối lưu.
 * @param block  khối của trình soạn
 * @returns      khối lưu (không có id, chỉ thuộc tính khác mặc định, không có danh sách khối con trống)
 */
function toStoredBlock(block: EditorBlock): RichTextBlock {
  const stored: RichTextBlock = { type: block.type };
  const props = compact<NonNullable<RichTextBlock['props']>>(block.props);
  if (props) stored.props = props;

  // Chữ của khối; bảng: từng ô; đường kẻ: không có
  if (block.type === 'table') {
    const table = block.content;
    stored.content = {
      type: 'tableContent',
      columnWidths: table.columnWidths.map((width) => width ?? null),
      rows: table.rows.map((row) => ({
        cells: row.cells.map((cell) => {
          if (Array.isArray(cell)) return toStoredInline(cell as EditorInline[]);
          const cellProps = compact<Record<string, string>>(cell.props);
          return { type: 'tableCell' as const, ...(cellProps ? { props: cellProps } : {}), content: toStoredInline(cell.content as EditorInline[]) };
        }),
      })),
    };
  } else if (Array.isArray(block.content)) {
    stored.content = toStoredInline(block.content as EditorInline[]);
  }

  if (block.children.length) stored.children = block.children.map(toStoredBlock);
  return stored;
}

/**
 * Văn bản trong trình soạn thành văn bản lưu.
 * @param blocks  editor.document
 * @returns       văn bản lưu (RichTextDoc)
 */
export function toRichTextDoc(blocks: readonly EditorBlock[]): RichTextDoc {
  return blocks.map(toStoredBlock);
}

/**
 * Văn bản lưu thành khối nạp vào trình soạn. Độ rộng cột trống lưu là null (JSON không có undefined), trình soạn cần undefined.
 * @param doc  văn bản lưu
 * @returns    khối cho trình soạn
 */
export function toEditorBlocks(doc: RichTextDoc): EditorPartialBlock[] {
  return doc.map((block) => {
    const content = block.content && !Array.isArray(block.content) ? { ...block.content, columnWidths: block.content.columnWidths.map((width) => width ?? undefined) } : block.content;
    return { ...block, content, children: toEditorBlocks(block.children ?? []) } as EditorPartialBlock;
  });
}

