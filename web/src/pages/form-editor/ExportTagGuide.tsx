/* Hai mục hướng dẫn trong khung "Mẫu xuất đơn" / "Mẫu xuất danh sách đơn":
   - "Cách tạo một mẫu" (ExportHowTo, ngay trên khung chọn file, thu gọn được): 3 bước và ví dụ trước / sau;
   - "Bảng mã" (ExportTagGuide, dưới danh sách mẫu): mã câu trả lời của từng câu hỏi và mã chung, mỗi mã một dòng (Gõ vào file Word / Excel · Sẽ được điền bằng).
   Bấm vào mã để sao chép.
   Mẫu Word: ví dụ theo kiểu định dạng; câu hỏi dạng bảng có bảng mẫu một dòng (dòng có mã cột tự nhân lên) và nút sao chép để dán vào Word thành bảng thật.
   Mẫu Excel: có nút "Tải file mẫu có sẵn" (đã có đầu cột, mã mọi câu hỏi). Hàng có mã của đơn (hàng mẫu) nhân lên mỗi đơn một hàng;
   câu hỏi dạng bảng đặt mỗi cột một ô (đơn chiếm số hàng bằng số dòng) hoặc cả bảng một ô; mã tiêu đề file chỉ điền một lần. */
import { Fragment, useState, type ReactNode } from 'react';
import {
  ATTACHED_FILES_TEXT,
  COMMON_EXPORT_TAG_GROUPS,
  FORM_NUMBER_TAG,
  FORM_LIST_SUMMARY_TAGS,
  DOCX_CONTENT_TYPE,
  XLSX_CONTENT_TYPE,
  createFormStarterDocx,
  createFormListStarterXlsx,
  rowNumberTag,
  type ExportTemplatePurpose,
  type FormSection,
  type QuestionExportTag,
} from '@ulaw/shared';
import { Button } from '../../components/Button';
import { useToast } from '../../components/Toast';
import { FilePreview, type PreviewFile } from '../../features/file-preview/FilePreview';
import { saveToDevice } from '../../lib/saveToDevice';
import styles from './ExportTemplatesPanel.module.css';

/** Giá trị điền theo loại câu hỏi, ghi thêm sau "Câu trả lời". */
const ANSWER_KIND: Partial<Record<QuestionExportTag['type'], string>> = {
  check: 'các lựa chọn nối bằng dấu phẩy',
  file: 'tên các tệp đã nộp',
  date: 'dạng dd/mm/yyyy',
};

/**
 * Sao chép một đoạn chữ, báo bằng toast; trình duyệt không cho sao chép thì báo mã để gõ tay.
 * @param text   chữ cần sao chép
 * @param toast  hàm báo
 */
async function copyText(text: string, toast: ReturnType<typeof useToast>) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`Đã sao chép ${text}`, 'success');
  } catch {
    toast(`Mã: ${text}`, 'info');
  }
}

/**
 * Sao chép bảng mẫu của câu hỏi dạng bảng để dán vào Word: hàng đầu cột và một hàng mã (STT rồi từng cột).
 * @param question  câu hỏi dạng bảng
 * @param toast     hàm báo
 */
async function copySampleTable(question: QuestionExportTag, toast: ReturnType<typeof useToast>) {
  const columns = question.columns ?? [];
  const cells = [`{${rowNumberTag(question.tag)}}`, ...columns.map((column) => `{${column.tag}}`)];
  const headers = ['STT', ...columns.map((column) => column.label)];
  await copyTable(headers, cells, 'Word', toast);
}

/**
 * Các dòng mã chung của câu hỏi dạng bảng (cả mẫu Word lẫn Excel): số thứ tự dòng, từng cột, số dòng, tổng cột.
 * @param question  câu hỏi dạng bảng
 * @returns         các dòng bảng
 */
