/* Bảng Thông tin cần xác minh trong trình xem tệp (nộp đơn, sửa đơn), theo bảng Đoạn trích của trình xem Quản lý công việc: nằm bên trái tệp (≤ 720px: dưới tệp).
   Mỗi thông tin một dòng (màu, tên, kiểu, chữ đã ghi hoặc Chưa trích). Bấm một dòng để trích: chỉ chỗ trên tệp → máy điền chữ → sửa nếu cần → Lưu.
   Lúc xem đơn: mỗi dòng có nhãn so, chữ người nộp ghi, chữ máy đọc; bấm thì tới chỗ đã trích. */
import { useEffect, useRef } from 'react';
import { CHECK_KIND_LABEL, previewKindOf, type CiteTurn } from '@ulaw/shared';
import { CiteMatchPill } from '../../components/StatusPill';
import { CiteTexts } from './CiteTexts';
import { hueOf, hitStyle } from './citeHits';
import type { CitePlace } from './citePick';
import { canCiteFile, type CiteEditor } from './useCiteEditor';
import styles from './CitePanel.module.css';

/**
 * Cách trích trên tệp đang mở.
 * @param fileName   tên tệp đang mở
 * @param manyFiles  câu trả lời có nhiều tệp (chuyển được sang tệp khác)
 * @returns          câu hướng dẫn
 */
function pickHint(fileName: string, manyFiles: boolean): string {
  if (!canCiteFile(fileName)) {
    return manyFiles
      ? 'Tệp này không trích được. Chuyển sang ảnh JPG, PNG, tệp PDF hoặc Word .docx ở dải tệp phía trên.'
      : 'Tệp này không trích được. Hãy tải lên ảnh JPG, PNG, tệp PDF hoặc Word .docx.';
  }
  const kind = previewKindOf(fileName);
  if (kind === 'image') return 'Kéo khung quanh chỗ có thông tin trên ảnh.';
  if (kind === 'pdf') return 'Bôi đen chữ có thông tin; trang scan (chỉ có hình) thì kéo khung.';
  return 'Bôi đen đoạn chữ có thông tin.';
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
  const { checks, files, activeId, draft, error, readOnly } = editor;
  const citedCount = checks.filter((check) => files.some((file) => file.cites?.some((cite) => cite.checkId === check.id))).length;

  // Chỉ xem: thông tin đang chọn nằm khuất dưới bảng (nhiều thông tin, điện thoại) thì cuộn bảng tới nó
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (readOnly && activeId) listRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [readOnly, activeId]);

  return (
    <aside className={styles.panel} aria-labelledby="cite-panel-title">
      <div className={styles.head}>
        <h2 id="cite-panel-title">Thông tin cần xác minh</h2>
        <p className={styles.sub}>
          {readOnly ? 'Bấm một thông tin để tới chỗ đã trích trên tệp.' : `Đã trích ${citedCount}/${checks.length}. Chọn một thông tin rồi chỉ chỗ có nó trên tệp.`}
        </p>
      </div>
      <ul ref={listRef} className={styles.list}>
        {checks.map((check, index) => {
          const [fill, line] = hueOf(index);
          const fileIndex = files.findIndex((file) => file.cites?.some((cite) => cite.checkId === check.id));
          const saved = fileIndex >= 0 ? files[fileIndex]!.cites!.find((cite) => cite.checkId === check.id)! : null;
          const active = check.id === activeId;
          const draftFile = draft ? files[draft.fileIndex] : undefined;
          return (
            <li key={check.id} className={`${styles.item} ${active ? styles.active : ''}`} style={hitStyle({ fill, line })}>
              <button type="button" className={styles.itemButton} aria-expanded={readOnly ? undefined : active} aria-current={readOnly && active} disabled={readOnly && !saved} onClick={() => editor.choose(check.id)}>
                <span className={styles.itemHead}>
                  <span className={styles.dot} aria-hidden="true" />
                  <span className={styles.label}>{check.label}</span>
                  <span className={styles.kindTag}>{CHECK_KIND_LABEL[check.kind]}</span>
                  {readOnly && saved ? (
                    <CiteMatchPill kind={check.kind} cite={saved} />
                  ) : (
                    <span className={saved ? styles.done : styles.missing}>{saved ? '✔ Đã trích' : 'Chưa trích'}</span>
                  )}
                </span>
                {readOnly && saved && <CiteTexts kind={check.kind} cite={saved} />}
                {!readOnly && saved && !active && <span className={styles.text}>{saved.typedText}</span>}
              </button>

              {active && !readOnly && (
                <div className={styles.compose}>
                  {!draft && <p className={styles.hint}>{pickHint(currentFile, files.length > 1)}</p>}
                  {draft && (
                    <>
                      <p className={styles.where}>{draftFile ? placeText(draftFile.name, draft.place) : ''}</p>
                      {/* Chữ máy đọc: ô xám có khoá, chỉ xem */}
                      <label className={styles.fieldLabel} htmlFor={`cite-machine-${check.id}`}>
                        Máy đọc được
                      </label>
                      <textarea
                        id={`cite-machine-${check.id}`}
                        className={styles.area}
                        rows={2}
                        readOnly
                        value={draft.reading ? '' : draft.machineText}
                        placeholder={draft.reading ? 'Đang đọc chữ trong khung…' : 'Máy không đọc ra chữ. Hãy ghi chữ bạn thấy.'}
                      />
                      <label className={styles.fieldLabel} htmlFor={`cite-typed-${check.id}`}>
                        Chữ bạn ghi
                      </label>
                      <textarea
                        id={`cite-typed-${check.id}`}
                        className={styles.area}
                        rows={2}
                        value={draft.typedText}
                        placeholder={draft.reading ? 'Đợi máy đọc xong, hoặc gõ luôn' : `Ghi ${check.label.toLowerCase()} đúng như trên tệp`}
                        onChange={(event) => editor.setTypedText(event.target.value)}
                      />
                      <p className={styles.hint}>Sửa lại nếu máy đọc sai. Chọn lại trên tệp để đổi chỗ trích.</p>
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
                    <button
                      type="button"
                      className={`${styles.button} ${styles.primary}`}
                      disabled={!draft || draft.reading || !draft.typedText.trim()}
                      onClick={editor.save}
                    >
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
