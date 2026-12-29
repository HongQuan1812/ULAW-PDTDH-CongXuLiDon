/* Bảng các mục cần trích trong trình xem tệp (nộp đơn, sửa đơn), theo bảng Đoạn trích của trình xem Quản lý công việc: nằm bên trái tệp (≤ 720px: dưới tệp).
   Mỗi mục một dòng (màu, tên, đã trích hoặc Chưa trích, nhãn kết quả so). Bấm một dòng để trích: chỉ chỗ trên tệp → máy đọc chữ → Lưu.
   Câu Tải tệp: người nộp sửa chữ máy điền sẵn. Minh chứng của câu trả lời: ghi rõ khung phải chứa những gì, không phải ghi chữ.
   Lúc xem đơn: mỗi dòng có nhãn so, chữ người nộp ghi, chữ máy đọc; bấm thì tới chỗ đã trích. */
import { Fragment, useEffect, useRef } from 'react';
import { previewKindOf, type CiteTurn } from '@ulaw/shared';
import { CiteParts } from './CiteParts';
import { CiteTexts } from './CiteTexts';
import { hueOf, hitStyle } from './citeHits';
import type { CitePlace } from './citePick';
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

/** Chữ ghi góc xoay khi trích (khung trên ảnh đã xoay). */
const TURN_TEXT: Record<CiteTurn, string> = { 0: '', 90: ', xoay 90°', 180: ', xoay 180°', 270: ', xoay 270°' };

/**
 * Chỗ trích, viết gọn.
 * @param fileName  tên tệp chứa đoạn trích
 * @param place     chỗ trích
 * @returns         vd "cccd.jpg · khung" · "bang-diem.pdf · trang 2, bôi đen"
 */
function placeText(fileName: string, place: CitePlace): string {
  const page = previewKindOf(fileName) === 'pdf' ? `trang ${place.page}, ` : '';
  return `${fileName} · ${page}${place.kind === 'box' ? `khung${TURN_TEXT[place.turn]}` : 'bôi đen'}`;
}

/**
 * @param editor       trạng thái trích (useCiteEditor)
 * @param currentFile  tên tệp đang mở
 * @returns            bảng bên cạnh tệp
 */
export function CitePanel({ editor, currentFile }: { editor: CiteEditor; currentFile: string }) {
  const { targets, files, activeId, draft, draftMatches, error, readOnly, citedCount } = editor;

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
          const draftFile = draft ? files[draft.fileIndex] : undefined;
          // Đang trích lại thì nhãn theo đoạn đang trích, còn lại theo đoạn đã lưu
          const matches = active && !readOnly ? draftMatches : saved && target.matchesOf(saved);
          return (
            <li key={target.id} data-active={active || undefined} className={`${styles.item} ${active ? styles.active : ''}`} style={hitStyle({ fill, line })}>
              <button type="button" className={styles.itemButton} aria-expanded={readOnly ? undefined : active} aria-current={readOnly && active} disabled={readOnly && !saved} onClick={() => editor.choose(target.id)}>
                <span className={styles.itemHead}>
                  <span className={styles.dot} aria-hidden="true" />
                  <span className={styles.label}>{target.label}</span>
                  {!(readOnly && saved) && <span className={saved ? styles.done : styles.missing}>{saved ? '✔ Đã trích' : 'Chưa trích'}</span>}
                </span>
                <span className={styles.text}>
                  <CiteParts target={target} matches={matches} typedTexts={active && draft ? draft.typedTexts : undefined} />
                </span>
                {readOnly && saved && <CiteTexts cite={saved} />}
                {!readOnly && saved?.typedTexts.length === 1 && !active && <span className={styles.text}>{saved.typedTexts[0]}</span>}
              </button>

              {active && !readOnly && (
                <div className={styles.compose}>
                  {!draft && <p className={styles.hint}>{pickHint(target, editor, currentFile)}</p>}
                  {draft && (
                    <>
                      <p className={styles.where}>{draftFile ? placeText(draftFile.name, draft.place) : ''}</p>
                      {/* Chữ máy đọc: ô xám có khoá, chỉ xem */}
                      <label className={styles.fieldLabel} htmlFor="cite-machine">
                        Máy đọc được
                      </label>
                      <textarea
                        id="cite-machine"
                        className={styles.area}
                        rows={2}
                        readOnly
                        value={draft.reading ? '' : draft.machineText}
                        placeholder={draft.reading ? 'Đang đọc chữ trong khung…' : target.typing ? 'Máy không đọc ra chữ. Hãy ghi chữ bạn thấy.' : 'Máy không đọc ra chữ.'}
                      />
                      {/* Khung nhiều key: mỗi key một ô, tên ô là tên key */}
                      {target.typing?.names.map((name, nameIndex, names) => (
                        <Fragment key={nameIndex}>
                          <label className={styles.fieldLabel} htmlFor={`cite-typed-${nameIndex}`}>
                            {names.length > 1 ? name : 'Chữ bạn ghi'}
                          </label>
                          <textarea
                            id={`cite-typed-${nameIndex}`}
                            className={styles.area}
                            rows={names.length > 1 ? 1 : 2}
                            value={draft.typedTexts[nameIndex] ?? ''}
                            placeholder={draft.reading ? 'Đợi máy đọc xong, hoặc gõ luôn' : `Ghi ${name.toLowerCase()} đúng như trên tệp`}
                            onChange={(event) => editor.setTypedText(nameIndex, event.target.value)}
                          />
                        </Fragment>
                      ))}
                      <p className={styles.hint}>{target.typing ? 'Sửa lại nếu máy đọc sai. Chọn lại trên tệp để đổi chỗ trích.' : 'Chọn lại trên tệp để đổi chỗ trích.'}</p>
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
                    {draft && (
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
