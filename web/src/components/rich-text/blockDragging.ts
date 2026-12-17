/* Kéo khối bằng nút ⋮⋮ của trình soạn BlockNote:
   - khối rời chỗ cũ ngay khi bắt đầu kéo (BlockNote để nguyên tới lúc thả);
   - vạch xanh (chỗ thả) và chỗ thả theo độ cao con chuột: chuột ở nửa trên khối thì thả trên khối đó, nửa dưới thì thả dưới.
     BlockNote (theo ProseMirror) tính theo vị trí chữ dưới chuột nên chuột đứng yên nửa dòng trái / phải cũng làm vạch nhảy. */
import { createExtension } from '@blocknote/core';
import type { ComputeDropPositionContext } from '@blocknote/core/extensions';
import { Selection, Plugin } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';

const DRAGGING_ATTRIBUTE = 'data-dragging-away';

/**
 * Chỗ thả khối theo độ cao con chuột: khe ngay trên hoặc ngay dưới khối nằm dưới chuột.
 * Khối có khối con mà chuột ở nửa dưới thì thả vào trước khối con đầu (khe ngay dưới dòng của khối, chỗ vạch hiện).
 * @param view     trình soạn ProseMirror
 * @param clientX  hoành độ chuột
 * @param clientY  tung độ chuột
 * @returns        vị trí trong văn bản để chèn khối; null khi chuột không ở trên khối nào
 */
function blockDropPositionAt(view: EditorView, clientX: number, clientY: number): number | null {
  const hit = view.posAtCoords({ left: clientX, top: clientY });
  if (!hit) return null;
  const $hit = view.state.doc.resolve(hit.pos);

  // Khối sâu nhất chứa chỗ dưới chuột
  for (let depth = $hit.depth; depth > 0; depth--) {
    const block = $hit.node(depth);
    if (block.type.name !== 'blockContainer') continue;
    const before = $hit.before(depth);
    const line = (view.nodeDOM(before) as HTMLElement | null)?.querySelector(':scope > .bn-block > .bn-block-content');
    if (!line || !block.firstChild) return null;

    // Nửa trên: trước khối; nửa dưới: sau khối, hoặc trước khối con đầu
    const rect = line.getBoundingClientRect();
    if (clientY < rect.top + rect.height / 2) return before;
    return block.childCount > 1 ? before + 1 + block.firstChild.nodeSize + 1 : $hit.after(depth);
  }
  return null;
}

/**
 * Vạch xanh của BlockNote đặt theo độ cao chuột (hook computeDropPosition của dropCursor).
 * @param context  sự kiện kéo, trình soạn, chỗ BlockNote tự tính
 * @returns        chỗ vạch; không tính được thì dùng chỗ của BlockNote
 */
export function computeBlockDropPosition(context: ComputeDropPositionContext): ComputeDropPositionContext['defaultPosition'] {
  if (context.defaultPosition?.orientation !== 'block-horizontal') return context.defaultPosition;
  const position = blockDropPositionAt(context.view as unknown as EditorView, context.event.clientX, context.event.clientY);
  return position === null ? context.defaultPosition : { pos: position, orientation: 'block-horizontal' };
}

/** Tiện ích của trình soạn: thả khối đúng chỗ vạch xanh (cùng cách tính với computeBlockDropPosition). */
export const blockDropExtension = createExtension({
  key: 'blockDrop',
  prosemirrorPlugins: [
    new Plugin({
      props: {
        handleDrop(view, event, slice, moved) {
          // Chỉ khối kéo bằng ⋮⋮; thả vào khối thu gọn (BlockNote tự lo, có ô data-drop-target) thì để BlockNote
          if (slice.content.firstChild?.type.name !== 'blockContainer' || view.dom.querySelector('[data-drop-target]')) return false;
          const target = blockDropPositionAt(view, event.clientX, event.clientY);
          if (target === null) return false;

          // Gỡ khối ở chỗ cũ, chèn vào chỗ mới, con trỏ ở cuối khối vừa thả
          const transaction = view.state.tr;
          if (moved) transaction.deleteSelection();
          const insertAt = transaction.mapping.map(target);
          transaction.replaceRange(insertAt, insertAt, slice);
          const droppedEnd = transaction.mapping.map(insertAt);
          transaction.setSelection(Selection.near(transaction.doc.resolve(droppedEnd), -1)).setMeta('uiEvent', 'drop');
          view.focus();
          view.dispatch(transaction);
          return true;
        },
      },
    }),
  ],
});

/**
 * Bắt đầu kéo từ nút ⋮⋮: ẩn các khối đang kéo ở chỗ cũ.
 * BlockNote vẽ hình kéo (.bn-drag-preview) bằng bản sao các khối đang kéo, giữ mã khối (data-id); theo mã đó gắn data-dragging-away cho khối thật, blocknoteTheme.css ẩn đi.
 * Ẩn ngay (hình kéo là bản sao riêng nên không mất) để vạch xanh tính theo chỗ đã dồn.
 * @param event  sự kiện bắt đầu kéo; chạy sau BlockNote (nổi lên tới document) nên hình kéo đã có
 */
function hideDraggedBlocks(event: DragEvent) {
  const target = event.target instanceof Element ? event.target : null;
  if (!target?.closest('.bn-side-menu')) return;
  for (const clone of document.querySelectorAll('.bn-drag-preview .bn-editor > * > [data-id]')) {
    const id = clone.getAttribute('data-id') ?? '';
    document.querySelector(`.bn-editor:not(.bn-drag-preview *) [data-id="${CSS.escape(id)}"]`)?.setAttribute(DRAGGING_ATTRIBUTE, '');
  }
}

/** Kéo xong (thả hoặc bỏ): khối hiện lại, ở chỗ mới hoặc chỗ cũ. */
function showDraggedBlocks() {
  for (const block of document.querySelectorAll(`[${DRAGGING_ATTRIBUTE}]`)) block.removeAttribute(DRAGGING_ATTRIBUTE);
}

// Gắn một lần cho cả trang (sự kiện ở document), dùng chung cho mọi trình soạn
document.addEventListener('dragstart', hideDraggedBlocks);
document.addEventListener('drop', showDraggedBlocks);
document.addEventListener('dragend', showDraggedBlocks);
// Phòng khi không có dragend (nút ⋮⋮ bị gỡ giữa chừng, bấm Esc bỏ kéo): trong lúc kéo trình duyệt không báo mousemove, có là đã kéo xong
document.addEventListener('mousemove', () => {
  if (document.querySelector(`[${DRAGGING_ATTRIBUTE}]`)) showDraggedBlocks();
});
