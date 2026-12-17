/* Nút ＋ ⋮⋮ bên trái khối của trình soạn BlockNote, chép từ DragHandleButton của BlockNote rồi chỉnh:
   - bấm ⋮⋮ mở thanh nút ngang (loại khối, thụt ra / vào trên điện thoại, màu sắc, xóa) như thanh định dạng chữ, thay cho menu dọc chữ của BlockNote;
     thanh mở xuống dưới khối, lệch trái: BlockNote mở bên trái, trong hộp thoại không đủ chỗ thì lật sang phải đè lên chữ của khối;
   - menu mở thì tô nền khối đang thao tác (như Notion), đóng thì thôi;
   - nút nằm giữa dòng đầu của khối (trên dưới), khối không có chữ thì giữa khối: BlockNote canh mép trên, tiêu đề lệch theo cỡ chữ riêng của nó, không khớp cỡ chữ của app.
   Dùng: <BlockSideMenuController /> trong BlockNoteView (sideMenu={false}). */
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { blockHasType, editorHasBlockWithType } from '@blocknote/core';
import { SideMenuExtension } from '@blocknote/core/extensions';
import { AddBlockButton, SideMenu, blockTypeSelectItems, SideMenuController, useBlockNoteEditor, useComponentsContext, useDictionary, useEditorState, useExtension, useExtensionState, usePortalElement } from '@blocknote/react';

