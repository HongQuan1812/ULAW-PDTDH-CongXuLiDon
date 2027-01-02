/* BẢNG ĐỂ LỌC: file Excel danh sách đơn để cán bộ lọc chỗ phải xem lại. Không cần mẫu: các cột như file mẫu danh sách đơn dựng sẵn
   (formListStarterColumns ở exports--xlsx.ts), thêm tầng so khớp.
   - Đầu cột ba tầng: tên bảng (câu hỏi) → chỗ phải so → Nhập tay (Họ tên, MSSV: Hồ sơ), Máy đọc, Kết quả; chỗ không so chỉ có 1 cột, tên đứng ngang hàng tên chỗ phải so rồi gộp dọc xuống.
     Loại đơn không có chỗ phải so thì chỉ còn hai tầng. Nút lọc ở tầng dưới cùng.
   - Câu dạng bảng: mỗi dòng của bảng một hàng; thông tin đơn, câu khác lặp lại ở mọi hàng, không gộp ô (ô gộp thì Excel lọc mất dữ liệu).
   Xuất theo mẫu (gộp ô, để in) ở exports--xlsx.ts. Backend (api/src/exports) dùng. */
import type { Question, QuestionOf } from '../aux-schema/form-types--question-types';
import type { FormSection } from '../aux-schema/form-types--sections';
import type { AnswerValue, FormEvidence, TableCell } from '../aux-schema/forms--answers';
import { FORM_STATUS_LABEL } from '../aux-schema/forms--statuses';
import { answerText, tableCellText, type ExportSource } from './exports--tags';
import { loadExcelJs, writeWorkbook } from './exports--xlsx';
import { answerPlaceOf, evidenceKeySlots, extraKeyOf, needsEvidence, usedChecks, type EvidenceApplicant, type EvidenceKeySlot } from './forms--evidence-items';
import { EVIDENCE_MATCH_LABEL, fileCheckResults, questionEvidenceResult, type EvidenceKeyResult, type EvidenceMatch } from './forms--evidence-match';

/** Một lá đơn để dựng bảng: thông tin như lúc điền mẫu, thêm MSSV ghi trong đơn và minh chứng. */
export interface FilterTableForm extends ExportSource {
  studentId: string | null;
  evidence: FormEvidence;
}

/** Các đơn của một phiên bản, thành một sheet. */
export interface FilterTableGroup {
  sheetName: string;
  /** Các phần của phiên bản (nội dung khóa từ lúc mở nên mọi đơn của phiên bản đều theo) */
  sections: readonly FormSection[];
  forms: readonly FilterTableForm[];
}

/** Giá trị một ô: số, ngày giữ đúng kiểu để Excel lọc theo khoảng. */
type FilterCell = string | number | Date;

/** Giá trị của một cột ở một đơn: một giá trị lặp lại ở mọi hàng, hoặc mỗi dòng của bảng một giá trị. */
type ColumnFill = FilterCell | FilterCell[];

/** Một cột của bảng. */
interface FilterColumn {
  /** Chữ ba tầng đầu cột, trên xuống: tên bảng (câu hỏi), chỗ phải so, tên cột; "" = tầng đó để trống */
  headers: readonly [string, string, string];
  /** formNumber: số thứ tự của đơn trong sheet, từ 1 */
  fillOf: (form: FilterTableForm, formNumber: number) => ColumnFill;
}

/** Phần chung của kết quả so một key. */
type MatchedText = Pick<EvidenceKeyResult, 'value' | 'machineText' | 'unassigned' | 'match'>;

/** Xấu nhất trước, để lấy một kết quả cho câu có nhiều lựa chọn chung một ô. */
const WORST_FIRST: readonly EvidenceMatch[] = ['mismatch', 'unread', 'absent', 'missing', 'review', 'match'];

/** Số kí tự tối đa của một ô Excel. */
const MAX_CELL_LENGTH = 32767;

/* ---------- Giá trị của ô ---------- */

/**
 * Ngày đúng kiểu ngày của Excel.
 * @param isoDateTime  'YYYY-MM-DD', có thể kèm giờ
 * @returns            ngày (UTC, vì Excel lưu ngày không kèm múi giờ); không phải ngày: null
 */
