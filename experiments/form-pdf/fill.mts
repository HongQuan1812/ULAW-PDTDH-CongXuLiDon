/* Điền dữ liệu bịa của seed vào mọi mẫu đơn bằng đúng code của app, ghi .docx ra /out/docx. Chạy trong container (run.sh).
   Mỗi loại đơn hai bản: <mã>-ngan (câu trả lời mẫu), <mã>-dai (đoạn văn và bảng dài gấp nhiều lần, xem có tràn trang, vỡ bảng không). */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { buildExportData, renderDocxTemplate } from '/app/shared/src/business-rules/index';
import { SCHOOL_FORM_TYPES_SEED } from '/app/shared/src/seed/school-form-types';
import { sampleAnswersFor } from '/app/shared/src/seed/sample-answers';
import { plainTextToRichText } from '/app/shared/src/aux-schema/rich-text';

const LONG_TEXT = Array.from({ length: 8 }, (_, line) => `${line + 1}. Em đi làm thêm buổi tối nên trùng lịch học, thi của học phần, kính mong Phòng Đào tạo Đại học xem xét, giải quyết.`).join('\n');

mkdirSync('/out/docx', { recursive: true });
for (const formType of SCHOOL_FORM_TYPES_SEED) {
  let template: Buffer;
  try {
    template = readFileSync(`/app/shared/src/seed/export-templates/${formType.id}.docx`);
  } catch {
    console.log('không có mẫu:', formType.id);
    continue;
  }
  const sections = [...formType.sections];
  const short = sampleAnswersFor(sections, 1, 'DON-2026-001-00001', '2026-11-02', 'seed-');
  const long = structuredClone(short) as Record<string, unknown>;
  for (const question of sections.flatMap((section) => section.questions)) {
    const answer = long[question.id];
    if (question.type === 'para') long[question.id] = plainTextToRichText(LONG_TEXT);
    if (question.type === 'table' && Array.isArray(answer) && answer.length > 0) long[question.id] = Array.from({ length: 30 }, (_, row) => answer[row % answer.length]);
  }
  for (const [kind, answers] of Object.entries({ ngan: short, dai: long })) {
    const exportData = buildExportData(
      {
        code: 'DON-2026-001-00001', formTypeName: formType.name, submittedAt: '2026-11-02T09:00', status: 'duyet', receiverName: 'Trần Thị Bình', handlerName: 'Lê Văn Cường',
        decidedAt: '2026-11-05T10:00', note: 'Đồng ý giải quyết theo đề nghị.',
        applicant: { name: 'Nguyễn Hoàng Phương Uyên', email: 'uyen@example.com', phone: '0900000000', cccd: '079200000000' },
        mainStudent: { studentId: '2053801011234', className: 'TM45A2', trainingMode: 'Chính quy', major: 'Luật Thương mại', currentCohort: 'K45', originalCohort: 'K45' },
        sections, answers,
      } as never,
      '2026-11-11',
    );
    writeFileSync(`/out/docx/${formType.id}-${kind}.docx`, Buffer.from(renderDocxTemplate(template, exportData, sections)));
  }
}