const MENU_TARGET_ATTRIBUTE = 'data-menu-target';
/** Các màu của khối, như bảng màu của BlockNote (tên màu lấy từ từ điển). */
const BLOCK_COLORS = ['default', 'gray', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink'] as const;

/**
 * Phần tử đang hiện của khối (BlockNote dựng lại phần tử khi khối đổi cấp, vd thụt vào / ra; phần tử cũ bị bỏ).
 * @param blockId  mã khối
 * @returns        phần tử khối trong ô soạn (không lấy bản sao của hình đang kéo), không có thì null
 */
function liveBlockElement(blockId: string | null): Element | null {
  return blockId ? document.querySelector(`.bn-editor:not(.bn-drag-preview *) [data-id="${CSS.escape(blockId)}"]`) : null;
}

/**
 * Băng nút ＋ ⋮⋮ bên trái khối (thay SideMenuController dùng thẳng), chỉnh chỗ đặt của BlockNote:
 * - giữa băng thẳng giữa dòng chữ đầu của khối (thay độ lệch theo loại khối của BlockNote); khối không có chữ (đường kẻ) thì giữa cả khối;
 * - bám theo khối đang hiện: BlockNote nhớ phần tử khối lúc hiện nút, khối thụt vào / ra thì phần tử đó bị thay, băng nút đứng yên ở chỗ cũ;
 * - tính lại chỗ khi nội dung đổi, khi cuộn (đang mở thanh nút của ⋮⋮); BlockNote chỉ ẩn băng khi cuộn, đang mở thanh nút thì băng đứng yên trên màn hình, khối trôi đi.
 *   Chưa mở thanh nút mà cuộn thì ẩn như BlockNote.
 * Dùng trong BlockNoteView (sideMenu={false}).
 */
export function BlockSideMenuController() {
  const editor = useBlockNoteEditor();
  const floatingUIOptions = useMemo<ComponentProps<typeof SideMenuController>['floatingUIOptions']>(() => ({
    useFloatingOptions: {
      middleware: [{
        name: 'followLiveBlock',
        fn({ x, y, elements, rects }) {
          // Chỗ BlockNote tính theo phần tử nhớ lúc hiện; dời theo phần tử đang hiện của khối
          const rememberedRect = elements.reference.getBoundingClientRect();
          const block = liveBlockElement(editor.getExtension(SideMenuExtension)?.store.state?.blockId ?? null)?.querySelector(':scope > .bn-block'); // BlockNote đặt theo .bn-block
          const blockRect = block?.getBoundingClientRect() ?? rememberedRect;
          const followX = x + blockRect.left - rememberedRect.left;

          // Dò khối ở giữa mép trên (sát mép trái thì trúng phần khung tô nới ra khi menu ⋮⋮ mở)
          const blockContent = document.elementsFromPoint(blockRect.left + blockRect.width / 2, blockRect.top + 1).find((element) => element.classList.contains('bn-block-content'));
          if (!blockContent) return { x: followX, y: y + blockRect.top - rememberedRect.top };

          // Có chữ (cả bảng: chữ ô đầu): giữa dòng đầu; không có chữ (đường kẻ): giữa cả khối
          const firstLine = blockContent.querySelector('.bn-inline-content, td > p, th > p'); // ô bảng không có .bn-inline-content, chữ nằm trong <p>
          const contentRect = blockContent.getBoundingClientRect();
          const center = firstLine ? firstLine.getBoundingClientRect().top + parseFloat(getComputedStyle(firstLine).lineHeight) / 2 : contentRect.top + contentRect.height / 2;
          return { x: followX, y: y + center - rememberedRect.top - rects.floating.height / 2 };
        },
      }],
      whileElementsMounted(_reference, floating, update) {
        // Như BlockNote: báo phần tử băng nút (để di chuột từ khối sang nút không mất nút)
        const sideMenu = editor.getExtension(SideMenuExtension);
        sideMenu?.setMenuElement(floating);
        update();

        // Nội dung đổi (thụt, gõ chữ), đổi cỡ màn hình: tính lại; cuộn: đang mở thanh nút thì tính lại, không thì ẩn
        // (khối đổi cấp, đổi loại thì BlockNote cho trượt 0,2 giây: tính lại cả khi trượt xong)
        const stopWatchingChanges = editor.onChange(() => requestAnimationFrame(update));
        const editorElement = editor.domElement;
        editorElement?.addEventListener('transitionend', update);
        const onScroll = (event: Event) => {
          // Chỉ khi cuộn trang hoặc khung chứa khối (như BlockNote), không phải khung cuộn khác (bảng, danh sách màu…)
          const block = liveBlockElement(sideMenu?.store.state?.blockId ?? null);
          if (event.target !== document && !(event.target instanceof Element && block && event.target.contains(block))) return;
          if (sideMenu?.menuFrozen) update(); else sideMenu?.hideMenuIfNotFrozen();
        };
        window.addEventListener('scroll', onScroll, { capture: true, passive: true });
        window.addEventListener('resize', update);
        return () => {
          stopWatchingChanges?.();
          editorElement?.removeEventListener('transitionend', update);
          window.removeEventListener('scroll', onScroll, { capture: true });
          window.removeEventListener('resize', update);
          sideMenu?.setMenuElement(undefined);
        };
      },
    },
  }), [editor]);

  return <SideMenuController sideMenu={BlockSideMenu} floatingUIOptions={floatingUIOptions} />;
}

/** Biểu tượng ⋮⋮ (như của BlockNote). */
function DragIcon() {
  return (
    <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" aria-hidden="true">
      <path d="M11 18c0 1.1-.9 2-2 2s-2-.9-2-2 .9-2 2-2 2 .9 2 2zm-2-8c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0-6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm6 4c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z" />
    </svg>
  );
}

/** Biểu tượng thùng rác (nút Xóa khối). */
function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
    </svg>
  );
}

/** Biểu tượng thụt vào (Tab): các dòng, mũi tên sang phải. */
function IndentIcon() {
  return (
    <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 5h18M11 10h10M11 14h10M3 19h18M3 9l4 3-4 3" />
    </svg>
  );
}

/** Biểu tượng thụt ra (Shift+Tab): các dòng, mũi tên sang trái. */
function OutdentIcon() {
  return (
    <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 5h18M11 10h10M11 14h10M3 19h18M7 9l-4 3 4 3" />
    </svg>
  );
}

/**
 * Hai nút thụt ra (Shift+Tab), thụt vào (Tab) cho khối của ⋮⋮: điện thoại không có phím Tab.
 * Máy có chuột thì ẩn (blocknoteTheme.css), dùng phím Tab. Không thụt được (khối đầu, khối ở cấp ngoài cùng) thì nút mờ.
 * @param blockId  mã khối đang thao tác
 */