function TableTagRows({ question }: { question: QuestionExportTag }) {
  const columns = question.columns ?? [];
  const rowName = question.rowName || 'dòng';
  return (
    <>
      <TagRow tag={rowNumberTag(question.tag)} meaning={`Số thứ tự ${rowName} (1, 2, 3…)`} />
      {columns.map((column) => (
        <TagRow key={column.tag} tag={column.tag} meaning={`Cột “${column.label}”`} />
      ))}
      <TagRow tag={`so_${question.tag}`} meaning={`Số ${rowName} trong bảng`} />
      {columns
        .filter((column) => column.sum)
        .map((column) => (
          <TagRow key={`tong_${column.tag}`} tag={`tong_${column.tag}`} meaning={`Tổng cột “${column.label}”`} />
        ))}
    </>
  );
}

/**
 * Sao chép một bảng hai hàng (đầu cột, hàng mã): dạng HTML để dán thành bảng thật, kèm dạng chữ (cách nhau bằng Tab).
 * @param headers  đầu cột
 * @param cells    các ô của hàng mã
 * @param appName  dán vào đâu ('Word' / 'Excel'), ghi trong câu báo
 * @param toast    hàm báo
 */
async function copyTable(headers: string[], cells: string[], appName: string, toast: ReturnType<typeof useToast>) {
  const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const html =
    '<table border="1" style="border-collapse:collapse">' +
    `<tr>${headers.map((header) => `<th>${escapeHtml(header)}</th>`).join('')}</tr>` +
    `<tr>${cells.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr></table>`;
  const text = `${headers.join('\t')}\n${cells.join('\t')}`;
  try {
    await navigator.clipboard.write([
      new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) }),
    ]);
    toast(`Đã sao chép bảng mẫu — dán (Ctrl+V) vào file ${appName}`, 'success');
  } catch {
    try {
      await navigator.clipboard.writeText(text);
      toast('Đã sao chép bảng mẫu', 'success');
    } catch {
      toast('Trình duyệt không cho sao chép, hãy gõ tay theo bảng mẫu', 'info');
    }
  }
}

/**
 * Nút mã: bấm để sao chép, vd {ho_ten}.
 * @param tag  mã (không có ngoặc)
 * @returns    nút
 */
function CodeChip({ tag }: { tag: string }) {
  const toast = useToast();
  const code = `{${tag}}`;
  return (
    <button type="button" className={styles.codeChip} title="Bấm để sao chép" onClick={() => void copyText(code, toast)}>
      {code}
    </button>
  );
}

/**
 * Một dòng của Bảng mã.
 * @param tag      mã
 * @param meaning  sẽ được điền bằng gì
 * @returns        dòng bảng
 */
function TagRow({ tag, meaning }: { tag: string; meaning: string }) {
  return (
    <tr>
      <td>
        <CodeChip tag={tag} />
      </td>
      <td>{meaning}</td>
    </tr>
  );
}

/** Tên ứng dụng soạn mẫu theo mục đích, ghi trong lời hướng dẫn. */
const APP_NAME: Record<ExportTemplatePurpose, string> = { form: 'Word', list: 'Excel' };

/**
 * Độ rộng các cột và đầu bảng của Bảng mã. Mọi nhóm mã dùng chung độ rộng cột, nên các cột thẳng hàng giữa các nhóm.
 * @param purpose  mẫu Word hay Excel, để ghi đúng tên ứng dụng
 * @returns        colgroup và thead
 */
function TagTableHead({ purpose }: { purpose: ExportTemplatePurpose }) {
  return (
    <>
      <colgroup>
        <col className={styles.tagColumn} />
        <col />
      </colgroup>
      <thead>
        <tr>
          <th>Gõ vào file {APP_NAME[purpose]}</th>
          <th>Sẽ được điền bằng</th>
        </tr>
      </thead>
    </>
  );
}

/**
 * Các dòng của một câu hỏi trong Bảng mã của mẫu Excel: câu thường một dòng;
 * câu dạng bảng: cả bảng một ô, rồi các mã như mẫu Word (số thứ tự dòng, từng cột, số dòng, tổng cột).
 * @param question  mã của câu hỏi
 * @returns         các dòng bảng
 */
