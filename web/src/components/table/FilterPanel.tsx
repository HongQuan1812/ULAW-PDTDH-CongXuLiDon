/* Nội dung bảng nổi "Lọc": cây điều kiện lọc.
   Nhóm gốc gồm các điều kiện và nhóm con (lồng tối đa MAX_FILTER_GROUP_DEPTH tầng); mỗi nhóm nối các mục bằng Và hoặc Hoặc.
   Mỗi nhóm một đường dọc bên trái, nhánh ngang vào từng mục; Và màu xanh, Hoặc màu cam. Giữa hai mục là nút ghi cách nối, bấm để đổi cả nhóm.
   Mỗi điều kiện: cột · nút "không" (bấm để phủ định điều kiện) · điều kiện ("=", "Trong khoảng" ở cột số / ngày, "Chứa" / "Bắt đầu bằng" / "Kết thúc bằng" ở cột chữ) · giá trị. */
import { Fragment } from 'react';
import {
  MAX_FILTER_GROUP_DEPTH,
  createFilterGroup,
  createFilterRule,
  defaultFilterOperator,
  filterOperators,
  isFilterGroup,
  removeFilterNode,
  updateFilterNode,
  type FieldOption,
  type FilterGroup,
  type FilterOperator,
  type FilterRule,
  type TableField,
} from './tableTools';
import { DateInput } from '../DateInput';
import { SelectPlaceholder } from '../SelectPlaceholder';
import { isIsoDate } from '../../lib/format';
import styles from './table.module.css';

interface FilterPanelProps<Row> {
  fields: readonly TableField<Row>[];
  /** Lựa chọn của các cột select không có lựa chọn cố định, theo tên cột (máy chủ gửi kèm trang, xem filterOptionsOf) */
  filterOptions: Readonly<Record<string, FieldOption[]>>;
  /** Bộ lọc: nhóm gốc */
  filters: FilterGroup;
  onChange: (filters: FilterGroup) => void;
  /** Cột của điều kiện mới thêm, vd 'status' */
  defaultFieldKey: string;
}

/** Tên cách nối hiện trên nút giữa hai mục và ở đầu nhóm con. */
const JOIN_LABELS = { and: 'Và', or: 'Hoặc' } as const;
const GROUP_JOIN_NOTES = { and: 'thỏa tất cả', or: 'thỏa ít nhất một' } as const;

/**
 * Bảng nổi Lọc.
 * @param props  xem FilterPanelProps
 * @returns      cây điều kiện lọc và các nút thêm điều kiện, thêm nhóm, xóa tất cả
 */
