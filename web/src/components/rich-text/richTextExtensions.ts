/* Tiện ích thêm cho trình soạn BlockNote (RichTextEditor):
   - đường dẫn http(s):// có màu liên kết: tô lúc hiện, không lưu vào nội dung; bấm vào là để sửa, không mở trang. Ô chỉ xem (RichTextView) tự tìm đường dẫn khi vẽ chữ;
   - gõ "> " đầu dòng thành khối thu gọn (như Notion; BlockNote dùng "> " cho khối trích dẫn, app không bật);
   - gõ "---" thành đường kẻ thì con trỏ xuống dòng dưới. */
import { createExtension, type BlocksChanged } from '@blocknote/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { findTextLinks } from '../../lib/textLinks';
import type { richTextSchema } from './richTextSchema';

const textLinksKey = new PluginKey<DecorationSet>('textLinks');

/**
 * Các chỗ tô của mọi đường dẫn trong văn bản. Đường dẫn bị định dạng cắt ngang (vd in đậm nửa đường dẫn) thì mỗi phần tô riêng.
 * @param doc  văn bản của trình soạn
 * @returns    bộ chỗ tô
 */
function textLinkDecorationsOf(doc: ProseMirrorNode): DecorationSet {
  const decorations: Decoration[] = [];
  doc.descendants((node, position) => {
    if (!node.isText || !node.text) return;
    for (const link of findTextLinks(node.text)) decorations.push(Decoration.inline(position + link.start, position + link.end, { nodeName: 'a', href: link.url }));
  });
  return DecorationSet.create(doc, decorations);
}

/** Tiện ích của trình soạn: tô đường dẫn. */
export const textLinkExtension = createExtension({
  key: 'textLinks',
  prosemirrorPlugins: [
    new Plugin<DecorationSet>({
      key: textLinksKey,
      state: {
        init: (_config, state) => textLinkDecorationsOf(state.doc),
        apply: (transaction, decorations) => (transaction.docChanged ? textLinkDecorationsOf(transaction.doc) : decorations),
      },
      props: { decorations: (state) => textLinksKey.getState(state) },
    }),
  ],
});

/** Tiện ích của trình soạn: gõ "> " đầu dòng thành khối thu gọn. */
export const toggleShortcutExtension = createExtension({
  key: 'toggleShortcut',
  inputRules: [{ find: /^>\s$/, replace: () => ({ type: 'toggleListItem', props: {} }) }],
});

type RichTextEditorInstance = typeof richTextSchema.BlockNoteEditor;

/**
 * Gõ "---" thành đường kẻ thì đưa con trỏ xuống dòng trống ngay dưới (như Notion); BlockNote để con trỏ nằm trên đường kẻ nên gõ tiếp bị mất chữ.
 * @param editor   trình soạn
 * @param changes  các khối vừa đổi (getChanges của onChange)
 */
export function moveCursorBelowNewDivider(editor: RichTextEditorInstance, changes: BlocksChanged<typeof richTextSchema.blockSchema, typeof richTextSchema.inlineContentSchema, typeof richTextSchema.styleSchema>): void {
  const divider = changes.find((change) => change.type === 'update' && change.block.type === 'divider' && change.prevBlock.type !== 'divider')?.block;
  if (!divider) return;
  const next = editor.getNextBlock(divider);
  const isEmptyParagraph = next?.type === 'paragraph' && Array.isArray(next.content) && next.content.length === 0 && next.children.length === 0;
  const target = next && isEmptyParagraph ? next : editor.insertBlocks([{ type: 'paragraph' }], divider, 'after')[0];
  if (target) editor.setTextCursorPosition(target, 'start');
}
