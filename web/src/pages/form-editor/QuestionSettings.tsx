/* Cài đặt riêng theo loại câu hỏi trong trình soạn:
   các lựa chọn (Chọn một / Chọn nhiều / Danh sách thả xuống), các cột của bảng, định dạng, dung lượng tệp và thông tin cần xác minh trên tệp.
   Loại câu hỏi khác không có cài đặt riêng. */
import {
  FORM_TYPE_ISSUE_TARGET,
  TABLE_COLUMN_TYPES,
  TABLE_COLUMN_TYPE_LABEL,
  columnTag,
  type Question,
  type QuestionOf,
  type TableColumn,
  type TableColumnType,
} from '@ulaw/shared';
import { RequiredMark } from '../../components/Field';
import { GrowingTextarea } from '../../features/form-renderer/GrowingTextarea';
import { useDraftIssues } from './draftIssues';
import { IconButton } from '../../components/IconButton';
import { FileChecksEditor } from './FileChecksEditor';
import { OptionsEditor } from './OptionsEditor';
import { DEFAULT_MAX_MB, FILE_FORMAT_GROUPS, MAX_MB_LIMIT, removeTableColumn, replaceAt } from './formTypeDraft';
import styles from './FormTypeEditor.module.css';

/** Tiêu đề khối cài đặt theo loại câu hỏi. */
const SETTINGS_TITLE: Partial<Record<Question['type'], string>> = {
  radio: 'Các lựa chọn',
  check: 'Các lựa chọn',
  select: 'Các lựa chọn',
  table: 'Cài đặt bảng',
  file: 'Cài đặt tải tệp',
};

interface QuestionSettingsProps {
  question: Question;
  onChange: (nextQuestion: Question) => void;
}

/**
 * Khối cài đặt riêng của câu hỏi, nền nhạt viền đứt.
 * @param question  câu hỏi đang soạn
 * @param onChange  gọi với câu hỏi đã sửa
 * @returns         khối cài đặt; loại câu hỏi không có cài đặt riêng thì không hiện gì
 */
export function QuestionSettings({ question, onChange }: QuestionSettingsProps) {
  const title = SETTINGS_TITLE[question.type];
  if (!title) return null;
  const isChoice = question.type === 'radio' || question.type === 'check' || question.type === 'select';
  return (
    <div className={styles.settings}>
      {/* Tiêu đề khối; câu hỏi có lựa chọn thì tiêu đề nằm trong khối lựa chọn, cạnh nút ẩn / hiện */}
      {!isChoice && <p className={styles.settingsTitle}>{title}</p>}
      {isChoice && <ChoiceSettings title={title} question={question} onChange={onChange} />}
      {question.type === 'table' && <TableSettings question={question} onChange={onChange} />}
      {question.type === 'file' && <FileSettings question={question} onChange={onChange} />}
    </div>
  );
}

/**
 * Các lựa chọn của câu hỏi: tiêu đề khối (có dấu * vì lựa chọn không được để trống) và khối soạn lựa chọn ẩn / hiện được.
 * @param title     tiêu đề khối cài đặt, vd "Các lựa chọn"
 * @param question  câu hỏi Chọn một / Chọn nhiều / Danh sách thả xuống
 * @param onChange  gọi với câu hỏi đã sửa
 * @returns         khối soạn lựa chọn
 */
function ChoiceSettings({
  title,
  question,
  onChange,
}: {
  title: string;
  question: QuestionOf<'radio' | 'check' | 'select'>;
  onChange: (nextQuestion: Question) => void;
}) {
  const invalidTargets = useDraftIssues();
  return (
    <OptionsEditor
      heading={
        <span className={styles.settingsTitle}>
          {title}
          <RequiredMark />
        </span>
      }
      mark={question.type}
      options={question.options}
      limits={question.optionLimits}
      invalidOptionIndexes={question.options.flatMap((_, i) => (invalidTargets.has(FORM_TYPE_ISSUE_TARGET.option(question.id, i)) ? [i] : []))}
      optionLabel={(optionNumber) => `Lựa chọn ${optionNumber}`}
      onChange={(options, optionLimits) => onChange({ ...question, options, optionLimits })}
    />
  );
}

