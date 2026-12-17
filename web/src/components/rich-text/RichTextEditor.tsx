/* Ô soạn văn bản có định dạng, soạn theo khối như Notion (thư viện BlockNote;, mục Form):
   mỗi dòng một khối, Tab thụt thành khối con, kéo ⋮⋮ để đổi chỗ, gõ "/" chọn loại khối, tô chữ thì hiện thanh định dạng nổi.
   Bộ khối, định dạng ở richTextSchema.ts; nội dung lưu dạng danh sách khối (RichTextDoc của shared).
   Có thể dùng với mã {…} (vd thư của trang Cấu hình email): truyền danh sách mã để tô màu, gọi controlRef để chèn mã. */
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { createExtension, filterSuggestionItems } from '@blocknote/core';
import { en, vi } from '@blocknote/core/locales';
import { BasicTextStyleButton, ColorStyleButton, FormattingToolbar, FormattingToolbarController, SuggestionMenuController, getDefaultReactSlashMenuItems, useCreateBlockNote } from '@blocknote/react';
import { BlockNoteView } from '@blocknote/ariakit';
import '@blocknote/ariakit/style.css';
import './blocknoteTheme.css';
import type { RichTextDoc } from '@ulaw/shared';
import { useShownTheme } from '../../lib/theme';
import { moveCursorBelowNewDivider, textLinkExtension, toggleShortcutExtension } from './richTextExtensions';
import { blockDropExtension, computeBlockDropPosition } from './blockDragging';
import { BlockSideMenuController } from './BlockSideMenu';
import './touchSideMenu';
import { richTextSchema, toEditorBlocks, toRichTextDoc } from './richTextSchema';
import { createTagHighlightPlugin, type TagInsertControl } from './tagHighlight';
import styles from './RichText.module.css';

/**
 * Chữ của menu "/": bản tiếng Việt của BlockNote, mỗi mục tìm được bằng cả từ khóa tiếng Anh như bản gốc
 * (bản tiếng Việt bỏ hết, vd "Bảng" chỉ còn "bang" nên gõ "/table" không ra), cùng tên đã đổi của app.
 */
const SLASH_MENU_DICTIONARY = (() => {
  const items = Object.fromEntries(Object.entries(vi.slash_menu).map(([key, item]) => {
    const englishAliases = en.slash_menu[key as keyof typeof en.slash_menu]?.aliases ?? [];
    return [key, { ...item, aliases: [...new Set([...(item.aliases ?? []), ...englishAliases])] }];
  })) as typeof vi.slash_menu;
  return {
    ...items,
    toggle_list: { ...items.toggle_list, title: 'Khối thu gọn', subtext: 'Bấm ▸ để mở / đóng các khối bên trong', aliases: [...items.toggle_list.aliases, 'khoi thu gon', 'toggle'] },
    divider: { ...items.divider, title: 'Đường kẻ', aliases: [...items.divider.aliases, 'duong ke'] },
    heading_4: { ...items.heading_4, group: items.heading.group },
  };
})();

interface RichTextEditorProps {
  /** Nội dung hiện tại; null = trống */
  value: RichTextDoc | null;
  /** Gọi mỗi lần nội dung đổi, kèm nội dung mới */
  onChange: (nextValue: RichTextDoc) => void;
  /** Tên ô cho trình đọc màn hình, vd "Mô tả phần" */
  label: string;
  /** Chữ mờ khi ô trống */
  placeholder?: string;
  /** true = chỉ xem, không sửa được */
  disabled?: boolean;
  /** Ô lỗi: viền đỏ */
  invalid?: boolean;
  /** Ô cao (trong hộp thoại, như .modal .rtBox .rich của bản mẫu): cao ít nhất 220px, dài quá nửa màn hình thì cuộn */
  tall?: boolean;
  /** Các mã dùng được, vd ['ho_ten', 'ma_don']. Có thì mã {…} trong ô được tô màu: mã trong danh sách tô xanh, mã lạ tô đỏ */
  tags?: readonly string[];
  /** Nhận lệnh điều khiển ô soạn từ bên ngoài, vd nút chèn mã nằm ngoài ô */
  controlRef?: RefObject<TagInsertControl | null>;
}

/** Thanh định dạng nổi khi tô chữ: đậm, nghiêng, gạch chân, gạch ngang, màu chữ / màu nền. Không có nút tạo link; đổi loại khối ở thanh nút của ⋮⋮ (BlockSideMenu). */
function RichTextFormattingToolbar() {
  return (
    <FormattingToolbar>
      <BasicTextStyleButton basicTextStyle="bold" key="boldStyleButton" />
      <BasicTextStyleButton basicTextStyle="italic" key="italicStyleButton" />
      <BasicTextStyleButton basicTextStyle="underline" key="underlineStyleButton" />
      <BasicTextStyleButton basicTextStyle="strike" key="strikeStyleButton" />
      <ColorStyleButton key="colorStyleButton" />
    </FormattingToolbar>
  );
}

