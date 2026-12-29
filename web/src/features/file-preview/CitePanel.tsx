/* Bảng các mục cần trích trong trình xem tệp (nộp đơn, sửa đơn), theo bảng Đoạn trích của trình xem Quản lý công việc: nằm bên trái tệp (≤ 720px: dưới tệp).
   Mỗi mục một dòng (màu, tên, đã trích hoặc Chưa trích, nhãn kết quả so). Bấm một dòng để trích: chỉ chỗ trên tệp → máy đọc chữ → Lưu.
   Mục đang mở: dòng Nhập tay là ô điền, sửa được cả câu trả lời (Lưu thì câu trả lời ngoài đơn đổi theo) lẫn chữ máy điền sẵn cho key người soạn thêm; hồ sơ chỉ là chữ.
   Lúc xem đơn: mỗi dòng có nhãn so, chữ người nộp ghi, chữ máy đọc; bấm thì tới chỗ đã trích. */
import { useEffect, useRef } from 'react';
import { previewKindOf } from '@ulaw/shared';
import { CiteInput } from './CiteInput';
import { CiteParts } from './CiteParts';
import { hueOf, hitStyle } from './citeHits';
import type { CiteTarget } from './citeTargets';
import { canCiteFile, type CiteEditor } from './useCiteEditor';
import styles from './CitePanel.module.css';

/**
 * Cách trích trên tệp đang mở.
 * @param target    mục đang trích
 * @param editor    trạng thái trích
 * @param fileName  tên tệp đang mở
 * @returns         câu hướng dẫn
 */
function pickHint(target: CiteTarget, { files }: CiteEditor, fileName: string): string {
  const manyFiles = files.length > 1;
  if (!canCiteFile(fileName)) {
    return manyFiles
      ? 'Tệp này không trích được. Chuyển sang ảnh JPG, PNG, tệp PDF hoặc Word .docx ở dải tệp phía trên.'
      : 'Tệp này không trích được. Hãy tải lên ảnh JPG, PNG, tệp PDF hoặc Word .docx.';
  }
  const kind = previewKindOf(fileName);
  const what = target.parts.length > 1 ? 'chứa đủ các thông tin này' : 'có thông tin này';
  if (kind === 'image') return `Kéo một khung ${what} trên ảnh.`;
  if (kind === 'pdf') return `Bôi đen đoạn chữ ${what}; trang scan (chỉ có hình) thì kéo một khung.`;
  return `Bôi đen đoạn chữ ${what}.`;
}

/**
 * @param editor       trạng thái trích (useCiteEditor)
 * @param currentFile  tên tệp đang mở
 * @returns            bảng bên cạnh tệp
 */
export function CitePanel({ editor, currentFile }: { editor: CiteEditor; currentFile: string }) {
  const { targets, activeId, draft, draftParts, draftReading, error, readOnly, citedCount } = editor;

  // Mục đang chọn nằm khuất dưới bảng (nhiều mục, điện thoại) thì cuộn bảng tới nó
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (activeId) listRef.current?.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  return (
    <aside className={styles.panel} aria-labelledby="cite-panel-title">
      <div className={styles.head}>
        <h2 id="cite-panel-title">{editor.title}</h2>
        <p className={styles.sub}>
          {readOnly ? 'Bấm một mục để tới chỗ đã trích trên tệp.' : `Đã trích ${citedCount}/${targets.length}. Chọn một mục rồi chỉ chỗ có nó trên tệp.`}
        </p>
      </div>
      <ul ref={listRef} className={styles.list}>
        {targets.map((target, index) => {
          const [fill, line] = hueOf(index);
          const saved = target.found;
          const active = target.id === activeId;
          // Đang trích lại thì nhãn theo đoạn đang trích, còn lại theo đoạn đã lưu
          const isEditing = active && !readOnly;
          const reading = isEditing ? draftReading : saved && target.readingOf(saved);
          return (
            <li key={target.id} data-active={active || undefined} className={`${styles.item} ${active ? styles.active : ''}`} style={hitStyle({ fill, line })}>
              <button type="button" className={styles.itemButton} aria-expanded={readOnly ? undefined : active} aria-current={readOnly && active} disabled={readOnly && !saved} onClick={() => editor.choose(target.id)}>
                <span className={styles.itemHead}>
                  <span className={styles.dot} aria-hidden="true" />
                  <span className={styles.label}>{target.heading}</span>
                  {!(readOnly && saved) && <span className={saved ? styles.done : styles.missing}>{saved ? '✔ Đã trích' : 'Chưa trích'}</span>}
                </span>
                {/* Mục đang mở có ô điền nên các giá trị nằm ngoài nút bấm, xem bên dưới */}
                {!isEditing && (
                  <span className={styles.parts}>
                    <CiteParts target={target} reading={reading} />
                  </span>
                )}
              </button>

              {isEditing && (
                <div className={styles.compose}>
                  <div className={styles.parts}>
                    <CiteParts
                      target={target}
                      reading={reading}
                      parts={draftParts}
                      inputOf={({ input, name, text }) =>
                        input && <CiteInput field={input} name={name} text={text} reading={draft.reading} onTypedText={editor.setTypedText} onAnswer={editor.setAnswer} />
                      }
                    />
                  </div>
                  {!draft.picked && <p className={styles.hint}>{pickHint(target, editor, currentFile)}</p>}
                  {draft.picked && (
                    <>
                      {/* Đọc xong thì chữ máy đọc hiện ở dòng Máy đọc phía trên */}
                      {draft.reading && (
                        <p className={styles.hint} role="status">
                          Đang đọc chữ trong khung…
                        </p>
                      )}
                      <p className={styles.hint}>{target.suggest ? 'Sửa lại nếu máy đọc sai. Chọn lại trên tệp để đổi chỗ trích.' : 'Chọn lại trên tệp để đổi chỗ trích.'}</p>
                    </>
                  )}
                  {error && (
                    <p className={styles.error} role="alert">
                      {error}
                    </p>
                  )}
                  <div className={styles.buttons}>
                    {saved && (
                      <button type="button" className={`${styles.button} ${styles.danger}`} onClick={editor.remove}>
                        Xoá đoạn trích
                      </button>
                    )}
                    <span className={styles.gap} />
                    {editor.hasDraft && (
                      <button type="button" className={styles.button} onClick={editor.revert}>
                        Bỏ
                      </button>
                    )}
                    <button type="button" className={`${styles.button} ${styles.primary}`} disabled={!editor.canSave} onClick={editor.save}>
                      Lưu
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
