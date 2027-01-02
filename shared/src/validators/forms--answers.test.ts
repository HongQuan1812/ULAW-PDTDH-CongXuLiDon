import { describe, expect, it } from 'vitest';
import { QuestionSchema, type AnswerableQuestion } from '../aux-schema/form-types--question-types';
import { FormSectionSchema } from '../aux-schema/form-types--sections';
import { emptyAnswer } from '../aux-schema/forms--answers';
import { EMPTY_RICH_TEXT_DOC, plainTextToRichText } from '../aux-schema/rich-text';
import { ANSWER_MESSAGES, acceptedExtensionsText, formatFileSize, validateAnswer, validateAnswers, validateEvidence, validateFile, validateSentFiles } from './forms--answers';

/* Cấu trúc của loại đơn Xét miễn môn. */
const XMM_SECTIONS = [
  FormSectionSchema.parse({
    id: 's-mon',
    title: 'Đăng ký miễn môn',
    main: true,
    questions: [
      {
        id: 'mon',
        tag: 'mon',
        type: 'table',
        label: 'Các môn xin miễn',
        required: true,
        rowName: 'môn',
        columns: [
          { label: 'Môn học của trường', type: 'text' },
          { label: 'Số tín chỉ', type: 'number', sum: true, sumLabel: 'tín chỉ' },
          { label: 'Môn học tương đương', type: 'text' },
          { label: 'Cơ sở đào tạo', type: 'text' },
        ],
      },
    ],
  }),
  FormSectionSchema.parse({
    id: 's-files',
    title: 'Bảng điểm minh chứng',
    questions: [
      { id: 'files', type: 'file', label: 'Tệp bảng điểm', required: true, accept: ['pdf', 'jpg', 'png'], maxMB: 10 },
      { id: 'note', type: 'info', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Bảng điểm phải có xác nhận.' }] }] },
    ],
  }),
];

/**
 * Tạo câu hỏi (đã qua schema) để thử.
 * @param raw  câu hỏi dạng JSON
 * @returns    câu hỏi cần trả lời
 */
const questionOf = (raw: object) => QuestionSchema.parse(raw) as AnswerableQuestion;

describe('cấu trúc loại đơn', () => {
  it('đọc được cấu trúc Xét miễn môn; required mặc định false, main mặc định false', () => {
    expect(XMM_SECTIONS[0]!.main).toBe(true);
    expect(XMM_SECTIONS[1]!.main).toBe(false);
    expect(questionOf({ id: 'a', type: 'text', label: 'Lí do' }).required).toBe(false);
  });

  it('báo lỗi khi câu hỏi thiếu thuộc tính của loại đó', () => {
    expect(QuestionSchema.safeParse({ id: 'a', type: 'select', label: 'Học kỳ', options: [] }).success).toBe(false);
    expect(QuestionSchema.safeParse({ id: 'a', type: 'table', label: 'Môn', rowName: 'môn', columns: [] }).success).toBe(false);
    expect(QuestionSchema.safeParse({ id: 'a', type: 'text', label: 'Lí do', tag: 'Lí do' }).success).toBe(false);
  });
});

describe('validateAnswer', () => {
  it('đoạn văn: bắt buộc thì phải có chữ (văn bản có định dạng hoặc chuỗi cũ)', () => {
    const para = questionOf({ id: 'p', type: 'para', label: 'Lí do', required: true });
    expect(validateAnswer(para, EMPTY_RICH_TEXT_DOC)).toBe(ANSWER_MESSAGES.required);
    expect(validateAnswer(para, plainTextToRichText('  '))).toBe(ANSWER_MESSAGES.required);
    expect(validateAnswer(para, plainTextToRichText('Học lại'))).toBe('');
    expect(validateAnswer(para, 'Chuỗi cũ')).toBe('');
    expect(validateAnswer(para, '')).toBe(ANSWER_MESSAGES.required);
  });

  it('trả lời ngắn, số, ngày', () => {
    const text = questionOf({ id: 't', type: 'text', label: 'Lí do', required: true });
    expect(validateAnswer(text, '   ')).toBe(ANSWER_MESSAGES.required);
    expect(validateAnswer(text, 'Học lại')).toBe('');

    const number = questionOf({ id: 'n', type: 'number', label: 'Số tín chỉ' });
    expect(validateAnswer(number, null)).toBe('');
    expect(validateAnswer(number, 'ba')).toBe(ANSWER_MESSAGES.notNumber);

    const date = questionOf({ id: 'd', type: 'date', label: 'Ngày', required: true });
    expect(validateAnswer(date, '')).toBe(ANSWER_MESSAGES.required);
    expect(validateAnswer(date, '30/10/2026')).toBe(ANSWER_MESSAGES.invalidDate);
    expect(validateAnswer(date, '2026-10-30')).toBe('');
  });

  it('câu chọn: phải chọn khi bắt buộc, và chỉ nhận lựa chọn có sẵn', () => {
    const radio = questionOf({ id: 'r', type: 'radio', label: 'Học kỳ', required: true, options: ['HK1', 'HK2'] });
    expect(validateAnswer(radio, '')).toBe(ANSWER_MESSAGES.pickOne);
    expect(validateAnswer(radio, 'HK3')).toBe(ANSWER_MESSAGES.invalidChoice);
    const check = questionOf({ id: 'c', type: 'check', label: 'Môn', required: true, options: ['A', 'B'] });
    expect(validateAnswer(check, [])).toBe(ANSWER_MESSAGES.pickAtLeastOne);
    expect(validateAnswer(check, ['A', 'B'])).toBe('');
  });

  it('bảng: cần ít nhất một dòng, đủ ô, cột số là số không âm', () => {
    const table = XMM_SECTIONS[0]!.questions[0] as AnswerableQuestion;
    expect(validateAnswer(table, [])).toBe('Thêm ít nhất một môn.');
    expect(validateAnswer(table, [['Triết học', 3, '', 'ĐH KHXH&NV']])).toBe('Điền đủ 4 cột cho các ô được tô đỏ.');
    expect(validateAnswer(table, [['Triết học', -1, 'Triết học', 'ĐH KHXH&NV']])).toBe(
      'Cột “Số tín chỉ” chỉ nhận số không âm.',
    );
    expect(validateAnswer(table, [['Triết học', 3, 'Triết học', 'ĐH KHXH&NV']])).toBe('');
  });

  it('bảng: cột chọn chỉ nhận giá trị có trong danh sách', () => {
    const table = questionOf({
      id: 'b',
      type: 'table',
      label: 'Môn',
      rowName: 'môn',
      columns: [
        { label: 'Môn', type: 'text' },
        { label: 'Học kì', type: 'select', options: ['HK1', 'HK2'] },
      ],
    });
    expect(validateAnswer(table, [['Triết học', '']])).toBe('Điền đủ 2 cột cho các ô được tô đỏ.');
    expect(validateAnswer(table, [['Triết học', 'HK3']])).toBe(ANSWER_MESSAGES.tableChoiceInvalid('Học kì'));
    expect(validateAnswer(table, [['Triết học', 'HK2']])).toBe('');
  });

  it('bảng: cột ngày chỉ nhận ngày có thật dạng YYYY-MM-DD', () => {
    const table = questionOf({ id: 'c', type: 'table', label: 'Chứng chỉ', rowName: 'chứng chỉ', columns: [{ label: 'Ngày thi', type: 'date' }] });
    expect(validateAnswer(table, [['12/03/2026']])).toBe(ANSWER_MESSAGES.tableDateInvalid('Ngày thi'));
    expect(validateAnswer(table, [['2026-02-31']])).toBe(ANSWER_MESSAGES.tableDateInvalid('Ngày thi'));
    expect(validateAnswer(table, [['2026-03-12']])).toBe('');
  });

  it('câu trả lời trống theo loại câu hỏi', () => {
    expect(emptyAnswer(questionOf({ id: 'n', type: 'number', label: 'Số' }))).toBeNull();
    expect(emptyAnswer(XMM_SECTIONS[0]!.questions[0] as AnswerableQuestion)).toEqual([]);
    expect(emptyAnswer(questionOf({ id: 't', type: 'para', label: 'Lí do' }))).toEqual(EMPTY_RICH_TEXT_DOC);
  });
});

describe('validateAnswers', () => {
  it('báo lỗi từng câu và câu báo chung từng phần; bỏ qua khối thông báo', () => {
    const result = validateAnswers(XMM_SECTIONS, { mon: [['Triết học', 3, 'Triết học', 'ĐH KHXH&NV']], files: [] });
    expect(result.questionErrors).toEqual({ files: ANSWER_MESSAGES.fileRequired });
    expect(result.sectionErrors).toEqual(['Kiểm tra lại phần “Bảng điểm minh chứng”.']);
    expect(result.invalidSectionTitles).toEqual(['Bảng điểm minh chứng']);
    expect(ANSWER_MESSAGES.sectionsToCheck(['Bảng điểm minh chứng'])).toBe('Kiểm tra lại phần “Bảng điểm minh chứng”.');
    expect(ANSWER_MESSAGES.sectionsToCheck(['Đăng ký miễn môn', 'Bảng điểm minh chứng'])).toBe(
      'Kiểm tra lại các phần “Đăng ký miễn môn”, “Bảng điểm minh chứng”.',
    );
  });

  it('đủ câu trả lời thì không có lỗi', () => {
    const result = validateAnswers(XMM_SECTIONS, {
      mon: [['Triết học', 3, 'Triết học', 'ĐH KHXH&NV']],
      files: [{ id: 'file-1', name: 'bang-diem.pdf', sizeBytes: 120_000 }],
    });
    expect(result).toEqual({ questionErrors: {}, evidenceErrors: {}, sectionErrors: [], invalidSectionTitles: [] });
  });
});

describe('validateFile', () => {
  const fileQuestion = questionOf({ id: 'f', type: 'file', label: 'Tệp', accept: ['pdf', 'jpg'], maxMB: 2 }) as Extract<
    AnswerableQuestion,
    { type: 'file' }
  >;

  it('nhận đúng định dạng (jpg thì nhận cả jpeg), không phân biệt hoa thường', () => {
    expect(validateFile(fileQuestion, 'bang-diem.PDF', 1000)).toBe('');
    expect(validateFile(fileQuestion, 'anh.jpeg', 1000)).toBe('');
  });

  it('báo sai định dạng và quá dung lượng, kèm tên tệp', () => {
    expect(validateFile(fileQuestion, 'ghi-chu.txt', 1000)).toBe(ANSWER_MESSAGES.fileType('ghi-chu.txt', 'PDF · JPG'));
    expect(validateFile(fileQuestion, 'khong-duoi', 1000)).toBe(ANSWER_MESSAGES.fileType('khong-duoi', 'PDF · JPG'));
    expect(validateFile(fileQuestion, 'lon.pdf', 3 * 1024 * 1024)).toBe('lon.pdf: 3.0 MB, vượt quá 2 MB.');
  });

  it('tệp Word: không nhận, chỉ cách lưu thành PDF; câu chỉ nhận ảnh thì báo định dạng như tệp khác', () => {
    expect(validateFile(fileQuestion, 'ghi-chu.docx', 1000)).toBe(ANSWER_MESSAGES.wordFile('ghi-chu.docx'));
    expect(validateFile({ accept: ['jpg'], maxMB: 2 }, 'ghi-chu.doc', 1000)).toBe(ANSWER_MESSAGES.fileType('ghi-chu.doc', 'JPG'));
  });

  it('loại đơn soạn lúc còn cho nộp Word: nhận PDF thay cho Word', () => {
    const wordRules = { accept: ['jpg', 'doc', 'docx'], maxMB: 2 };
    expect(acceptedExtensionsText(wordRules)).toBe('JPG · PDF');
    expect(validateFile(wordRules, 'don.pdf', 1000)).toBe('');
    expect(validateFile(wordRules, 'don.docx', 1000)).toBe(ANSWER_MESSAGES.wordFile('don.docx'));
  });

  it('ghi dung lượng theo KB / MB', () => {
    expect(formatFileSize(500)).toBe('1 KB');
    expect(formatFileSize(820 * 1024)).toBe('820 KB');
    expect(formatFileSize(1.5 * 1024 * 1024)).toBe('1.5 MB');
  });
});

describe('validateSentFiles', () => {
  /** Một tệp đơn đang có ở máy chủ. */
  const savedFile = (id: string, name: string) => new Map([[id, { name, sizeBytes: 9 }]]);

  const answers = {
    mon: [['Triết học', 3, 'Triết học', 'ĐH KHXH&NV']],
    files: [{ id: 'local-1', name: 'bang-diem.pdf', sizeBytes: 4 }],
  };

  it('mỗi tệp trong câu trả lời có nội dung gửi kèm, đúng định dạng: hợp lệ', () => {
    expect(validateSentFiles(XMM_SECTIONS, answers, new Map([['local-1', { name: 'bang-diem.pdf', sizeBytes: 4 }]]))).toBe('');
  });

  it('thiếu tệp, tệp sai định dạng, hoặc thừa tệp: báo lỗi', () => {
    expect(validateSentFiles(XMM_SECTIONS, answers, new Map())).toBe(ANSWER_MESSAGES.fileMissing('bang-diem.pdf'));
    expect(validateSentFiles(XMM_SECTIONS, answers, new Map([['local-1', { name: 'virus.exe', sizeBytes: 4 }]]))).toContain(
      'virus.exe: định dạng không hỗ trợ',
    );
    const extraFile = new Map([
      ['local-1', { name: 'bang-diem.pdf', sizeBytes: 4 }],
      ['local-2', { name: 'them.pdf', sizeBytes: 4 }],
    ]);
    expect(validateSentFiles(XMM_SECTIONS, answers, extraFile)).toBe(ANSWER_MESSAGES.unexpectedFiles);
  });

  it('sửa đơn: tệp đã lưu của đơn giữ lại không cần gửi kèm; tệp lạ hoặc lặp lại thì báo lỗi', () => {
    const editedAnswers = {
      mon: answers.mon,
      files: [
        { id: 'file-1', name: 'cu.pdf', sizeBytes: 9 },
        { id: 'local-1', name: 'moi.pdf', sizeBytes: 4 },
      ],
    };
    const newFile = new Map([['local-1', { name: 'moi.pdf', sizeBytes: 4 }]]);
    expect(validateSentFiles(XMM_SECTIONS, editedAnswers, newFile, savedFile('file-1', 'cu.pdf'))).toBe('');
    expect(validateSentFiles(XMM_SECTIONS, editedAnswers, newFile, savedFile('file-khac', 'cu.pdf'))).toBe(ANSWER_MESSAGES.fileMissing('cu.pdf'));
    const repeated = { ...editedAnswers, files: [editedAnswers.files[0]!, editedAnswers.files[0]!] };
    expect(validateSentFiles(XMM_SECTIONS, repeated, new Map(), savedFile('file-1', 'cu.pdf'))).toBe(ANSWER_MESSAGES.fileMissing('cu.pdf'));
  });

  it('sửa đơn cũ: tệp Word đã nộp được giữ lại nếu câu lúc đó cho nộp Word; tệp Word mới thì không nhận', () => {
    const sections = [FormSectionSchema.parse({ id: 's', title: 'Giấy tờ', questions: [{ id: 'f', type: 'file', label: 'Tệp', accept: ['pdf', 'docx'], maxMB: 10 }] })];
    const wordAnswer = { f: [{ id: 'w', name: 'don.docx', sizeBytes: 9 }] };
    expect(validateSentFiles(sections, wordAnswer, new Map(), savedFile('w', 'don.docx'))).toBe('');
    expect(validateSentFiles(sections, wordAnswer, savedFile('w', 'don.docx'))).toBe(ANSWER_MESSAGES.wordFile('don.docx'));
    expect(validateSentFiles(sections, wordAnswer, new Map(), savedFile('w', 'don.doc'))).toBe(ANSWER_MESSAGES.wordFile('don.doc'));
  });

  it('một tệp dùng ở nhiều câu: được, nhưng câu nào cũng phải đúng định dạng, dung lượng của câu đó', () => {
    const sections = [
      FormSectionSchema.parse({
        id: 's',
        title: 'Giấy tờ',
        questions: [
          { id: 'pdf', type: 'file', label: 'PDF hoặc ảnh', accept: ['pdf', 'jpg'], maxMB: 10 },
          { id: 'anh', type: 'file', label: 'Chỉ ảnh', accept: ['jpg'], maxMB: 10 },
        ],
      }),
    ];
    const both = (name: string) => ({ pdf: [{ id: 'f', name, sizeBytes: 9 }], anh: [{ id: 'f', name, sizeBytes: 9 }] });
    expect(validateSentFiles(sections, both('a.jpg'), savedFile('f', 'a.jpg'))).toBe('');
    expect(validateSentFiles(sections, both('a.jpg'), new Map(), savedFile('f', 'a.jpg'))).toBe('');
    // Tệp đã lưu đem sang câu không nhận đuôi đó: báo lỗi theo tên thật ở máy chủ
    expect(validateSentFiles(sections, both('a.jpg'), new Map(), savedFile('f', 'a.pdf'))).toContain('a.pdf');
  });
});

describe('validateAnswer: đoạn trích của câu tải tệp', () => {
  const question = QuestionSchema.parse({
    id: 'cccd',
    type: 'file',
    label: 'Ảnh CCCD',
    required: true,
    accept: ['jpg', 'png', 'pdf', 'doc', 'docx'],
    maxMB: 10,
    checks: [
      { id: 'ten', label: 'Họ tên' },
      { id: 'so', label: 'Số CCCD' },
    ],
  }) as AnswerableQuestion;
  /** Đoạn trích mẫu. */
  const cite = (checkId: string, typedText = 'x') => ({ kind: 'box' as const, checkId, page: 1, box: [1, 1, 10, 5] as [number, number, number, number], turn: 0 as const, machineText: 'x', typedText });

  it('đủ mọi thông tin, mỗi thông tin một đoạn, ở tệp nào cũng được', () => {
    const files = [
      { id: 'f1', name: 'truoc.jpg', sizeBytes: 1, cites: [cite('ten')] },
      { id: 'f2', name: 'sau.pdf', sizeBytes: 1, cites: [cite('so')] },
    ];
    expect(validateAnswer(question, files)).toBe('');
  });

  it('thiếu thông tin thì báo tên các thông tin còn thiếu', () => {
    expect(validateAnswer(question, [{ id: 'f1', name: 'a.jpg', sizeBytes: 1 }])).toBe(ANSWER_MESSAGES.citeMissing(['Họ tên', 'Số CCCD']));
    expect(validateAnswer(question, [{ id: 'f1', name: 'a.jpg', sizeBytes: 1, cites: [cite('ten')] }])).toBe(ANSWER_MESSAGES.citeMissing(['Số CCCD']));
  });

  it('báo trích hai lần, chưa ghi chữ, thông tin lạ, kiểu trích không hợp tệp', () => {
    const twice = [
      { id: 'f1', name: 'a.jpg', sizeBytes: 1, cites: [cite('ten'), cite('so')] },
      { id: 'f2', name: 'b.jpg', sizeBytes: 1, cites: [cite('ten')] },
    ];
    expect(validateAnswer(question, twice)).toBe(ANSWER_MESSAGES.citeDuplicate('Họ tên'));
    expect(validateAnswer(question, [{ id: 'f1', name: 'a.jpg', sizeBytes: 1, cites: [cite('ten', ' '), cite('so')] }])).toBe(ANSWER_MESSAGES.citeTextEmpty('Họ tên'));
    expect(validateAnswer(question, [{ id: 'f1', name: 'a.jpg', sizeBytes: 1, cites: [cite('khac')] }])).toBe(ANSWER_MESSAGES.citeUnknown);
    expect(validateAnswer(question, [{ id: 'f1', name: 'don.doc', sizeBytes: 1, cites: [cite('ten'), cite('so')] }])).toBe(ANSWER_MESSAGES.citeFileType('don.doc'));
    // Word chỉ bôi đen, không kéo khung; ảnh chỉ kéo khung, không bôi đen
    expect(validateAnswer(question, [{ id: 'f1', name: 'don.docx', sizeBytes: 1, cites: [cite('ten'), cite('so')] }])).toBe(ANSWER_MESSAGES.citeFileType('don.docx'));
    const quote = { kind: 'text' as const, checkId: 'ten', page: 1, quote: 'An', occurrence: 0, machineText: 'An', typedText: 'An' };
    expect(validateAnswer(question, [{ id: 'f1', name: 'a.jpg', sizeBytes: 1, cites: [quote, cite('so')] }])).toBe(ANSWER_MESSAGES.citeFileType('a.jpg'));
    expect(validateAnswer(question, [{ id: 'f1', name: 'don.docx', sizeBytes: 1, cites: [quote] }, { id: 'f2', name: 'b.pdf', sizeBytes: 1, cites: [cite('so')] }])).toBe('');
  });

  it('chữ trên giấy khác chữ người nộp ghi (Lệch) thì báo lỗi; máy không tìm được nhãn thì gửi được', () => {
    const paperName = (label: string) => ({ ...cite('ten', 'Trần B'), machineText: 'Nguyễn Văn A', cells: [{ row: 0, value: 'Nguyễn Văn A', labels: [label], inTable: false }] });
    expect(validateAnswer(question, [{ id: 'f1', name: 'a.jpg', sizeBytes: 1, cites: [paperName('Họ tên'), cite('so')] }])).toBe(ANSWER_MESSAGES.citeRedo([{ match: 'mismatch', keyNames: ['Họ tên'] }]));
    expect(validateAnswer(question, [{ id: 'f1', name: 'a.jpg', sizeBytes: 1, cites: [{ ...paperName('Nơi sinh'), typedText: 'Nguyễn Văn A' }, cite('so')] }])).toBe('');
    expect(validateAnswer(question, [{ id: 'f1', name: 'a.jpg', sizeBytes: 1, cites: [paperName('Nơi sinh'), cite('so')] }])).toBe(ANSWER_MESSAGES.citeRedo([{ match: 'absent', keyNames: ['Họ tên'] }]));
  });

  it('key gom chung một khung mà trích khác chỗ thì phải trích lại cả khung', () => {
    const grouped = { ...question, checks: [{ id: 'ten', label: 'Họ tên', group: 1 }, { id: 'so', label: 'Số CCCD', group: 1 }] } as AnswerableQuestion;
    expect(validateAnswer(grouped, [{ id: 'f1', name: 'a.jpg', sizeBytes: 1, cites: [cite('ten'), cite('so')] }])).toBe('');
    expect(validateAnswer(grouped, [{ id: 'f1', name: 'a.jpg', sizeBytes: 1, cites: [cite('ten'), { ...cite('so'), page: 2 }] }])).toBe(ANSWER_MESSAGES.citeMissing(['Họ tên', 'Số CCCD']));
  });

  it('key người soạn bỏ tick thì không đòi trích', () => {
    const partly = { ...question, checks: [{ id: 'ten', label: 'Họ tên' }, { id: 'so', label: 'Số CCCD', unused: true }] } as AnswerableQuestion;
    expect(validateAnswer(partly, [{ id: 'f1', name: 'a.jpg', sizeBytes: 1, cites: [cite('ten')] }])).toBe('');
  });

  it('câu không bắt buộc, chưa có tệp thì không đòi trích; câu không có key thì như cũ', () => {
    expect(validateAnswer({ ...question, required: false } as AnswerableQuestion, [])).toBe('');
    const plain = QuestionSchema.parse({ id: 'f', type: 'file', label: 'Tệp', required: true, accept: ['pdf'], maxMB: 10 }) as AnswerableQuestion;
    expect(validateAnswer(plain, [{ id: 'f1', name: 'a.pdf', sizeBytes: 1 }])).toBe('');
  });
});

describe('validateEvidence', () => {
  const settings = { hasKeys: true, answerKey: { labels: ['Điểm'] }, extraKeys: [{ kind: 'name', labels: ['Họ tên'] }], accept: ['pdf', 'docx', 'doc'], maxMB: 5 };
  const scoreWith = (evidence: object) => questionOf({ id: 'd', tag: 'diem', type: 'number', label: 'Điểm', evidence: { ...settings, ...evidence } });
  const score = scoreWith({});
  /** Đoạn trích mẫu cho một key. */
  const cite = (key: string) => ({ kind: 'box' as const, keys: [key], page: 1, box: [1, 1, 10, 5] as [number, number, number, number], turn: 0 as const, machineText: 'x' });
  /** Tệp minh chứng mẫu. */
  const file = (name: string, ...keys: string[]) => ({ id: name, name, sizeBytes: 1, cites: keys.map(cite) });

  it('đã trả lời mà thiếu tệp: báo lỗi; chưa trả lời: không đòi', () => {
    expect(validateEvidence(score, 8, [])).toBe(ANSWER_MESSAGES.evidenceRequired);
    expect(validateEvidence(score, null, [])).toBe('');
  });

  it('có tệp thì phải trích đủ mọi key, họ tên một lần ở tệp nào cũng được', () => {
    expect(validateEvidence(score, 8, [file('a.pdf', 'diem'), file('b.pdf', 'ho_ten')])).toBe('');
    expect(validateEvidence(score, 8, [file('a.pdf'), file('b.pdf')])).toBe(ANSWER_MESSAGES.citeMissing(['Họ tên trên giấy', 'Điểm']));
    expect(validateEvidence(scoreWith({ hasKeys: false }), 8, [file('a.pdf')])).toBe('');
  });

  it('key người soạn thêm: chưa nhập chữ thì báo lỗi', () => {
    const typed = scoreWith({ extraKeys: [{ kind: 'custom', id: 'qd', label: 'Số quyết định', labels: ['Số'] }] });
    const paper = file('a.pdf', 'diem', 'them-qd');
    const withText = (text: string) => [{ ...paper, cites: paper.cites.map((item) => ({ ...item, ...(item.keys[0] === 'them-qd' && { typedTexts: { 'them-qd': text } }) })) }];
    expect(validateEvidence(typed, 8, [paper])).toBe(ANSWER_MESSAGES.citeTextEmpty('Số quyết định'));
    expect(validateEvidence(typed, 8, withText(' '))).toBe(ANSWER_MESSAGES.citeTextEmpty('Số quyết định'));
    expect(validateEvidence(typed, 8, withText('12/QĐ'))).toBe('');
  });

  it('Lệch, Chưa thấy trong khung, Không đọc được thì báo lỗi; Khớp, Cần xem lại thì gửi được; không truyền hồ sơ thì chưa so', () => {
    const applicant = { name: 'Nguyễn Văn A', studentId: null };
    const paper = (scoreText: string, label = 'Điểm') => {
      const read = (value: string, labels: string[]) => ({ machineText: value, cells: [{ row: 0, value, labels, inTable: false }] });
      return [{ ...file('a.pdf'), cites: [{ ...cite('ho_ten'), ...read('Nguyễn Văn A', ['Họ tên']) }, { ...cite('diem'), ...read(scoreText, [label]) }] }];
    };
    expect(validateEvidence(score, 8, paper('9.0'), applicant)).toBe(ANSWER_MESSAGES.citeRedo([{ match: 'mismatch', keyNames: ['Điểm'] }]));
    expect(validateEvidence(score, 8, paper('8.0'), { ...applicant, name: 'Trần B' })).toBe(ANSWER_MESSAGES.citeRedo([{ match: 'mismatch', keyNames: ['Họ tên'] }]));
    expect(validateEvidence(score, 8, paper('8.0'), applicant)).toBe('');
    expect(validateEvidence(score, 8, paper('8.0', 'Tín chỉ'), applicant)).toBe('');
    expect(validateEvidence(score, 8, paper('9.0', 'Tín chỉ'), applicant)).toBe(ANSWER_MESSAGES.citeRedo([{ match: 'absent', keyNames: ['Điểm'] }]));
    expect(validateEvidence(score, 8, paper(''), applicant)).toBe(ANSWER_MESSAGES.citeRedo([{ match: 'unread', keyNames: ['Điểm'] }]));
    expect(validateEvidence(score, 8, paper('9.0'))).toBe('');
  });

  it('báo trích lặp, trích lạ, tệp không trích được', () => {
    expect(validateEvidence(score, 8, [file('a.pdf', 'ho_ten', 'diem', 'diem')])).toBe(ANSWER_MESSAGES.citeDuplicate('Điểm'));
    expect(validateEvidence(score, 8, [file('a.pdf', 'ho_ten', 'diem', 'diem_2')])).toBe(ANSWER_MESSAGES.citeUnknown);
    expect(validateEvidence(score, 8, [file('a.pdf', 'ho_ten', 'diem'), file('b.pdf', 'ho_ten')])).toBe(ANSWER_MESSAGES.citeDuplicate('Họ tên trên giấy'));
    expect(validateEvidence(score, 8, [file('a.pdf', 'ho_ten', 'diem'), file('b.doc')])).toBe('');
    expect(validateEvidence(score, 8, [file('a.doc', 'ho_ten', 'diem')])).toBe(ANSWER_MESSAGES.citeFileType('a.doc'));
    expect(validateEvidence(score, 8, [file('a.docx', 'ho_ten', 'diem')])).toBe(ANSWER_MESSAGES.citeFileType('a.docx'));
  });

  it('validateAnswers: lỗi minh chứng để riêng, phần có lỗi vẫn được báo; không truyền minh chứng thì không kiểm', () => {
    const sections = [FormSectionSchema.parse({ id: 's', title: 'Điểm số', questions: [score] })];
    expect(validateAnswers(sections, { d: 8 }, {})).toEqual({ questionErrors: {}, evidenceErrors: { d: ANSWER_MESSAGES.evidenceRequired }, sectionErrors: ['Kiểm tra lại phần “Điểm số”.'], invalidSectionTitles: ['Điểm số'] });
    expect(validateAnswers(sections, { d: 8 }).evidenceErrors).toEqual({});
  });

  it('validateSentFiles: tệp minh chứng theo đuôi, dung lượng của minh chứng; một tệp không dùng cho hai chỗ, tệp thừa bị báo', () => {
    const sections = [FormSectionSchema.parse({ id: 's', title: 'Điểm số', questions: [score] })];
    const sent = (name: string) => new Map([['a.pdf', { name, sizeBytes: 4 }]]);
    const evidence = { d: [file('a.pdf', 'ho_ten', 'diem')] };
    expect(validateSentFiles(sections, { d: 8 }, sent('a.pdf'), new Map(), evidence)).toBe('');
    expect(validateSentFiles(sections, { d: 8 }, sent('a.exe'), new Map(), evidence)).toContain('a.exe');
    expect(validateSentFiles(sections, { d: 8 }, new Map(), new Map(), evidence)).toBe(ANSWER_MESSAGES.fileMissing('a.pdf'));
    expect(validateSentFiles(sections, { d: 8 }, new Map(), sent('a.pdf'), evidence)).toBe('');
    expect(validateSentFiles(sections, { d: 8 }, sent('a.pdf'), new Map(), { d: [...evidence.d, ...evidence.d] })).toBe(ANSWER_MESSAGES.fileMissing('a.pdf'));
    expect(validateSentFiles(sections, { d: 8 }, sent('a.pdf'))).toBe(ANSWER_MESSAGES.unexpectedFiles);
  });
});
