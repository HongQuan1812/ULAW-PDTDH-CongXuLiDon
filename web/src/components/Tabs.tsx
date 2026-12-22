/* Hàng tab ngang dùng chung: Cấu hình email (lúc gửi email), trang Thống kê.
   Phím ← → chuyển sang tab bên cạnh (vòng lại đầu / cuối). Nơi dùng tự vẽ phần nội dung, gắn id tabPanelId và aria-labelledby tabButtonId. */
import type { KeyboardEvent, ReactNode } from 'react';
import styles from './Tabs.module.css';

/** Một tab. */
export interface TabItem<Id extends string> {
  id: Id;
  /** chữ (và chấm, nhãn…) trên tab */
  content: ReactNode;
  /** lớp thêm cho nút tab */
  className?: string;
}

/**
 * id của nút tab, để phần nội dung ghi aria-labelledby.
 * @param idPrefix  tiền tố riêng của hàng tab, vd 'email'
 * @param tabId     id tab
 * @returns         vd 'email-tab-nop'
 */
export function tabButtonId(idPrefix: string, tabId: string): string {
  return `${idPrefix}-tab-${tabId}`;
}

/**
 * id của phần nội dung tab.
 * @param idPrefix  tiền tố riêng của hàng tab
 * @returns         vd 'email-panel'
 */
export function tabPanelId(idPrefix: string): string {
  return `${idPrefix}-panel`;
}

interface TabsProps<Id extends string> {
  /** tiền tố id riêng của hàng tab */
  idPrefix: string;
  /** tên cả hàng tab cho trình đọc màn hình */
  label: string;
  tabs: readonly TabItem<Id>[];
  selectedId: Id;
  onSelect: (tabId: Id) => void;
  /** lớp thêm cho hàng tab (vd đệm hai bên) */
  className?: string;
}

/**
 * Hàng tab.
 * @param props  xem TabsProps
 * @returns      role="tablist"
 */
export function Tabs<Id extends string>({ idPrefix, label, tabs, selectedId, onSelect, className = '' }: TabsProps<Id>) {
  const selectedIndex = tabs.findIndex((tab) => tab.id === selectedId);

  // Phím ← →: chọn tab bên cạnh và đưa con trỏ tới đó
  const moveTab = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 1 : tabs.length - 1;
    const nextTab = tabs[(selectedIndex + step) % tabs.length]!;
    onSelect(nextTab.id);
    document.getElementById(tabButtonId(idPrefix, nextTab.id))?.focus();
  };

  return (
    <div className={`${styles.tabs} ${className}`} role="tablist" aria-label={label} onKeyDown={moveTab}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          id={tabButtonId(idPrefix, tab.id)}
          type="button"
          role="tab"
          aria-selected={tab.id === selectedId}
          aria-controls={tabPanelId(idPrefix)}
          tabIndex={tab.id === selectedId ? 0 : -1}
          className={`${styles.tab} ${tab.className ?? ''}`}
          onClick={() => onSelect(tab.id)}
        >
          {tab.content}
        </button>
      ))}
    </div>
  );
}