function FormListQuestionTagRows({ question }: { question: QuestionExportTag }) {
  const kind = question.columns ? undefined : ANSWER_KIND[question.type];
  const rowName = question.rowName || 'dòng';
  return (
    <>
      <tr className={styles.questionGroup}>
        <td colSpan={2}>
          {question.label}
          {question.columns && <span className={styles.kind}> — câu hỏi dạng bảng</span>}
        </td>
      </tr>
      {question.columns ? (
        <>
          <TagRow tag={question.tag} meaning={`Cả bảng trong một ô, mỗi ${rowName} một dòng, vd “1. ${question.columns.map((column) => column.label).join(' · ')}”`} />
          <TableTagRows question={question} />
        </>
      ) : (
        <TagRow tag={question.tag} meaning={`Câu trả lời${kind ? ` (${kind})` : ''}`} />
      )}
    </>
  );
}

/**
 * Các dòng của một câu hỏi trong Bảng mã: câu thường một dòng; câu dạng bảng có bảng mẫu, mã số thứ tự dòng, mã cột, số dòng, tổng cột.
 * @param question     mã của câu hỏi
 * @returns  các dòng bảng
 */
function QuestionTagRows({ question }: { question: QuestionExportTag }) {
  const toast = useToast();

  // Câu thường: một dòng mã câu trả lời
  if (!question.columns) {
    const kind = ANSWER_KIND[question.type];
    return (
      <>
        <tr className={styles.questionGroup}>
          <td colSpan={2}>{question.label}</td>
        </tr>
        <TagRow
          tag={question.tag}
          meaning={question.type === 'file' ? `Ghi “${ATTACHED_FILES_TEXT}”. Các tệp đã nộp tự thành trang riêng sau tờ đơn, không cần đặt mã` : `Câu trả lời${kind ? ` (${kind})` : ''}`}
        />
      </>
    );
  }

  // Câu dạng bảng: bảng mẫu một dòng (dòng có mã cột tự nhân lên), rồi các mã của bảng
  const columns = question.columns;
  const rowName = question.rowName || 'dòng';
  return (
    <>
      <tr className={styles.questionGroup}>
        <td colSpan={2}>
          {question.label} <span className={styles.kind}>— câu hỏi dạng bảng</span>
        </td>
      </tr>
      <tr>
        {/* ô trải hết 2 cột; nội dung bọc trong div, vì đặt display:grid lên td thì nó không còn là ô bảng */}
        <td colSpan={2}>
          <div className={styles.sampleTableBox}>
            <p>
              Trong Word, tạo bảng có <b>một dòng mẫu</b> như dưới đây. Khi xuất file, dòng có mã cột tự nhân lên theo số {rowName} trong đơn.
              Đặt mã cột trong một đoạn văn cũng vậy: đoạn đó nhân lên mỗi {rowName} một đoạn.
            </p>
            <div className={styles.wordTableScroll}>
              <table className={styles.wordTable}>
                <tbody>
                  <tr>
                    <th>STT</th>
                    {columns.map((column) => (
                      <th key={column.tag}>{column.label}</th>
                    ))}
                  </tr>
                  <tr>
                    <td>{`{${rowNumberTag(question.tag)}}`}</td>
                    {columns.map((column) => (
                      <td key={column.tag}>{`{${column.tag}}`}</td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
            <Button className={styles.smallButton} onClick={() => void copySampleTable(question, toast)}>
              Sao chép bảng mẫu để dán vào Word
            </Button>
          </div>
        </td>
      </tr>
      <TableTagRows question={question} />
    </>
  );
}

interface ExportTagGuideProps {
  /** Hướng dẫn cho mẫu xuất đơn (Word) hay danh sách đơn (Excel) */
  purpose: ExportTemplatePurpose;
  /** Mã của các câu hỏi đang soạn */
  questionTags: QuestionExportTag[];
  /** Số phiên bản đang xem */
  version: number;
}

/** Ví dụ của "Cách tạo một mẫu": mỗi dòng một kiểu định dạng của mã (thường, in đậm, in nghiêng, cỡ chữ lớn). Chỉ để minh họa. */
const FORMAT_EXAMPLES = [
  { format: 'Chữ thường', lead: 'Họ và tên: ', tag: 'ho_ten', value: 'Nguyễn Văn A', className: '' },
  { format: 'In đậm', lead: 'MSSV: ', tag: 'mssv', value: '2253801010001', className: styles.demoBold },
  { format: 'In nghiêng', lead: 'Lớp: ', tag: 'lop', value: '47-LTM-A', className: styles.demoItalic },
  { format: 'Cỡ chữ lớn', lead: '', tag: 'loai_don', value: 'Thôi học', className: styles.demoLarge },
];

/** Ví dụ của "Cách tạo một mẫu" ở mẫu Excel: tiêu đề, các cột và vài đơn minh họa (mã đơn nhảy cóc để thấy STT khác mã đơn). */
const FORM_LIST_EXAMPLE = {
  title: { template: 'Danh sách đơn {loai_don} · {so_don} đơn', filled: 'Danh sách đơn Thôi học · 3 đơn' },
  columns: [
    { header: 'STT', tag: FORM_NUMBER_TAG },
    { header: 'Mã đơn', tag: 'ma_don' },
    { header: 'Họ và tên', tag: 'ho_ten' },
  ],
  forms: [
    ['1', 'XMR-2026-001-00007', 'Nguyễn Văn A'],
    ['2', 'XMR-2026-001-00012', 'Trần Thị B'],
    ['3', 'XMR-2026-001-00015', 'Lê Văn C'],
  ],
};

/**
 * Một bảng nhỏ trông như trang tính Excel, cho ví dụ của mẫu danh sách đơn: dòng tiêu đề chiếm cả bề ngang, đầu cột, các hàng.
 * @param label  tên ghi nhỏ phía trên, vd "File mẫu cậu soạn"
 * @param title  chữ của dòng tiêu đề
 * @param rows   các hàng (hàng đầu là đầu cột)
 * @returns      khối có tên và bảng
 */
function SheetExample({ label, title, rows }: { label: string; title: string; rows: string[][] }) {
  const [headers = [], ...bodyRows] = rows;
  return (
    <div className={styles.sheetExample}>
      <span className={styles.demoLabel}>{label}</span>
      <div className={styles.wordTableScroll}>
        <table className={styles.wordTable}>
          <tbody>
            <tr>
              <td colSpan={headers.length} className={styles.sheetTitle}>
                {title}
              </td>
            </tr>
            <tr>
              {headers.map((header) => (
                <th key={header}>{header}</th>
              ))}
            </tr>
            {bodyRows.map((cells, index) => (
              <tr key={index}>
                {cells.map((cell, i) => (
                  <td key={i}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Tên file mẫu dựng sẵn, theo tên loại đơn; bỏ các kí tự không dùng được trong tên file.
 * @param formTypeName  tên loại đơn đang soạn
 * @param prefix        phần đầu tên file, vd "Mẫu danh sách đơn"
 * @param extension     đuôi file
 * @param version       số phiên bản đang xem
 * @returns             tên file
 */
function starterFileName(formTypeName: string, prefix: string, extension: 'xlsx' | 'docx', version: number): string {
  const safeName = formTypeName.replace(/[\\/:*?"<>|]/g, '').trim();
  return `${prefix}${safeName ? ` - ${safeName}` : ''} - phiên bản ${version}.${extension}`;
}

/**
 * Các nút của file mẫu có sẵn: "Sử dụng" (đưa thẳng vào danh sách mẫu chờ lưu, khỏi tải về rồi tải lên), "Tải" về máy
 * và "Xem" ngay trong trình duyệt (xem file Word / Excel dựng sẵn, còn nguyên các mã).
 * @param props  xem StarterProps
 * @returns      các nút và trình xem
 */
function StarterButtons({ purpose, sections, formTypeName, version, onUseFile }: StarterProps & { purpose: ExportTemplatePurpose }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [previewedFile, setPreviewedFile] = useState<PreviewFile | null>(null);

  /** Dựng file mẫu có sẵn theo bản soạn hiện tại (Word dựng ngay, Excel chờ thư viện bảng tính). */
  const buildStarter = async (): Promise<{ blob: Blob; fileName: string }> => {
    if (purpose === 'form') {
      return { blob: new Blob([createFormStarterDocx(sections)], { type: DOCX_CONTENT_TYPE }), fileName: starterFileName(formTypeName, 'Mẫu đơn', 'docx', version) };
    }
    return { blob: new Blob([await createFormListStarterXlsx(sections)], { type: XLSX_CONTENT_TYPE }), fileName: starterFileName(formTypeName, 'Mẫu danh sách đơn', 'xlsx', version) };
  };

  /** Dựng file rồi dùng làm mẫu, tải về máy hoặc mở xem. */
  const run = async (action: 'use' | 'download' | 'view') => {
    setBusy(true);
    try {
      const { blob, fileName } = await buildStarter();
      if (action === 'use') onUseFile?.(new File([blob], fileName, { type: blob.type }));
      else if (action === 'download') saveToDevice(blob, fileName);
      else {
        setPreviewedFile({
          id: `starter-${purpose}-${Date.now()}`,
          name: fileName,
          sizeBytes: blob.size,
          content: blob,
          title: fileName,
          note: `File mẫu có sẵn · phiên bản ${version}`,
          downloadLabel: 'Tải file mẫu',
        });
      }
    } catch {
      toast('Không tạo được file mẫu, hãy thử lại.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.starterButtons}>
      {onUseFile && (
        <Button variant="primary" className={styles.smallButton} disabled={busy} onClick={() => void run('use')}>
          Sử dụng file mẫu
        </Button>
      )}
      <Button className={styles.smallButton} disabled={busy} onClick={() => void run('download')}>
        {busy ? 'Đang tạo…' : `Tải file mẫu có sẵn (phiên bản ${version})`}
      </Button>
      <Button className={styles.smallButton} disabled={busy} onClick={() => void run('view')}>
        Xem file mẫu
      </Button>
      <FilePreview file={previewedFile} onClose={() => setPreviewedFile(null)} />
    </div>
  );
}

/** Thông tin để dựng file mẫu có sẵn. */
interface StarterProps {
  /** Các phần của loại đơn đang soạn */
  sections: readonly FormSection[];
  /** Tên loại đơn (đặt tên file) */
  formTypeName: string;
  /** Số phiên bản đang xem (ghi trên nút và tên file) */
  version: number;
  /** Đưa file mẫu có sẵn vào danh sách mẫu chờ lưu; không có thì ẩn nút "Sử dụng file mẫu" (vd đang lưu) */
  onUseFile?: (file: File) => void;
}

/**
 * Nội dung "Cách tạo một mẫu" của mẫu Excel (luôn hiện): nút tải file mẫu có sẵn, 3 dòng hướng dẫn, ví dụ file mẫu → file xuất ra.
 * @param sections      các phần của loại đơn đang soạn (để dựng file mẫu có sẵn)
 * @param formTypeName  tên loại đơn (đặt tên file)
 * @param version       số phiên bản đang xem (ghi trên nút và tên file)
 * @returns             nội dung mục
 */
function FormListHowTo(starter: StarterProps) {
  const headers = FORM_LIST_EXAMPLE.columns.map((column) => column.header);

  return (
    <div className={styles.guideBody}>
      <ol className={styles.steps}>
        <li>
          <b>Soạn file Excel</b>
          <span>Bấm “Sử dụng file mẫu” bên dưới để dùng luôn, hoặc tải về mở bằng Excel: xóa cột không cần, đổi màu, cỡ chữ tùy ý.</span>
        </li>
        <li>
          <b>Tải lên</b>
          <span>Kéo thả file vào mục trên rồi bấm Lưu. Mã gõ sai sẽ có cảnh báo ngay dưới mẫu.</span>
        </li>
        <li>
          <b>Xuất danh sách đơn</b>
          <span>Bấm “Xuất danh sách đơn” ở đầu trang để nhận file Excel có mọi đơn của loại đơn này.</span>
        </li>
      </ol>

      {/* Ví dụ: tiêu đề điền một lần; hàng mẫu nhân lên mỗi đơn một hàng */}
      <div className={styles.sheetExamples} aria-label="Ví dụ">
        <SheetExample label="File mẫu" title={FORM_LIST_EXAMPLE.title.template} rows={[headers, FORM_LIST_EXAMPLE.columns.map((column) => `{${column.tag}}`)]} />
        <span className={styles.arrow} aria-hidden="true">
          →
        </span>
        <SheetExample label="File xuất ra" title={FORM_LIST_EXAMPLE.title.filled} rows={[headers, ...FORM_LIST_EXAMPLE.forms]} />
      </div>
      <p className={styles.hint}>
        Hàng có mã của đơn là <b>hàng mẫu</b>: nhân lên mỗi đơn một hàng. Tiêu đề chỉ có mã của cả file nên điền một lần. {'{stt}'} là số đếm
        1, 2, 3… của hàng, không phải mã đơn.
      </p>
      {/* File mẫu dựng sẵn: đầu cột và mã mọi câu hỏi của loại đơn đang soạn */}
      <StarterButtons purpose="list" {...starter} />
    </div>
  );
}

/**
 * Nội dung "Cách tạo một mẫu" của mẫu Word: 3 bước, ví dụ trước / sau theo kiểu định dạng.
 * @returns  nội dung mục
 */
function FormHowTo(starter: StarterProps) {
  return (
    <div className={styles.guideBody}>
      <ol className={styles.steps}>
        <li>
          <b>Soạn file Word</b>
          <span>Bấm “Sử dụng file mẫu” bên dưới để dùng luôn, hoặc tải về sửa tùy ý, hoặc tự gõ mã vào chỗ cần điền (lấy mã ở Bảng mã).</span>
        </li>
        <li>
          <b>Tải lên</b>
          <span>Kéo thả file vào mục trên rồi bấm Lưu. Mã gõ sai sẽ có cảnh báo ngay dưới mẫu.</span>
        </li>
        <li>
          <b>Xuất đơn</b>
          <span>Ở chi tiết đơn, bấm “Xuất đơn” để nhận file Word đã điền sẵn.</span>
        </li>
      </ol>
      {/* Ví dụ: mỗi kiểu định dạng của mã một cặp "trong file mẫu → trong file xuất ra", tên định dạng ghi nhỏ phía trên */}
      <div className={styles.demo} aria-label="Ví dụ">
        <span className={styles.demoLabel}>Trong file mẫu</span>
        <span aria-hidden="true" />
        <span className={styles.demoLabel}>Trong file xuất ra</span>
        {FORMAT_EXAMPLES.map((example) => (
          <Fragment key={example.tag}>
            <span className={styles.demoFormat}>{example.format}</span>
            <p>
              {example.lead}
              <span className={`${styles.code} ${example.className}`}>{`{${example.tag}}`}</span>
            </p>
            <span className={styles.arrow} aria-hidden="true">
              →
            </span>
            <p>
              {example.lead}
              <span className={example.className}>{example.value}</span>
            </p>
          </Fragment>
        ))}
      </div>
      {/* giá trị điền vào lấy định dạng của chỗ gõ mã, không tự in đậm */}
      <p className={styles.hint}>Chữ điền vào giữ đúng định dạng của mã trong file mẫu: mã in đậm thì chữ điền vào in đậm, mã cỡ 13 thì chữ cỡ 13.</p>
      {/* File mẫu dựng sẵn: thông tin người nộp, mã mọi câu hỏi của loại đơn đang soạn */}
      <StarterButtons purpose="form" {...starter} />
    </div>
  );
}

/**
 * Một nhóm mã thu gọn được của Bảng mã.
 * @param title     tên nhóm
 * @param purpose   mẫu Word hay Excel (đầu bảng)
 * @param children  các dòng bảng
 * @returns         mục thu gọn có bảng mã
 */
function TagGroup({ title, purpose, children }: { title: string; purpose: ExportTemplatePurpose; children: ReactNode }) {
  return (
    <details className={styles.tagGroup}>
      <summary>{title}</summary>
      <div className={styles.tagTableScroll}>
        <table className={styles.tagTable}>
          <TagTableHead purpose={purpose} />
          <tbody>{children}</tbody>
        </table>
      </div>
    </details>
  );
}

/**
 * Mục "Cách tạo một mẫu" (thu gọn được, mặc định đóng); đặt ngay trên khung chọn file.
 * @param purpose  mẫu xuất đơn hay danh sách đơn
 * @param starter  xem StarterProps (dựng file mẫu có sẵn, nút Sử dụng)
 * @returns        mục thu gọn
 */
export function ExportHowTo({ purpose, ...starter }: StarterProps & { purpose: ExportTemplatePurpose }) {
  return (
    <details className={styles.guide}>
      <summary>Cách tạo một mẫu</summary>
      {purpose === 'form' ? <FormHowTo {...starter} /> : <FormListHowTo {...starter} />}
    </details>
  );
}

/**
 * Các nhóm mã của Bảng mã.
 * Mẫu Excel có thêm nhóm "Tiêu đề file" (mã chỉ điền một lần) và {stt} (số đếm của hàng) ở nhóm Thông tin đơn; câu hỏi dạng bảng gộp vào một ô.
 * @param props  xem ExportTagGuideProps
 * @returns      các nhóm mã thu gọn được
 */
function TagGroups({ purpose, questionTags }: Omit<ExportTagGuideProps, 'version'>) {
  return (
    <div className={styles.tagGroups}>
      {/* Mẫu Excel: mã chỉ điền một lần cho cả file */}
      {purpose === 'list' && (
        <TagGroup title="Tiêu đề file (điền một lần, không lặp theo đơn)" purpose={purpose}>
          {FORM_LIST_SUMMARY_TAGS.map(({ tag, label }) => (
            <TagRow key={tag} tag={tag} meaning={label} />
          ))}
        </TagGroup>
      )}
      {questionTags.length ? (
        <TagGroup title="Câu trả lời trong đơn" purpose={purpose}>
          {/* khóa theo vị trí: lúc đang soạn hai câu có thể trùng mã (báo lỗi khi Lưu) */}
          {questionTags.map((question, index) =>
            purpose === 'form' ? <QuestionTagRows key={index} question={question} /> : <FormListQuestionTagRows key={index} question={question} />,
          )}
        </TagGroup>
      ) : (
        <details className={styles.tagGroup}>
          <summary>Câu trả lời trong đơn</summary>
          <p className={styles.hint}>Loại đơn chưa có câu hỏi.</p>
        </details>
      )}
      {COMMON_EXPORT_TAG_GROUPS.map((group) => (
        <TagGroup key={group.title} title={group.title} purpose={purpose}>
          {/* Mẫu Excel: {stt} đứng đầu nhóm có mã đơn */}
          {purpose === 'list' && group.tags.some(({ tag }) => tag === 'ma_don') && (
            <TagRow tag={FORM_NUMBER_TAG} meaning="Số thứ tự đơn (1, 2, 3…), không phải mã đơn" />
          )}
          {group.tags.map(({ tag, label }) => (
            <TagRow key={tag} tag={tag} meaning={label} />
          ))}
        </TagGroup>
      ))}
    </div>
  );
}

/**
 * Mục "Bảng mã" (các nhóm mã thu gọn được, mặc định đóng).
 * @param props  xem ExportTagGuideProps
 * @returns      mục Bảng mã
 */
export function ExportTagGuide({ purpose, questionTags, version }: ExportTagGuideProps) {
  return (
    <div className={styles.block}>
      <div className={styles.blockHead}>
        <h3>Bảng mã</h3>
        <span className={styles.versionChip}>Phiên bản {version}</span>
      </div>
      <p className={styles.hint}>Bấm vào mã để sao chép, rồi dán vào file {APP_NAME[purpose]}.</p>
      <TagGroups purpose={purpose} questionTags={questionTags} />
    </div>
  );
}