export function FilterPanel<Row>({ fields, filterOptions, filters, onChange, defaultFieldKey }: FilterPanelProps<Row>) {
  // Sửa một nhóm (kể cả nhóm gốc) hoặc một điều kiện; bỏ một mục (nhóm con hết mục thì bỏ luôn nhóm)
  const changeGroup = (groupId: number, change: (group: FilterGroup) => FilterGroup) =>
    onChange(groupId === filters.id ? change(filters) : updateFilterNode(filters, groupId, (node) => change(node as FilterGroup)));
  const changeRule = (ruleId: number, changes: Partial<FilterRule>) =>
    onChange(updateFilterNode(filters, ruleId, (node) => ({ ...node, ...changes }) as FilterRule));
  const removeNode = (nodeId: number) => onChange(removeFilterNode(filters, nodeId));

  // Thêm vào một nhóm: một điều kiện trống, hoặc một nhóm con nối ngược với nhóm cha, có sẵn hai điều kiện trống
  const newRule = () => createFilterRule(defaultFieldKey, defaultFilterOperator(fields, defaultFieldKey));
  const addRule = (groupId: number) => changeGroup(groupId, (group) => ({ ...group, children: [...group.children, newRule()] }));
  const addGroup = (groupId: number) =>
    changeGroup(groupId, (group) => {
      const childJoin = group.join === 'and' ? 'or' : 'and';
      const childGroup = createFilterGroup(childJoin, [newRule(), newRule()]);
      return { ...group, children: [...group.children, childGroup] };
    });
  const toggleJoin = (groupId: number) =>
    changeGroup(groupId, (group) => ({ ...group, join: group.join === 'and' ? 'or' : 'and' }));

  /**
   * Hai nút thêm của một nhóm.
   * @param group  nhóm được thêm vào
   * @param depth  tầng của nhóm (gốc là 0): tầng cuối không thêm được nhóm con
   * @returns      nút "+ Thêm điều kiện", "+ Thêm nhóm"
   */
  const addButtons = (group: FilterGroup, depth: number) => (
    <div className={styles.filterAdds}>
      <button type="button" className={styles.linkButton} onClick={() => addRule(group.id)}>
        + Thêm điều kiện
      </button>
      {depth < MAX_FILTER_GROUP_DEPTH && (
        <button type="button" className={styles.linkButton} onClick={() => addGroup(group.id)}>
          + Thêm nhóm
        </button>
      )}
    </div>
  );

  /**
   * Các mục của một nhóm, nối bằng đường dọc; giữa hai mục là nút đổi cách nối.
   * @param group  nhóm
   * @param depth  tầng của nhóm (gốc là 0)
   * @returns      khối các mục
   */
  const groupItems = (group: FilterGroup, depth: number) => (
    <div className={`${styles.filterGroup} ${group.join === 'or' ? styles.filterGroupOr : ''}`}>
      {group.children.map((node, index) => (
        <Fragment key={node.id}>
          {index > 0 && (
            <div className={styles.filterJoinRow}>
              <span className={styles.filterWire} />
              <button
                type="button"
                className={styles.filterJoin}
                title="Bấm để đổi Và / Hoặc cho cả nhóm"
                aria-label={`Cách nối: ${JOIN_LABELS[group.join]}. Bấm để đổi`}
                onClick={() => toggleJoin(group.id)}
              >
                {JOIN_LABELS[group.join]}
              </button>
            </div>
          )}
          <div className={styles.filterItem}>
            <span className={styles.filterWire} />
            <span className={styles.filterBranch} />
            {isFilterGroup(node) ? subGroup(node, depth + 1) : ruleRow(node)}
          </div>
        </Fragment>
      ))}
    </div>
  );

  /**
   * Khung một nhóm con: tên cách nối, nút bỏ nhóm, các mục, nút thêm.
   * @param group  nhóm con
   * @param depth  tầng của nhóm con (1 trở lên)
   * @returns      khung nhóm con
   */
  const subGroup = (group: FilterGroup, depth: number) => (
    <div className={styles.filterSubGroup}>
      <div className={styles.filterSubHead}>
        <span>Nhóm: {GROUP_JOIN_NOTES[group.join]}</span>
        <button type="button" className={`${styles.iconButton} ${styles.removeButton}`} aria-label="Bỏ nhóm lọc" onClick={() => removeNode(group.id)}>
          ×
        </button>
      </div>
      {groupItems(group, depth)}
      {addButtons(group, depth)}
    </div>
  );

  /**
   * Một điều kiện: cột, nút "không", "=" / "Trong khoảng", giá trị, nút bỏ.
   * Đổi cột hoặc đổi "=" / "Trong khoảng" thì xóa giá trị cũ.
   * @param rule  điều kiện
   * @returns     dòng điều kiện; cột không còn trong bảng thì không hiện
   */
  const ruleRow = (rule: FilterRule) => {
    const field = fields.find((candidate) => candidate.key === rule.fieldKey);
    if (!field) return null;
    const clearedValues = { value: '', from: '', to: '' };
    return (
      <>
        <div className={`${styles.filterRule} ${rule.operator === 'range' ? styles.filterRuleRange : ''}`}>
          <select aria-label="Cột" value={rule.fieldKey} onChange={(event) =>
              changeRule(rule.id, { fieldKey: event.target.value, operator: defaultFilterOperator(fields, event.target.value), ...clearedValues })
            }>
            {fields.map((candidate) => (
              <option key={candidate.key} value={candidate.key}>
                {candidate.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className={`${styles.filterNegate} ${rule.negate ? styles.filterNegateOn : ''}`}
            aria-pressed={Boolean(rule.negate)}
            title={rule.negate ? 'Đang phủ định điều kiện. Bấm để bỏ' : 'Bấm để phủ định điều kiện'}
            onClick={() => changeRule(rule.id, { negate: !rule.negate })}
          >
            không
          </button>
          <select
            aria-label="Điều kiện"
            value={rule.operator}
            onChange={(event) => {
              // Đổi giữa các điều kiện một ô (=, Chứa…) thì giữ chữ đã gõ; sang / bỏ "Trong khoảng" thì xóa
              const operator = event.target.value as FilterOperator;
              const keepValue = operator !== 'range' && rule.operator !== 'range';
              changeRule(rule.id, keepValue ? { operator } : { operator, ...clearedValues });
            }}
          >
            {filterOperators(field.type).map(([operator, label]) => (
              <option key={operator} value={operator}>
                {label}
              </option>
            ))}
          </select>
          <FilterValueInputs field={field} filterOptions={filterOptions} rule={rule} onChange={(changes) => changeRule(rule.id, changes)} />
        </div>
        <button type="button" className={`${styles.iconButton} ${styles.removeButton}`} aria-label="Bỏ điều kiện lọc" onClick={() => removeNode(rule.id)}>
          ×
        </button>
      </>
    );
  };

  return (
    <>
      <p className={styles.popTitle}>Lọc theo</p>
      {filters.children.length ? groupItems(filters, 0) : <p className={styles.emptyNote}>Chưa có bộ lọc nào.</p>}
      <div className={styles.popFoot}>
        {addButtons(filters, 0)}
        {filters.children.length > 0 && (
          <button type="button" className={`${styles.linkButton} ${styles.linkMuted}`} onClick={() => onChange({ ...filters, children: [] })}>
            Xóa tất cả
          </button>
        )}
      </div>
    </>
  );
}

/**
 * Ô nhập giá trị của một điều kiện lọc, theo kiểu cột và điều kiện:
 * select → danh sách chọn · chữ → ô chữ · số / ngày → một ô, hoặc hai ô "Từ … đến …" khi lọc trong khoảng.
 * @param field          cột của điều kiện
 * @param filterOptions  lựa chọn của các cột select không có lựa chọn cố định
 * @param rule           điều kiện đang sửa
 * @param onChange       gọi với phần giá trị thay đổi, vd { value: 'xet' }
 * @returns              các ô nhập
 */
function FilterValueInputs<Row>({
  field,
  filterOptions,
  rule,
  onChange,
}: {
  field: TableField<Row>;
  filterOptions: Readonly<Record<string, FieldOption[]>>;
  rule: FilterRule;
  onChange: (changes: Partial<FilterRule>) => void;
}) {
  if (field.type === 'select') {
    return (
      <select aria-label="Giá trị" value={rule.value} onChange={(event) => onChange({ value: event.target.value })}>
        <SelectPlaceholder />
        {(field.options ?? filterOptions[field.key] ?? []).map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }

  if (field.type === 'text') {
    return (
      <input
        aria-label="Giá trị"
        placeholder="Nhập giá trị"
        value={rule.value}
        onChange={(event) => onChange({ value: event.target.value })}
      />
    );
  }

  // Ngày: ô dd/mm/yyyy; ngày gõ dở thì chưa lọc
  if (field.type === 'date' || field.type === 'datetime') {
    const dateInput = (label: string, ruleValue: string, changeRule: (isoDate: string) => void) => (
      <DateInput aria-label={label} value={ruleValue} onValueChange={(nextValue) => changeRule(isIsoDate(nextValue) ? nextValue : '')} />
    );
    if (rule.operator === 'range') {
      return (
        <div className={`${styles.rangeGroup} ${styles.dateRangeGroup}`}>
          {dateInput('Từ ngày', rule.from, (from) => onChange({ from }))}
          <span className={styles.rangeTo}>đến</span>
          {dateInput('Đến ngày', rule.to, (to) => onChange({ to }))}
        </div>
      );
    }
    return dateInput('Ngày', rule.value, (value) => onChange({ value }));
  }

  // Số: "Từ … đến …" gom một cụm, không bị tách xuống hai dòng
  if (rule.operator === 'range') {
    return (
      <div className={styles.rangeGroup}>
        <input type="number" aria-label="Từ" placeholder="Từ" value={rule.from} onChange={(event) => onChange({ from: event.target.value })} />
        <span className={styles.rangeTo}>đến</span>
        <input type="number" aria-label="Đến" placeholder="Đến" value={rule.to} onChange={(event) => onChange({ to: event.target.value })} />
      </div>
    );
  }
  return (
    <input type="number" aria-label="Giá trị" placeholder="Nhập số" value={rule.value} onChange={(event) => onChange({ value: event.target.value })} />
  );
}