/**
 * Đổi kiểu một cột: giữ lại thuộc tính hợp với kiểu mới, bỏ thuộc tính của kiểu cũ.
 * @param column  cột đang soạn
 * @param type    kiểu mới
 * @returns       phần cần sửa của cột: chỉ cột Số có tính tổng; chỉ cột Chọn có lựa chọn, số lượng tối đa và cột tính riêng (mới đổi sang thì có sẵn một lựa chọn), cột Chọn, cột Ngày không có chữ gợi ý
 */
function columnTypeChanges(column: TableColumn, type: TableColumnType): Partial<TableColumn> {
  if (type === 'number') return { type, options: undefined, optionLimits: undefined, limitGroupColumns: undefined };
  if (type === 'select') return { type, options: column.options ?? ['Lựa chọn 1'], sum: undefined, sumLabel: undefined, placeholder: undefined };
  if (type === 'date') return { type, options: undefined, optionLimits: undefined, limitGroupColumns: undefined, sum: undefined, sumLabel: undefined, placeholder: undefined };
  return { type, options: undefined, optionLimits: undefined, limitGroupColumns: undefined, sum: undefined, sumLabel: undefined };
}

/**
 * Cài đặt bảng: tên gọi mỗi dòng, rồi mỗi cột một hàng (tên, mô tả nhỏ, chữ gợi ý, kiểu Chữ / Số / Ngày / Chọn, tính tổng, nút bỏ).
 * Chữ gợi ý (chữ mờ trong ô) chỉ cột Chữ, cột Số mới có.
 * Dưới tên cột là mã của cột trong file Word (mã bảng + tên cột).
 * Tên cột và mô tả dài thì tự xuống hàng như ô chữ trong bảng trả lời.
 * Chỉ cột Số mới tính tổng được. Cột Chọn có thêm danh sách lựa chọn cho người nộp đơn chọn, ngay dưới hàng của cột.
 * Còn một cột thì không bỏ được.
 * @param question  câu hỏi Bảng nhiều dòng
 * @param onChange  gọi với câu hỏi đã sửa
 * @returns         khối cài đặt bảng
 */
