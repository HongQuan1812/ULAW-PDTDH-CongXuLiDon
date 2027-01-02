import { Workbook } from 'exceljs';
import { describe, expect, it } from 'vitest';
import { FormSectionSchema } from '../aux-schema/form-types--sections';
import type { EvidenceCite, MachineCell } from '../aux-schema/forms--answers';
import { createFilterTableXlsx, type FilterTableForm } from './exports--filter-table';

const settings = { hasKeys: true, accept: ['pdf'], maxMB: 5 };
/** Bảng môn: Môn học, Điểm cần minh chứng (chung khung), Số tín chỉ thì không; bảng thứ hai không minh chứng. */
const sections = [
  FormSectionSchema.parse({
    id: 's',
    title: 'Phần',
    questions: [
      { id: 'ly', type: 'text', label: 'Lí do' },
      { id: 'ngay', type: 'date', label: 'Ngày học' },
      {
        id: 'mon',
        type: 'table',
        tag: 'mon',
        label: 'Các môn',
        rowName: 'môn',
        columns: [
          { label: 'Môn học', type: 'text', evidence: { labels: ['Môn học'], group: 1 } },
          { label: 'Số tín chỉ', type: 'number', sum: true },
          { label: 'Điểm', type: 'number', evidence: { labels: ['Điểm'], group: 1 } },
        ],
        evidence: { ...settings, extraKeys: [{ kind: 'name', labels: ['Họ tên'] }] },
      },
      { id: 'phu', type: 'table', tag: 'phu', label: 'Phụ', rowName: 'dòng', columns: [{ label: 'Ghi', type: 'text' }] },
      { id: 'tick', type: 'check', tag: 'tick', label: 'Chứng chỉ', options: ['A', 'B'], evidence: { ...settings, answerKey: { labels: ['Loại'] } } },
      { id: 'giay', type: 'file', label: 'Giấy tờ', accept: ['pdf'], maxMB: 5, checks: [{ id: 'so', label: 'Số' }] },
    ],
  }),
];

const cell = (value: string, label: string): MachineCell => ({ row: 0, value, labels: [label], inTable: true });
const place = { kind: 'box' as const, page: 1, box: [1, 1, 10, 5] as [number, number, number, number], turn: 0 as const };
const cite = (keys: string[], ...cells: MachineCell[]): EvidenceCite => ({ ...place, keys, machineText: cells.map(({ value }) => value).join(' '), cells });

const form = (over: Partial<FilterTableForm>): FilterTableForm => ({
  code: 'XMR-2026-001-00001',
  formTypeName: 'Xét miễn',
  submittedAt: '2026-11-02T09:30',
  status: 'nop',
  receiverName: null,
  handlerName: null,
  decidedAt: null,
  note: '',
  applicant: { name: 'Võ An', email: 'an@example.com', phone: null, cccd: '079203001234' },
  mainStudent: null,
  studentId: '245380',
  sections,
  answers: {},
  evidence: {},
  ...over,
});

const full = form({
  answers: {
    ly: 'Đã học',
    ngay: '2026-10-05',
    mon: [['Triết học', 3, 8.4], ['Tin học', 2, 7]],
    phu: [['x'], ['y'], ['z']],
    tick: ['A', 'B'],
    giay: [{ id: 'g', name: 'g.pdf', sizeBytes: 1, cites: [{ ...place, checkId: 'so', typedText: '15', machineText: '16', cells: [cell('16', 'Số')] }] }],
  },
  evidence: {
    mon: [
      {
        id: 'a',
        name: 'a.pdf',
        sizeBytes: 1,
        cites: [
          cite(['ho_ten'], cell('VÕ AN', 'Họ tên')),
          cite(['mon_mon_hoc_1', 'mon_diem_1'], cell('Triết học', 'Môn học'), cell('8.4', 'Điểm')),
          cite(['mon_mon_hoc_2', 'mon_diem_2'], cell('Tin học', 'Môn học'), cell('7.5', 'Điểm')),
        ],
      },
    ],
    tick: [{ id: 'b', name: 'b.pdf', sizeBytes: 1, cites: [cite(['tick_1'], cell('A', 'Loại'))] }],
  },
});

/** Mở file vừa dựng: mỗi hàng là "đầu cột ba tầng nối bằng /" → giá trị. */
async function openTable(forms: FilterTableForm[]) {
  const workbook = new Workbook();
  await workbook.xlsx.load(await createFilterTableXlsx([{ sheetName: 'Phiên bản 1', sections, forms }]));
  const sheet = workbook.worksheets[0]!;
  const headers = Array.from({ length: sheet.columnCount }, (_, i) => [1, 2, 3].map((row) => sheet.getCell(row, i + 1)).filter((header, tier, tiers) => header.master !== tiers[tier - 1]?.master).map((header) => header.text).filter(Boolean).join(' / '));
  const rows = Array.from({ length: sheet.rowCount - 3 }, (_, r) => Object.fromEntries(headers.map((header, i) => [header, sheet.getCell(r + 4, i + 1).value])));
  return { sheet, headers, rows };
}