function BlockIndentButtons({ blockId }: { blockId: string }) {
  const components = useComponentsContext()!;
  const editor = useBlockNoteEditor<any, any, any>();
  const nesting = useEditorState({
    editor,
    on: 'change',
    selector: () => ({ canNest: editor.getPrevBlock(blockId) !== undefined, canUnnest: editor.getParentBlock(blockId) !== undefined }),
  });

  /** Đặt con trỏ vào khối rồi thụt (như bấm Tab / Shift+Tab ở khối đó). */
  function moveBlock(direction: 'nest' | 'unnest') {
    if (!editor.getBlock(blockId)) return;
    editor.setTextCursorPosition(blockId, 'end');
    if (direction === 'nest' && editor.canNestBlock()) editor.nestBlock();
    if (direction === 'unnest' && editor.canUnnestBlock()) editor.unnestBlock();
  }

  return (
    <>
      <components.Generic.Toolbar.Button className="bn-toolbar-button bn-block-indent-button" label="Thụt ra" mainTooltip="Thụt ra (Shift+Tab)" icon={<OutdentIcon />} isDisabled={!nesting.canUnnest} onClick={() => moveBlock('unnest')} />
      <components.Generic.Toolbar.Button className="bn-toolbar-button bn-block-indent-button" label="Thụt vào" mainTooltip="Thụt vào (Tab)" icon={<IndentIcon />} isDisabled={!nesting.canNest} onClick={() => moveBlock('nest')} />
    </>
  );
}

/**
 * Chữ "A" tô màu chữ / màu nền (như nút Màu sắc của thanh định dạng; CSS của BlockNote tô theo data-text-color, data-background-color).
 * @param textColor        màu chữ, 'default' là không màu
 * @param backgroundColor  màu nền, 'default' là không màu
 */
function ColorIcon({ textColor = 'default', backgroundColor = 'default' }: { textColor?: string; backgroundColor?: string }) {
  return <div className="bn-color-icon" data-text-color={textColor} data-background-color={backgroundColor} style={{ pointerEvents: 'none', width: 20, height: 20, lineHeight: '20px', fontSize: 15, textAlign: 'center' }}>A</div>;
}

/**
 * Nút Màu sắc của khối: bấm mở bảng màu chữ, màu nền (như nút Màu sắc của thanh định dạng, nhưng đổi màu cả khối).
 * Khối không có màu (đường kẻ, bảng) thì không hiện.
 * @param blockId  mã khối đang thao tác
 */
function BlockColorButton({ blockId }: { blockId: string }) {
  const components = useComponentsContext()!;
  const dictionary = useDictionary();
  const portalElement = usePortalElement();
  const editor = useBlockNoteEditor<any, any, any>();

  // Màu hiện tại của khối (đọc lại mỗi lần sửa, để dấu tích đúng màu vừa chọn)
  const colors = useEditorState({
    editor,
    on: 'change',
    selector: () => {
      const block = editor.getBlock(blockId);
      if (!block) return undefined;
      return {
        textColor: blockHasType(block, editor, block.type, { textColor: 'string' }) ? (block.props.textColor as string) : undefined,
        backgroundColor: blockHasType(block, editor, block.type, { backgroundColor: 'string' }) ? (block.props.backgroundColor as string) : undefined,
      };
    },
  });
  if (!colors || (colors.textColor === undefined && colors.backgroundColor === undefined)) return null;

  /** Đổi một màu của khối (đọc lại khối lúc bấm vì có thể đã đổi loại). */
  function setBlockColor(prop: 'textColor' | 'backgroundColor', color: string) {
    const block = editor.getBlock(blockId);
    if (block && blockHasType(block, editor, block.type, { [prop]: 'string' })) editor.updateBlock(blockId, { props: { [prop]: color } });
  }

  /** Một nhóm màu (chữ hoặc nền) trong bảng màu. */
  const colorSection = (prop: 'textColor' | 'backgroundColor', current: string | undefined, title: string) => current !== undefined && (
    <>
      <components.Generic.Menu.Label>{title}</components.Generic.Menu.Label>
      {BLOCK_COLORS.map((color) => (
        <components.Generic.Menu.Item
          key={prop + color}
          icon={prop === 'textColor' ? <ColorIcon textColor={color} /> : <ColorIcon backgroundColor={color} />}
          checked={current === color}
          onClick={() => setBlockColor(prop, color)}
        >
          {dictionary.color_picker.colors[color]}
        </components.Generic.Menu.Item>
      ))}
    </>
  );

  return (
    <components.Generic.Menu.Root position="bottom-start" portalElement={portalElement}>
      <components.Generic.Menu.Trigger>
        <components.Generic.Toolbar.Button
          className="bn-toolbar-button"
          label={dictionary.formatting_toolbar.colors.tooltip}
          mainTooltip={dictionary.formatting_toolbar.colors.tooltip}
          icon={<ColorIcon textColor={colors.textColor} backgroundColor={colors.backgroundColor} />}
        />
      </components.Generic.Menu.Trigger>
      <components.Generic.Menu.Dropdown className="bn-menu-dropdown bn-color-picker-dropdown">
        {colorSection('textColor', colors.textColor, dictionary.color_picker.text_title)}
        {colorSection('backgroundColor', colors.backgroundColor, dictionary.color_picker.background_title)}
      </components.Generic.Menu.Dropdown>
    </components.Generic.Menu.Root>
  );
}