function TableSettings({ question, onChange }: { question: QuestionOf<'table'>; onChange: (nextQuestion: Question) => void }) {
  const setColumns = (columns: TableColumn[]) => onChange({ ...question, columns });
  const changeColumn = (index: number, changes: Partial<TableColumn>) =>
    setColumns(replaceAt(question.columns, index, { ...question.columns[index]!, ...changes }));
  const invalidTargets = useDraftIssues();

  return (
    <div className={styles.tableSettings}>
      <label className={`${styles.subLabel} ${styles.rowName}`}>
        Tên gọi mỗi dòng
        <GrowingTextarea className={styles.growing} value={question.rowName} onValueChange={(rowName) => onChange({ ...question, rowName })} />
        <small>Hiện ở nút “+ Thêm …” và dòng tổng, vd “môn”</small>
      </label>

      <div className={`${styles.columnsHead} ${styles.subLabel}`} aria-hidden="true">
        <span>
          Cột
          <RequiredMark />
        </span>
        <span>Mô tả ngắn</span>
        <span>Chữ gợi ý</span>
        <span>Kiểu</span>
        <span>Tính tổng</span>
        <span />
      </div>
      {question.columns.map((column, i) => (
        <div key={i} className={styles.column}>
          {/* Tên cột, mô tả dài thì tự xuống hàng; các ô cùng hàng trên cao bằng nhau.
              Mã của cột trong file Word nằm ở hàng dưới, ngay dưới ô tên cột */}
          <GrowingTextarea
            value={column.label}
            placeholder="Tên cột"
            aria-label={`Tên cột ${i + 1}`}
            aria-invalid={invalidTargets.has(FORM_TYPE_ISSUE_TARGET.column(question.id, i)) || undefined}
            onValueChange={(label) => changeColumn(i, { label })}
          />
          <code className={styles.columnCode} title="Mã của cột trong file Word">{`{${columnTag(question, column)}}`}</code>
          <GrowingTextarea value={column.sub ?? ''} placeholder="Làm rõ nội dung cột" aria-label={`Mô tả ngắn cột ${i + 1}`} onValueChange={(sub) => changeColumn(i, { sub })} />
          {/* Chữ mờ trong ô của người nộp đơn; cột Ngày, cột Chọn không dùng (ô ngày có sẵn dd/mm/yyyy, ô chọn ghi "— Chọn —") */}
          <GrowingTextarea
            value={column.placeholder ?? ''}
            placeholder={column.type === 'text' || column.type === 'number' ? 'VD: Luật Hình sự' : 'Không dùng'}
            disabled={column.type !== 'text' && column.type !== 'number'}
            aria-label={`Chữ gợi ý cột ${i + 1}`}
            onValueChange={(placeholder) => changeColumn(i, { placeholder: placeholder || undefined })}
          />
          <select
            value={column.type}
            aria-label={`Kiểu cột ${i + 1}`}
            onChange={(event) => changeColumn(i, columnTypeChanges(column, event.target.value as TableColumnType))}
          >
            {TABLE_COLUMN_TYPES.map((type) => (
              <option key={type} value={type}>
                {TABLE_COLUMN_TYPE_LABEL[type]}
              </option>
            ))}
          </select>
          <label className={styles.columnSum}>
            <input
              type="checkbox"
              checked={Boolean(column.sum)}
              disabled={column.type !== 'number'}
              aria-label={`Tính tổng cột ${i + 1}`}
              onChange={(event) => changeColumn(i, { sum: event.target.checked })}
            />
          </label>
          <IconButton icon="remove" label="Xóa cột" disabled={question.columns.length < 2} onClick={() => setColumns(removeTableColumn(question.columns, i))} />
          {column.type === 'select' && (
            <div className={styles.columnOptions}>
              <OptionsEditor
                heading={
                  <>
                    Các lựa chọn của cột {i + 1}
                    <RequiredMark />
                  </>
                }
                mark="select"
                options={column.options ?? []}
                limits={column.optionLimits}
                invalidOptionIndexes={(column.options ?? []).flatMap((_, k) => (invalidTargets.has(FORM_TYPE_ISSUE_TARGET.columnOption(question.id, i, k)) ? [k] : []))}
                optionLabel={(optionNumber) => `Lựa chọn ${optionNumber} của cột ${i + 1}`}
                onChange={(options, optionLimits) => changeColumn(i, { options, optionLimits })}
              />
              <LimitGroupPicker columns={question.columns} columnIndex={i} onChange={(limitGroupColumns) => changeColumn(i, { limitGroupColumns })} />
            </div>
          )}
        </div>
      ))}
      <button
        type="button"
        className={styles.linkButton}
        onClick={() => setColumns([...question.columns, { label: `Cột ${question.columns.length + 1}`, type: 'text' }])}
      >
        + Thêm cột
      </button>
    </div>
  );
}

/**
 * Chọn các cột để tính số Tối đa theo tổ hợp cột: không đánh dấu thì chỉ cột này, đánh dấu thì cột này + các cột được đánh dấu
 * (vd cột Lớp + cột Loại: mỗi cặp Lớp – Loại tối đa N).
 * Chỉ có tác dụng khi cột có lựa chọn đặt số Tối đa. Kiểu cột nào cũng được; chữ so sau khi bỏ khoảng trắng, bỏ dấu, không phân biệt hoa thường.
 * @param columns      các cột của bảng
 * @param columnIndex  cột Chọn đang soạn
 * @param onChange     gọi với thứ tự các cột kết hợp, tăng dần (không còn cột nào thì undefined)
 * @returns            hàng ô đánh dấu, mỗi cột khác một ô
 */
