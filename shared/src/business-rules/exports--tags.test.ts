import { describe, expect, test } from 'vitest';
import { FormSectionSchema } from '../aux-schema/form-types--sections';
import { EMPTY_RICH_TEXT_DOC, plainTextToRichText } from '../aux-schema/rich-text';
import { buildExportData, knownExportTags, rowTagTables, textToTag, type ExportSource } from './exports--tags';

/** Loại đơn thử: một câu ngày, một câu chọn nhiều, một câu tải tệp, một bảng có cột tính tổng. */
const sections = [
  FormSectionSchema.parse({
    id: 's1',
    title: 'A',
    questions: [
      { id: 'i1', type: 'info', content: EMPTY_RICH_TEXT_DOC },
      { id: 'q1', type: 'date', label: 'Ngày bắt đầu' },
      { id: 'q2', type: 'check', label: 'Học kỳ', options: ['HK1', 'HK2'] },
      { id: 'q3', type: 'file', label: 'Tệp bảng điểm', accept: ['pdf'], maxMB: 10 },
      {
        id: 'q4',
        type: 'table',
        label: 'Môn',
        tag: 'mon',
        rowName: 'môn',
        columns: [
          { label: 'Môn học của trường', type: 'text' },
          { label: 'Số tín chỉ', type: 'number', sum: true },
        ],
      },
    ],
  }),
];

describe('textToTag', () => {
  test('bỏ dấu, chữ thường, nối bằng gạch dưới', () => {
    expect(textToTag('Tệp bảng điểm')).toBe('tep_bang_diem');
    expect(textToTag('Đơn vị (cũ)')).toBe('don_vi_cu');
  });
  test('bắt đầu bằng số thì thêm _; không còn chữ thì "truong"', () => {
    expect(textToTag('2 môn')).toBe('_2_mon');
    expect(textToTag('???')).toBe('truong');
  });
});

describe('knownExportTags, rowTagTables', () => {
  test('gồm mã chung, mã câu hỏi, mã bảng (<bảng>_stt, cột, so_, tong_); bỏ khối thông báo', () => {
    const known = knownExportTags(sections);
    for (const tag of ['ho_ten', 'ngay_bat_dau', 'hoc_ky', 'tep_bang_diem', 'mon', 'mon_stt', 'mon_mon_hoc_cua_truong', 'so_mon', 'tong_mon_so_tin_chi']) {
      expect(known.has(tag)).toBe(true);
    }
    expect(known.has('luu_y')).toBe(false);
    expect(known.has('stt')).toBe(false);
    expect(Object.fromEntries(rowTagTables(sections))).toEqual({ mon_stt: 'mon', mon_mon_hoc_cua_truong: 'mon', mon_so_tin_chi: 'mon' });
  });
});