/**
 * Ô chọn loại khối (Đoạn văn, Tiêu đề, Danh sách…) cho khối của ⋮⋮, như ô chọn loại của BlockNote nhưng đổi khối của ⋮⋮ thay cho khối có con trỏ.
 * Khối không đổi loại được (đường kẻ, bảng) thì không hiện.
 * @param blockId    mã khối đang thao tác
 * @param onChanged  gọi sau khi đổi loại (đóng thanh nút)
 */
function BlockTypeSelect({ blockId, onChanged }: { blockId: string; onChanged: () => void }) {
  const components = useComponentsContext()!;
  const portalElement = usePortalElement();
  const editor = useBlockNoteEditor<any, any, any>();
  const block = useEditorState({ editor, on: 'change', selector: () => editor.getBlock(blockId) });
  if (!block) return null;

  // Các loại khối app đã bật; loại đang dùng có dấu chọn
  const items = blockTypeSelectItems(editor)
    .filter((item) => editorHasBlockWithType(editor, item.type, Object.fromEntries(Object.entries(item.props ?? {}).map(([name, value]) => [name, typeof value])) as Record<string, 'string' | 'number' | 'boolean'>))
    .map((item) => ({
      text: item.name,
      icon: <item.icon size={16} />,
      isSelected: item.type === block.type && Object.entries(item.props ?? {}).every(([name, value]) => block.props[name] === value),
      onClick: () => {
        // Đang chọn nhiều khối có cả khối này thì đổi cả các khối đang chọn (như nút Xóa)
        const selectedBlocks = editor.getSelection()?.blocks;
        const targets = selectedBlocks?.some((selected) => selected.id === blockId) ? selectedBlocks : [block];
        editor.transact(() => { for (const target of targets) editor.updateBlock(target, { type: item.type, props: item.props }); });
        onChanged();
      },
    }));
  if (!items.some((item) => item.isSelected)) return null;

  return <components.Generic.Toolbar.Select className="bn-toolbar-select" items={items} portalElement={portalElement} />;
}

/**
 * Gắn data-menu-target cho khối có menu ⋮⋮ đang mở (blocknoteTheme.css tô nền); gắn lại khi nội dung đổi vì khối thụt vào / ra thì BlockNote dựng phần tử mới.
 * @param blockId  mã khối; undefined khi menu đóng
 */
function useMenuTargetHighlight(blockId: string | undefined) {
  const editor = useBlockNoteEditor();
  useEffect(() => {
    if (!blockId) return;
    let marked: Element | null = null;
    const mark = () => {
      const block = liveBlockElement(blockId);
      if (block === marked) return;
      marked?.removeAttribute(MENU_TARGET_ATTRIBUTE);
      block?.setAttribute(MENU_TARGET_ATTRIBUTE, '');
      marked = block;
    };
    mark();
    const stopWatchingChanges = editor.onChange(mark);
    return () => {
      stopWatchingChanges?.();
      marked?.removeAttribute(MENU_TARGET_ATTRIBUTE);
    };
  }, [blockId, editor]);
}

