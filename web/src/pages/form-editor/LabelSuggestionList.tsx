/* Danh sách nhãn gợi ý dưới ô nhập nhãn: mỗi nhóm nhãn cùng nghĩa một cụm, mỗi nhãn một ô tick, đầu cụm có nút Chọn cả nhóm, Bỏ chọn.
   Tick là thêm vào key, bỏ tick là gỡ ra. Con trỏ luôn ở ô gõ; phím lên / xuống, Enter do ô gõ xử lí (EvidenceLabelsInput). */
import { useEffect, useRef } from 'react';
import { hasEvidenceLabel, tickEvidenceLabels } from './formTypeDraft';
import styles from './FormTypeEditor.module.css';

/** Một chỗ bấm được trong danh sách. */
export interface SuggestionRow {
  /** Các nhãn sẽ thêm / gỡ: một nhãn, hoặc mọi nhãn của nhóm */
  labels: readonly string[];
  /** toggle: ô tick của một nhãn · add: nút Chọn cả nhóm · remove: nút Bỏ chọn */
  action: 'toggle' | 'add' | 'remove';
  /** Nhóm thứ mấy */
  groupIndex: number;
}

/**
 * Các chỗ bấm được của danh sách, theo thứ tự hiện (cũng là thứ tự phím lên / xuống đi qua).
 * @param groups  các nhóm nhãn gợi ý
 * @returns       mỗi nhóm: nút Chọn cả nhóm, Bỏ chọn (nhóm từ hai nhãn) rồi từng nhãn
 */
export function suggestionRows(groups: readonly (readonly string[])[]): SuggestionRow[] {
  return groups.flatMap((group, groupIndex): SuggestionRow[] => [
    ...(group.length > 1 ? (['add', 'remove'] as const).map((action) => ({ labels: group, action, groupIndex })) : []),
    ...group.map((label) => ({ labels: [label], action: 'toggle' as const, groupIndex })),
  ]);
}

/**
 * Các nhãn của key sau khi bấm một chỗ trong danh sách.
 * @param labels  các nhãn đang có
 * @param row     chỗ vừa bấm
 * @returns       các nhãn mới
 */
export function labelsAfterRow(labels: readonly string[], row: SuggestionRow): string[] {
  const isAdding = row.action === 'toggle' ? !hasEvidenceLabel(labels, row.labels[0]!) : row.action === 'add';
  return tickEvidenceLabels(labels, row.labels, isAdding);
}

/** Id của một dòng, để ô gõ báo cho trình đọc màn hình dòng đang chọn. */
export const suggestionRowId = (listId: string, rowIndex: number) => `${listId}-${rowIndex}`;

interface LabelSuggestionListProps {
  id: string;
  /** Nhãn của key nào, cho trình đọc màn hình */
  name: string;
  rows: readonly SuggestionRow[];
  /** Các nhãn key đang có: dòng nào có rồi thì đang tick */
  labels: readonly string[];
  /** Dòng đang chọn bằng phím; null = không có */
  activeIndex: number | null;
  onPick: (row: SuggestionRow) => void;
}

/**
 * Danh sách nhãn gợi ý.
 * @param props  xem LabelSuggestionListProps
 * @returns      khung nổi, dài quá thì cuộn
 */
export function LabelSuggestionList({ id, name, rows, labels, activeIndex, onPick }: LabelSuggestionListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (activeIndex !== null) listRef.current?.querySelectorAll('[role="option"]')[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  /** Nút Chọn cả nhóm / Bỏ chọn; bấm không đổi gì (đã chọn hết, chưa chọn nhãn nào) thì mờ đi. */
  const renderGroupButton = (row: SuggestionRow, rowIndex: number) => (
    <span
      key={rowIndex}
      id={suggestionRowId(id, rowIndex)}
      role="option"
      aria-selected={false}
      aria-disabled={labelsAfterRow(labels, row).length === labels.length}
      className={`${styles.suggestionButton} ${rowIndex === activeIndex ? styles.suggestionActive : ''}`}
      onClick={() => onPick(row)}
    >
      {row.action === 'add' ? 'Chọn cả nhóm' : 'Bỏ chọn'}
    </span>
  );

  /** Một nhãn: ô tick, tên nhãn. */
  const renderLabel = (row: SuggestionRow, rowIndex: number) => {
    const isTicked = hasEvidenceLabel(labels, row.labels[0]!);
    return (
      <div
        key={rowIndex}
        id={suggestionRowId(id, rowIndex)}
        role="option"
        aria-selected={isTicked}
        className={`${styles.suggestion} ${rowIndex === activeIndex ? styles.suggestionActive : ''}`}
        onClick={() => onPick(row)}
      >
        <input type="checkbox" checked={isTicked} readOnly tabIndex={-1} aria-hidden="true" />
        <span>{row.labels[0]}</span>
      </div>
    );
  };

  /** Một nhóm: hàng nút ở đầu (nhóm từ hai nhãn), dưới là các nhãn. */
  const renderGroup = (groupIndex: number) => {
    const entries = rows.map((row, rowIndex) => ({ row, rowIndex })).filter(({ row }) => row.groupIndex === groupIndex);
    const buttons = entries.filter(({ row }) => row.action !== 'toggle');
    return (
      <div key={groupIndex} role="group" aria-label={`Nhóm ${groupIndex + 1}`}>
        {buttons.length > 0 && <div className={styles.suggestionHead}>{buttons.map(({ row, rowIndex }) => renderGroupButton(row, rowIndex))}</div>}
        {entries.filter(({ row }) => row.action === 'toggle').map(({ row, rowIndex }) => renderLabel(row, rowIndex))}
      </div>
    );
  };

  return (
    // Giữ con trỏ trong ô gõ, để bấm tick không làm ô mất focus mà thêm luôn chữ đang gõ dở
    <div ref={listRef} id={id} role="listbox" aria-multiselectable="true" aria-label={`Nhãn gợi ý, key ${name}`} className={styles.suggestions} onMouseDown={(event) => event.preventDefault()}>
      {[...new Set(rows.map(({ groupIndex }) => groupIndex))].map(renderGroup)}
    </div>
  );
}