function toExcelDate(isoDateTime: unknown): Date | null {
  if (typeof isoDateTime !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(isoDateTime)) return null;
  const date = new Date(`${isoDateTime.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Câu trả lời dưới dạng giá trị ô; chưa trả lời: "". */
const answerCell = (question: Question, answer: AnswerValue | undefined): FilterCell => (question.type === 'date' ? toExcelDate(answer) : null) ?? answerText(question, answer);

/** Giá trị một cột của câu dạng bảng, theo từng dòng. */
function tableColumnCells(question: QuestionOf<'table'>, columnIndex: number, answer: AnswerValue | undefined): FilterCell[] {
  const column = question.columns[columnIndex]!;
  const rows = (Array.isArray(answer) ? answer : []) as TableCell[][];
  return rows.map((row) => (column.type === 'date' ? toExcelDate(row[columnIndex]) : null) ?? tableCellText(column, row[columnIndex]));
}

/* ---------- Các cột ---------- */

/** Hồ sơ của đơn, để so định danh trên giấy. */
const applicantOf = (form: FilterTableForm): EvidenceApplicant => ({ name: form.applicant.name, studentId: form.studentId });

/** Các cột thông tin đơn, đứng đầu bảng. */
const COMMON_COLUMNS: readonly FilterColumn[] = [
  { header: 'STT', fillOf: (_form: FilterTableForm, formNumber: number) => formNumber },
  { header: 'Mã đơn', fillOf: (form: FilterTableForm) => form.code },
  { header: 'Họ và tên', fillOf: (form: FilterTableForm) => form.applicant.name },
  { header: 'MSSV', fillOf: (form: FilterTableForm) => form.studentId ?? '' },
  { header: 'Lớp', fillOf: (form: FilterTableForm) => form.mainStudent?.className ?? '' },
  { header: 'Ngày nộp', fillOf: (form: FilterTableForm) => toExcelDate(form.submittedAt) ?? '' },
  { header: 'Trạng thái', fillOf: (form: FilterTableForm) => FORM_STATUS_LABEL[form.status] },
].map(({ header, fillOf }) => ({ headers: ['', '', header], fillOf }));

/**
 * Ba cột Nhập tay (hoặc Hồ sơ), Máy đọc, Kết quả của một chỗ phải so.
 * @param top        tên bảng (câu hỏi) chứa chỗ này; "" = chỗ này là cả câu hỏi
 * @param place      tên chỗ phải so
 * @param resultsOf  kết quả của chỗ này ở một đơn: từng dòng của bảng (mảng), hoặc một kết quả cho cả đơn; không có gì để so: null
 * @param typedOf    giá trị cột đầu; bỏ trống thì lấy chữ đem so
 * @param source     tên cột đầu: 'Nhập tay', hoặc 'Hồ sơ' với Họ tên, MSSV lấy từ hệ thống
 * @returns          ba cột
 */
function matchColumns(top: string, place: string, resultsOf: (form: FilterTableForm) => MatchedText | MatchedText[] | null, typedOf?: (form: FilterTableForm) => ColumnFill, source: 'Nhập tay' | 'Hồ sơ' = 'Nhập tay'): FilterColumn[] {
  const fillWith = (textOf: (result: MatchedText) => string) => (form: FilterTableForm): ColumnFill => {
    const results = resultsOf(form);
    return Array.isArray(results) ? results.map(textOf) : results ? textOf(results) : '';
  };
  return [
    { headers: [top, place, source], fillOf: typedOf ?? fillWith(({ value }) => value) },
    { headers: [top, place, 'Máy đọc'], fillOf: fillWith(machineCell) },
    { headers: [top, place, 'Kết quả'], fillOf: fillWith(({ match }) => EVIDENCE_MATCH_LABEL[match]) },
  ];
}

/** Chữ cột Máy đọc: máy chưa biết phần nào là của chỗ này thì ghi các chữ còn lại trong khung, như dòng Chưa xác định ở trình xem. */
const machineCell = ({ machineText, unassigned }: MatchedText): string => machineText || (unassigned.length ? `Chưa xác định: ${unassigned.join(' · ')}` : '');

/** Gom kết quả các lựa chọn của câu Chọn nhiều vào một ô: chữ nối lại, kết quả lấy chỗ xấu nhất. */
function mergeResults(results: readonly MatchedText[]): MatchedText | null {
  if (!results.length) return null;
  const joined = (texts: string[]) => texts.filter(Boolean).join(', ');
  return {
    value: joined(results.map(({ value }) => value)),
    machineText: joined(results.map(machineCell)),
    unassigned: [],
    match: WORST_FIRST.find((worst) => results.some(({ match }) => match === worst))!,
  };
}

/**
 * Các cột của một câu hỏi.
 * @param question  câu hỏi
 * @returns         câu không so: một cột (câu Bảng: mỗi cột của bảng một cột); chỗ phải so: ba cột; khối thông báo: []
 */
function questionColumns(question: Question): FilterColumn[] {
  if (question.type === 'info') return [];
  const name = question.label || '(chưa có tên)';
  const answerOf = (form: FilterTableForm) => answerCell(question, form.answers[question.id]);

  // Câu Tải tệp: tên các tệp, rồi từng key đang dùng
  if (question.type === 'file') {
    const checkColumns = usedChecks(question).flatMap((check) =>
      matchColumns(name, check.label, (form) => fileCheckResults(question, form.answers[question.id]).find(({ checkId }) => checkId === check.id) ?? null),
    );
    return [{ headers: checkColumns.length ? [name, '', 'Tệp'] : ['', '', name], fillOf: answerOf }, ...checkColumns];
  }

  // Key thêm nhận ra bằng mã; key còn lại là của câu trả lời (câu Bảng: theo cột)
  const isCompared = needsEvidence(question) && question.evidence.hasKeys;
  const slots = evidenceKeySlots(question);
  const extraKeys = new Set(slots.filter(({ extraKind }) => extraKind).map(extraKeyOf));
  const isOfSlot = (slot: EvidenceKeySlot, key: string): boolean => {
    if (slot.extraKind) return key === extraKeyOf(slot);
    return !extraKeys.has(key) && (slot.columnIndex === null || answerPlaceOf(question, key).columnIndex === slot.columnIndex);
  };

  // Câu không phải bảng mà chỉ so mỗi câu trả lời thì không cần tầng tên câu hỏi
  const isNested = question.type === 'table' || (isCompared && slots.some(({ extraKind, key }) => extraKind && key));

  const slotColumns = slots.flatMap((slot): FilterColumn[] => {
    const isOfTable = question.type === 'table' && slot.columnIndex !== null;
    const typedOf = isOfTable ? (form: FilterTableForm) => tableColumnCells(question, slot.columnIndex!, form.answers[question.id]) : answerOf;
    const place = isOfTable || slot.extraKind ? slot.label : isNested ? 'Câu trả lời' : name;
    const top = isNested ? name : '';

    // Không so với minh chứng: câu trả lời một cột, key thêm chưa chọn thì bỏ
    if (!isCompared || !slot.key) return slot.extraKind ? [] : [{ headers: [top, '', place], fillOf: typedOf }];

    // Kết quả xếp theo dòng của bảng; không theo dòng (trích một lần cho cả câu, câu ngoài bảng) thì gom một ô
    const resultsOf = (form: FilterTableForm) => {
      const keys = questionEvidenceResult(question, form.answers[question.id], form.evidence[question.id] ?? [], applicantOf(form))?.keys ?? [];
      const results = keys.filter(({ key }) => isOfSlot(slot, key));
      return results[0]?.rowLabel ? results : mergeResults(results);
    };
    return matchColumns(top, place, resultsOf, slot.extraKind ? undefined : typedOf, slot.extraKind && slot.extraKind !== 'custom' ? 'Hồ sơ' : 'Nhập tay');
  });
  if (question.type !== 'table') return slotColumns;

  // Câu Bảng: thêm số thứ tự dòng đứng đầu, tổng của các cột tính tổng đứng sau bảng (thuộc cả đơn)
  const rowsOf = (form: FilterTableForm) => (form.answers[question.id] ?? []) as TableCell[][];
  const sumColumns = question.columns.flatMap((column, columnIndex): FilterColumn[] =>
    column.sum ? [{ headers: ['', '', `Tổng ${column.label.toLowerCase()}`], fillOf: (form) => rowsOf(form).reduce((total, row) => total + (Number(row[columnIndex]) || 0), 0) }] : [],
  );
  return [{ headers: [name, '', 'STT'], fillOf: (form) => rowsOf(form).map((_, rowIndex) => rowIndex + 1) }, ...slotColumns, ...sumColumns];
}

/** Mọi cột của một phiên bản: thông tin đơn, rồi từng câu hỏi. */
function filterTableColumns(sections: readonly FormSection[]): FilterColumn[] {
  return [...COMMON_COLUMNS, ...sections.flatMap((section) => section.questions.flatMap(questionColumns))];
}

/* ---------- Dựng file ---------- */

/**
 * Các hàng của một đơn: nhiều bằng bảng dài nhất, ít nhất một hàng.
 * @param columns  các cột
 * @param form     lá đơn
 * @param formNumber  số thứ tự của đơn trong sheet, từ 1
 * @returns        giá trị từng hàng, theo thứ tự cột; bảng hết dòng thì ô trống
 */
function formRows(columns: readonly FilterColumn[], form: FilterTableForm, formNumber: number): (FilterCell | null)[][] {
  const fills = columns.map((column) => column.fillOf(form, formNumber));
  const height = Math.max(1, ...fills.map((fill) => (Array.isArray(fill) ? fill.length : 1)));
  return Array.from({ length: height }, (_, rowIndex) =>
    fills.map((fill) => {
      const cell = Array.isArray(fill) ? (fill[rowIndex] ?? '') : fill;
      // Ô trống để trống hẳn, không ghi chữ rỗng: Excel mới gom vào mục (Trống) khi lọc
      if (cell === '') return null;
      return typeof cell === 'string' ? cell.slice(0, MAX_CELL_LENGTH) : cell;
    }),
  );
}

/** Một ô đầu cột: chữ và vùng ô nó chiếm (hàng, cột từ 1). */
interface HeaderBlock {
  text: string;
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/**
 * Xếp đầu cột thành các ô gộp: chữ đứng ở tầng cao nhất còn trống, chiếm hết các tầng trống bên dưới; các cột liền nhau cùng bảng, cùng chỗ phải so thì gộp ngang.
 * @param columns  các cột
 * @returns        số hàng đầu cột (1 tới 3) và các ô
 */
function headerLayout(columns: readonly FilterColumn[]): { height: number; blocks: HeaderBlock[] } {
  const height = Math.max(...columns.map(({ headers }) => headers.filter(Boolean).length));
  const blocks: HeaderBlock[] = [];
  /** Nới ô của cột bên trái khi cùng bảng / cùng chỗ, không thì thêm ô mới. */
  const addBlock = (text: string, top: number, bottom: number, column: number, joinsLeft: boolean) => {
    const left = joinsLeft ? blocks.find((block) => block.right === column - 1 && block.top === top && block.text === text) : undefined;
    if (left) left.right = column;
    else blocks.push({ text, top, bottom, left: column, right: column });
  };
  columns.forEach(({ headers: [table, place, name] }, index) => {
    const [leftTable, leftPlace] = columns[index - 1]?.headers ?? [];
    const nextRow = table ? 2 : 1;
    if (table) addBlock(table, 1, 1, index + 1, leftTable === table);
    if (place) addBlock(place, nextRow, height - 1, index + 1, leftTable === table && leftPlace === place);
    addBlock(name, place ? height : nextRow, height, index + 1, false);
  });
  return { height, blocks };
}

/**
 * Dựng file Bảng để lọc: mỗi phiên bản một sheet, có nút lọc ở tầng đầu cột dưới cùng, cố định đầu cột và hai cột STT, Mã đơn.
 * @param groups  các phiên bản theo thứ tự sheet (không có đơn nào vẫn có sheet)
 * @returns       nội dung file .xlsx
 */
export async function createFilterTableXlsx(groups: readonly FilterTableGroup[]): Promise<ArrayBuffer> {
  const ExcelJS = await loadExcelJs();
  const workbook = new ExcelJS.Workbook();
  for (const { sheetName, sections, forms } of groups) {
    const columns = filterTableColumns(sections);
    const { height, blocks } = headerLayout(columns);
    const sheet = workbook.addWorksheet(sheetName, { views: [{ state: 'frozen', xSplit: 2, ySplit: height }] });

    // Đầu cột: tô mọi ô, rồi ghi chữ và gộp từng vùng
    for (let rowNumber = 1; rowNumber <= height; rowNumber++) {
      columns.forEach((_, index) => {
        const headerCell = sheet.getCell(rowNumber, index + 1);
        headerCell.font = { bold: true };
        headerCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EEF7' } };
        headerCell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      });
    }
    for (const { text, top, bottom, left, right } of blocks) {
      sheet.getCell(top, left).value = text;
      if (bottom > top || right > left) sheet.mergeCells(top, left, bottom, right);
    }
    columns.forEach(({ headers }, index) => {
      sheet.getColumn(index + 1).width = Math.min(32, Math.max(headers[2] === 'STT' ? 8 : 14, headers[2].length + 4));
    });

    // Các đơn; ngày hiện kiểu Việt Nam
    for (const row of forms.flatMap((form, index) => formRows(columns, form, index + 1))) {
      sheet.addRow(row).eachCell((cell) => {
        cell.alignment = { vertical: 'top', wrapText: true };
        if (cell.value instanceof Date) cell.numFmt = 'dd/mm/yyyy';
      });
    }
    sheet.autoFilter = { from: { row: height, column: 1 }, to: { row: sheet.rowCount, column: columns.length } };
  }
  return writeWorkbook(workbook);
}