function LimitGroupPicker({
  columns,
  columnIndex,
  onChange,
}: {
  columns: readonly TableColumn[];
  columnIndex: number;
  onChange: (limitGroupColumns: number[] | undefined) => void;
}) {
  const chosen = new Set(columns[columnIndex]?.limitGroupColumns ?? []);
  const otherIndexes = columns.flatMap((_, index) => (index === columnIndex ? [] : [index]));
  if (!otherIndexes.length) return null;

  /** Đánh dấu / bỏ một cột kết hợp. */
  const toggle = (index: number, checked: boolean) => {
    const next = new Set(chosen);
    if (checked) next.add(index);
    else next.delete(index);
    onChange(next.size ? [...next].sort((a, b) => a - b) : undefined);
  };

  return (
    <div className={styles.limitGroup}>
      <span className={styles.subLabel}>Tính số Tối đa theo tổ hợp cột</span>
      <div className={styles.formats}>
        {otherIndexes.map((index) => (
          <label key={index} className={styles.check}>
            <input type="checkbox" checked={chosen.has(index)} onChange={(event) => toggle(index, event.target.checked)} />
            {columns[index]!.label.trim() || `Cột ${index + 1}`}
          </label>
        ))}
      </div>
    </div>
  );
}

/**
 * Cài đặt tải tệp: các nhóm định dạng cho phép (ô đánh dấu), dung lượng tối đa mỗi tệp (1–50 MB), thông tin cần xác minh trên tệp.
 * @param question  câu hỏi Tải tệp
 * @param onChange  gọi với câu hỏi đã sửa
 * @returns         hai cột: Định dạng cho phép | Tối đa mỗi tệp (MB); dưới cùng, trải hết chiều ngang: Thông tin cần xác minh
 */
function FileSettings({ question, onChange }: { question: QuestionOf<'file'>; onChange: (nextQuestion: Question) => void }) {
  /** Đánh dấu / bỏ một nhóm định dạng; giữ thứ tự đuôi tệp theo thứ tự các nhóm. */
  const toggleFormats = (extensions: readonly string[], checked: boolean) => {
    const accepted = new Set(question.accept);
    extensions.forEach((extension) => (checked ? accepted.add(extension) : accepted.delete(extension)));
    const ordered = FILE_FORMAT_GROUPS.flatMap(([groupExtensions]) => groupExtensions).filter((extension) => accepted.has(extension));
    onChange({ ...question, accept: ordered });
  };
  const formatsInvalid = useDraftIssues().has(FORM_TYPE_ISSUE_TARGET.fileFormats(question.id));

  return (
    <div className={styles.fileSettings}>
      <div className={styles.fileColumn}>
        <span className={styles.subLabel}>
          Định dạng cho phép
          <RequiredMark />
        </span>
        <div className={`${styles.formats} ${formatsInvalid ? styles.formatsInvalid : ''}`}>
          {FILE_FORMAT_GROUPS.map(([extensions, label]) => (
            <label key={label} className={styles.check}>
              <input
                type="checkbox"
                checked={extensions.every((extension) => question.accept.includes(extension))}
                aria-invalid={formatsInvalid || undefined}
                onChange={(event) => toggleFormats(extensions, event.target.checked)}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </div>
      <label className={`${styles.fileColumn} ${styles.subLabel}`}>
        Tối đa mỗi tệp (MB)
        <input
          type="number"
          min={1}
          max={MAX_MB_LIMIT}
          value={question.maxMB}
          onChange={(event) => onChange({ ...question, maxMB: Math.min(MAX_MB_LIMIT, Math.max(1, Number(event.target.value) || DEFAULT_MAX_MB)) })}
        />
      </label>
      <FileChecksEditor question={question} onChange={onChange} />
    </div>
  );
}