describe('buildExportData', () => {
  const source: ExportSource = {
    code: 'XMM-2026-001-00001',
    formTypeName: 'Xét miễn môn',
    submittedAt: '2026-10-30T07:05',
    status: 'duyet',
    receiverName: 'Phạm Thu Hà',
    handlerName: null,
    decidedAt: '2026-11-02T09:00',
    note: '',
    applicant: { name: 'Nguyễn Văn A', email: 'a@hcmulaw.edu.vn', phone: '0901234567', cccd: '079206001234' },
    mainStudent: { studentId: '2253801010001', className: null, trainingMode: 'Chính quy', major: 'Luật', currentCohort: 'K47', originalCohort: 'K47' },
    sections,
    answers: {
      q1: '2026-09-05',
      q2: ['HK1', 'HK2'],
      q3: [{ id: 'f1', name: 'bang-diem.pdf', sizeBytes: 10 }],
      q4: [
        ['Triết học', 3],
        ['Kinh tế', null],
      ],
    },
    evidence: {},
  };

  test('điền mã chung từ người nộp đơn, MSSV chính và thông tin đơn', () => {
    const exportData = buildExportData(source, '2026-11-11');
    expect(exportData).toMatchObject({
      ho_ten: 'Nguyễn Văn A',
      mssv: '2253801010001',
      lop: '',
      sdt: '0901 234 567',
      ngay_nop: '30/10/2026',
      gio_nop: '07:05',
      ngay: '30',
      thang: '10',
      nam: '2026',
      trang_thai: 'Đã duyệt',
      nguoi_tiep_nhan: 'Phạm Thu Hà',
      nguoi_xu_li: '',
      ngay_xu_li: '02/11/2026',
      ngay_xuat: '11/11/2026',
    });
  });

  test('ngày → dd/mm/yyyy, chọn nhiều nối dấu phẩy, tệp → tên tệp, bảng → các dòng kèm stt, số dòng, tổng cột', () => {
    const exportData = buildExportData(source, '2026-11-11');
    expect(exportData.ngay_bat_dau).toBe('05/09/2026');
    expect(exportData.hoc_ky).toBe('HK1, HK2');
    expect(exportData.tep_bang_diem).toBe('bang-diem.pdf');
    expect(exportData.mon).toEqual([
      { mon_stt: 1, mon_mon_hoc_cua_truong: 'Triết học', mon_so_tin_chi: 3 },
      { mon_stt: 2, mon_mon_hoc_cua_truong: 'Kinh tế', mon_so_tin_chi: '' },
    ]);
    expect(exportData.so_mon).toBe(2);
    expect(exportData.tong_mon_so_tin_chi).toBe(3);
  });

  test('câu có minh chứng: thêm mã của các tệp; xuất PDF ghi xem trang sau, Excel ghi tên tệp, không có tệp thì để trống', () => {
    const dated = [FormSectionSchema.parse({ id: 's', title: 'A', questions: [
      { id: 'd', type: 'date', label: 'Ngày đóng', evidence: { hasKeys: false, accept: ['pdf'], maxMB: 5 } },
      { id: 'f', type: 'file', label: 'Giấy tờ', accept: ['pdf'], maxMB: 5 },
    ] })];
    const filed: ExportSource = { ...source, sections: dated, answers: { d: '2026-10-12', f: [{ id: 'f1', name: 'a.pdf', sizeBytes: 1 }] }, evidence: { d: [{ id: 'f2', name: 'b.pdf', sizeBytes: 1 }] } };
    expect(knownExportTags(dated)).toContain('ngay_dong_minh_chung');
    expect(buildExportData(filed, '2026-11-11', true)).toMatchObject({ ngay_dong: '12/10/2026', ngay_dong_minh_chung: 'Xem trang sau', giay_to: 'Xem trang sau' });
    expect(buildExportData(filed, '2026-11-11')).toMatchObject({ ngay_dong_minh_chung: 'b.pdf', giay_to: 'a.pdf' });
    expect(buildExportData({ ...filed, answers: {}, evidence: {} }, '2026-11-11', true)).toMatchObject({ ngay_dong_minh_chung: '', giay_to: '' });
  });

  test('đoạn văn → chữ thường (đoạn nối bằng xuống dòng), câu trả lời cũ dạng chuỗi vẫn điền được', () => {
    const paraSections = [FormSectionSchema.parse({ id: 's', title: 'A', questions: [{ id: 'p1', type: 'para', label: 'Lí do' }, { id: 'p2', type: 'para', label: 'Ghi chú' }] })];
    const exportData = buildExportData({ ...source, sections: paraSections, answers: { p1: plainTextToRichText('Học lại\nChuyển ngành'), p2: 'Chuỗi cũ' } }, '2026-11-11');
    expect(exportData.li_do).toBe('Học lại\nChuyển ngành');
    expect(exportData.ghi_chu).toBe('Chuỗi cũ');
  });

  test('cột ngày của bảng → dd/mm/yyyy', () => {
    const dateSections = [FormSectionSchema.parse({ id: 's', title: 'A', questions: [{ id: 'q', type: 'table', label: 'IELTS', rowName: 'chứng chỉ', columns: [{ label: 'Ngày thi', type: 'date' }] }] })];
    const exportData = buildExportData({ ...source, sections: dateSections, answers: { q: [['2026-03-12'], ['']] } }, '2026-11-11');
    expect(exportData.ielts).toEqual([
      { ielts_stt: 1, ielts_ngay_thi: '12/03/2026' },
      { ielts_stt: 2, ielts_ngay_thi: '' },
    ]);
  });

  test('không có MSSV thì các mã sinh viên để trống', () => {
    expect(buildExportData({ ...source, mainStudent: null }, '2026-11-11')).toMatchObject({ mssv: '', nganh: '' });
  });
});