/**
 * Ô soạn văn bản có định dạng.
 * @param props  xem RichTextEditorProps
 * @returns      khung soạn theo khối
 */
export function RichTextEditor({ value, onChange, label, placeholder, disabled = false, invalid = false, tall = false, tags, controlRef }: RichTextEditorProps) {
  // Danh sách mã mới nhất cho phần tô mã (trình soạn chỉ tạo một lần)
  const tagsRef = useRef(tags);
  tagsRef.current = tags;

  // Nội dung vừa báo lên: value quay về đúng nó thì không nạp lại (nạp lại làm mất con trỏ)
  const emittedRef = useRef<RichTextDoc | null>(value);
  const loadingRef = useRef(false);
  // Sáng / tối theo app (BlockNote tự theo máy: app Sáng, máy Tối thì nút ＋ ⋮⋮, thanh nút ra màu trắng trên nền trắng)
  const shownTheme = useShownTheme();

  const editor = useCreateBlockNote(
    {
      schema: richTextSchema,
      initialContent: value?.length ? toEditorBlocks(value) : undefined,
      dictionary: {
        ...vi,
        placeholders: { ...vi.placeholders, emptyDocument: placeholder ?? '', default: 'Gõ "/" để chọn loại khối', toggleListItem: 'Khối thu gọn' },
        toggle_blocks: { ...vi.toggle_blocks, add_block_button: 'Khối thu gọn trống. Bấm để thêm khối.' },
        slash_menu: SLASH_MENU_DICTIONARY,
      },
      // Văn bản không lưu link: đường dẫn gõ / dán vào là chữ, lúc hiện mới thành liên kết
      links: { isValidLink: () => false },
      extensions: [textLinkExtension, toggleShortcutExtension, blockDropExtension, createExtension({ key: 'tagHighlight', prosemirrorPlugins: [createTagHighlightPlugin(tagsRef)] })],
      dropCursor: { hooks: { computeDropPosition: computeBlockDropPosition } },
      domAttributes: { editor: { class: `${styles.content} ${tall ? styles.tall : ''}`, 'aria-label': label, 'aria-invalid': String(invalid) } },
    },
    [],
  );

  // Đưa lệnh chèn mã ra ngoài
  useEffect(() => {
    if (!controlRef) return;
    controlRef.current = {
      insertTag: (tag) => {
        editor.focus();
        editor.insertInlineContent(`{${tag}}`);
      },
    };
  }, [editor, controlRef]);

  // Nội dung đổi từ bên ngoài (vd đặt lại form) thì nạp lại, không báo ngược lên
  useEffect(() => {
    if (value === emittedRef.current) return;
    emittedRef.current = value;
    loadingRef.current = true;
    editor.replaceBlocks(editor.document, value?.length ? toEditorBlocks(value) : [{ type: 'paragraph' }]);
    loadingRef.current = false;
  }, [editor, value]);

  // Menu "/": các loại khối đã bật, bỏ biểu tượng cảm xúc; mục cùng nhóm đứng liền nhau (H4 BlockNote xếp sau các nhóm khác, đã đưa về nhóm Tiêu đề)
  const slashMenuItems = useMemo(() => {
    const items = getDefaultReactSlashMenuItems(editor).filter((item) => item.title !== vi.slash_menu.emoji.title);
    const groupOrder = [...new Set(items.map((item) => item.group))];
    return items.sort((first, second) => groupOrder.indexOf(first.group) - groupOrder.indexOf(second.group));
  }, [editor]);

  return (
    <div
      className={`${styles.box} ${invalid ? styles.invalid : ''} ${disabled ? styles.disabled : ''}`}
      // Tab / Shift+Tab luôn ở trong ô soạn (như Notion): BlockNote không dùng phím đó (khối không thụt / đưa ra được nữa) thì thôi, không nhảy sang ô khác của form; Esc để rời ô soạn
      onKeyDown={(event) => {
        if (event.key === 'Tab' && !event.defaultPrevented && (event.target as HTMLElement).classList.contains('bn-editor')) event.preventDefault();
      }}
    >
      <BlockNoteView
        editor={editor}
        theme={shownTheme}
        editable={!disabled}
        formattingToolbar={false}
        slashMenu={false}
        emojiPicker={false}
        sideMenu={false}
        onChange={(_editor, { getChanges }) => {
          if (loadingRef.current) return;
          moveCursorBelowNewDivider(editor, getChanges());
          const nextValue = toRichTextDoc(editor.document);
          emittedRef.current = nextValue;
          onChange(nextValue);
        }}
      >
        <FormattingToolbarController formattingToolbar={RichTextFormattingToolbar} />
        <SuggestionMenuController triggerCharacter="/" getItems={async (query) => filterSuggestionItems(slashMenuItems, query)} />
        <BlockSideMenuController />
      </BlockNoteView>
    </div>
  );
}