/** Nút ⋮⋮: kéo để dời khối, bấm để mở thanh nút của khối (mở xuống dưới, tô khối đang thao tác). */
function BlockDragHandle() {
  const components = useComponentsContext()!;
  const dictionary = useDictionary();
  const portalElement = usePortalElement();
  const editor = useBlockNoteEditor();
  const sideMenu = useExtension(SideMenuExtension);
  const isEditable = useEditorState({ editor, selector: ({ editor: current }) => current.isEditable });
  const blockId = useExtensionState(SideMenuExtension, { selector: (state) => state?.blockId });
  const menuOpenRef = useRef(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Khối đổi hoặc thôi sửa được khi menu đang mở: mở băng nút ⋮⋮ (như BlockNote)
  useEffect(() => {
    if ((!isEditable || blockId === undefined) && menuOpenRef.current) {
      menuOpenRef.current = false;
      setMenuOpen(false);
      sideMenu.unfreezeMenu();
    }
  }, [isEditable, blockId, sideMenu]);
  useEffect(() => () => {
    if (menuOpenRef.current) sideMenu.unfreezeMenu({ restoreFocus: false });
  }, [sideMenu]);

  useMenuTargetHighlight(menuOpen ? blockId : undefined);

  /** Mở / đóng thanh nút: mở thì giữ băng nút ⋮⋮ đứng yên ở khối này (như BlockNote) và tô khối. */
  function setOpen(open: boolean) {
    menuOpenRef.current = open;
    setMenuOpen(open);
    if (open) sideMenu.freezeMenu(); else sideMenu.unfreezeMenu();
  }

  /** Xóa khối (đang chọn nhiều khối có cả khối này thì xóa cả các khối đang chọn, như BlockNote). */
  function removeBlock(id: string) {
    if (!editor.getBlock(id)) return;
    const selectedBlocks = editor.getSelection()?.blocks;
    editor.removeBlocks(selectedBlocks?.some((block) => block.id === id) ? selectedBlocks : [id]);
    setOpen(false);
  }

  // Thanh nút đang mở (tiêu điểm ở nút ⋮⋮ hoặc thanh nút, không ở ô soạn):
  // - Delete / Backspace: xóa khối đang tô (như Notion);
  // - Esc: chỉ đóng thanh nút, chặn lại để không đóng luôn hộp thoại chứa ô soạn (useCloseOnEscape bỏ qua phím đã chặn)
  useEffect(() => {
    if (!menuOpen || blockId === undefined) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== 'Delete' && event.key !== 'Backspace') return;
      event.preventDefault();
      removeBlock(blockId);
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  });

  if (!isEditable || blockId === undefined) return null;
  return (
    <components.Generic.Popover.Root open={menuOpen} onOpenChange={setOpen} position="bottom-start" portalElement={portalElement}>
      <components.Generic.Popover.Trigger>
        <components.SideMenu.Button
          label={dictionary.side_menu.drag_handle_label}
          draggable
          onDragStart={(event) => sideMenu.blockDragStart(event, blockId)}
          onDragEnd={sideMenu.blockDragEnd}
          className="bn-side-menu-button"
          icon={<DragIcon />}
        />
      </components.Generic.Popover.Trigger>
      <components.Generic.Popover.Content variant="form-popover" className="bn-block-actions">
        <components.Generic.Toolbar.Root className="bn-toolbar bn-block-actions-toolbar">
          <BlockTypeSelect blockId={blockId} onChanged={() => setOpen(false)} />
          <BlockIndentButtons blockId={blockId} />
          <BlockColorButton blockId={blockId} />
          <components.Generic.Toolbar.Button
            className="bn-toolbar-button bn-block-delete-button"
            label={dictionary.drag_handle.delete_menuitem}
            mainTooltip={dictionary.drag_handle.delete_menuitem}
            icon={<TrashIcon />}
            onClick={() => removeBlock(blockId)}
          />
        </components.Generic.Toolbar.Root>
      </components.Generic.Popover.Content>
    </components.Generic.Popover.Root>
  );
}

/** Thanh nút bên trái khối: ＋ (thêm khối) và ⋮⋮. */
function BlockSideMenu() {
  return (
    <SideMenu>
      <AddBlockButton />
      <BlockDragHandle />
    </SideMenu>
  );
}