describe('Bảng để lọc', () => {
  it('chỗ phải so có 3 cột, câu không so 1 cột; không trùng đầu cột', async () => {
    const { sheet, headers } = await openTable([]);
    const three = (name: string, source = 'Nhập tay') => [source, 'Máy đọc', 'Kết quả'].map((header) => `${name} / ${header}`);
    expect(headers).toEqual([
      ...['STT', 'Mã đơn', 'Họ và tên', 'MSSV', 'Lớp', 'Ngày nộp', 'Trạng thái', 'Lí do', 'Ngày học'],
      'Các môn / STT',
      ...three('Các môn / Môn học'),
      'Các môn / Số tín chỉ',
      ...three('Các môn / Điểm'),
      ...three('Các môn / Họ tên', 'Hồ sơ'),
      'Tổng số tín chỉ',
      'Phụ / STT',
      'Phụ / Ghi',
      ...three('Chứng chỉ'),
      'Giấy tờ / Tệp',
      ...three('Giấy tờ / Số'),
    ]);
    expect(sheet.autoFilter).toBe('A3:AD3');
  });

  it('mỗi dòng của bảng một hàng, thông tin đơn lặp lại, bảng ngắn để trống phần thiếu', async () => {
    const { sheet, rows } = await openTable([full]);
    expect(rows).toHaveLength(3);
    expect(rows.map((row) => [row['STT'], row['Các môn / STT'], row['Phụ / STT'], row['Tổng số tín chỉ']])).toEqual([[1, 1, 1, 5], [1, 2, 2, 5], [1, null, 3, 5]]);
    expect(rows.map((row) => row['Mã đơn'])).toEqual(Array(3).fill('XMR-2026-001-00001'));
    expect(rows.map((row) => row['Lí do'])).toEqual(Array(3).fill('Đã học'));
    expect(rows.map((row) => row['Phụ / Ghi'])).toEqual(['x', 'y', 'z']);
    expect(rows.map((row) => row['Các môn / Số tín chỉ'])).toEqual([3, 2, null]);
    const textsOf = (name: string, source = 'Nhập tay') => rows.map((row) => [source, 'Máy đọc', 'Kết quả'].map((header) => row[`${name} / ${header}`]));
    expect(textsOf('Các môn / Môn học')).toEqual([['Triết học', 'Triết học', 'Khớp'], ['Tin học', 'Tin học', 'Khớp'], [null, null, null]]);
    expect(textsOf('Các môn / Điểm')).toEqual([[8.4, '8.4', 'Khớp'], [7, '7.5', 'Lệch'], [null, null, null]]);
    // Định danh trích một lần cho cả câu: lặp lại ở mọi hàng
    expect(textsOf('Các môn / Họ tên', 'Hồ sơ')).toEqual(Array(3).fill(['Võ An', 'VÕ AN', 'Khớp']));
    // Chỉ đầu cột có ô gộp
    expect(sheet.model.merges.every((range) => Number(/\d+$/.exec(range)![0]) <= 3)).toBe(true);
  });

  it('câu Chọn nhiều chung một ô lấy chỗ xấu nhất; câu Tải tệp so chữ người nộp ghi; ngày đúng kiểu ngày; không có CCCD', async () => {
    const { rows } = await openTable([full]);
    expect(rows[0]).toMatchObject({
      'Chứng chỉ / Nhập tay': 'A, B',
      'Chứng chỉ / Máy đọc': 'A',
      'Chứng chỉ / Kết quả': 'Không có minh chứng',
      'Giấy tờ / Tệp': 'g.pdf',
      'Giấy tờ / Số / Nhập tay': '15',
      'Giấy tờ / Số / Máy đọc': '16',
      'Giấy tờ / Số / Kết quả': 'Lệch',
      'Ngày nộp': new Date('2026-11-02T00:00:00Z'),
      'Ngày học': new Date('2026-10-05T00:00:00Z'),
    });
    expect(JSON.stringify(rows)).not.toContain('079203001234');
  });

  it('máy chưa biết chữ nào là của chỗ phải so: cột Máy đọc ghi Chưa xác định kèm chữ còn lại trong khung', async () => {
    const noLabels = [cell('Triết học', 'Môn học'), cell('3', 'Cột lạ'), cell('8.4', 'Cột lạ')];
    const cites = [cite(['mon_mon_hoc_1', 'mon_diem_1'], ...noLabels)];
    const { rows } = await openTable([form({ answers: { mon: [['Triết học', 3, 8.4]] }, evidence: { mon: [{ id: 'a', name: 'a.pdf', sizeBytes: 1, cites }] } })]);
    expect(rows[0]).toMatchObject({
      'Các môn / Môn học / Máy đọc': 'Triết học',
      'Các môn / Điểm / Máy đọc': 'Chưa xác định: 3 · 8.4',
      'Các môn / Điểm / Kết quả': 'Cần xem lại',
      'Các môn / Họ tên / Máy đọc': null,
      'Các môn / Họ tên / Kết quả': 'Không có minh chứng',
    });
  });

  it('đơn để trống vẫn có một hàng, không có kết quả', async () => {
    const { rows } = await openTable([form({})]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ 'Mã đơn': 'XMR-2026-001-00001', 'Các môn / Điểm / Kết quả': null, 'Lí do': null });
  });

  it('tên bảng chỉ ghi một lần trên cùng; tên cột của bảng đứng thẳng một hàng, cột không so gộp dọc; không có chỗ phải so thì bớt tầng', async () => {
    const { sheet } = await openTable([]);
    expect(sheet.model.merges).toContain('J1:T1');
    expect(sheet.model.merges).toEqual(expect.arrayContaining(['A1:A3', 'K2:M2', 'N2:N3', 'O2:Q2', 'R2:T2', 'U1:U3', 'V1:W1', 'X1:Z2']));

    const plain = FormSectionSchema.parse({ id: 'p', title: 'Phần', questions: [{ id: 'ly', type: 'text', label: 'Lí do' }] });
    const workbook = new Workbook();
    await workbook.xlsx.load(await createFilterTableXlsx([{ sheetName: 'Phiên bản 1', sections: [plain], forms: [form({ sections: [plain] })] }]));
    expect(workbook.worksheets[0]!.getCell('B1').value).toBe('Mã đơn');
    expect(workbook.worksheets[0]!.getCell('B2').value).toBe('XMR-2026-001-00001');
  });
});
