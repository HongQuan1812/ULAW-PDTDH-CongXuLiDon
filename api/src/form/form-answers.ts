/* Xử lí câu trả lời, minh chứng của một lá đơn: tìm các tệp, lấy lại chữ máy của đoạn trích từ tệp thật, ghép bản mới đè lên bản đang lưu. */
import {
  isAnswerable,
  isSameCitePlace,
  type AnswerValue,
  type EvidenceCite,
  type EvidenceFile,
  type FileCite,
  type FileRef,
  type FormAnswers,
  type FormEvidence,
  type FormSection,
} from '@ulaw/shared';
import type { AnyCite, MachineRead } from '../ocr/cite-reader.service';

/** Nội dung của một lá đơn. */
export interface FormContent {
  answers: FormAnswers;
  evidence: FormEvidence;
}

/** Thông tin một tệp ở máy chủ, chưa kể đoạn trích. */
export type StoredFile = Pick<FileRef, 'id' | 'name' | 'sizeBytes'>;

/** Lấy chữ máy của một đoạn trích từ tệp thật (tệp mới: id tạm; tệp đã lưu: id ở máy chủ); besideIds: mọi tệp nộp cùng câu. */
export type ReadMachine = (fileId: string, cite: AnyCite, besideIds: readonly string[]) => Promise<MachineRead>;

/** Tệp kèm đoạn trích: của câu tải tệp hoặc của minh chứng. */
type CitedFile<Cite extends AnyCite> = StoredFile & { cites?: Cite[] };

/**
 * Mọi tệp trong câu trả lời của các câu hỏi tải tệp.
 * @param sections  các phần của loại đơn
 * @param answers   câu trả lời theo id câu hỏi
 * @returns         các FileRef
 */
function fileRefsIn(sections: readonly FormSection[], answers: FormAnswers): FileRef[] {
  return sections
    .flatMap((section) => section.questions)
    .filter((question) => question.type === 'file')
    .flatMap((question) => fileRefsOf(answers[question.id]));
}

/**
 * Các tệp của một câu tải tệp.
 * @param answer  câu trả lời; chưa có: undefined
 * @returns       các FileRef
 */
const fileRefsOf = (answer: AnswerValue | undefined) => (Array.isArray(answer) ? (answer as FileRef[]) : []);

/**
 * Mọi tệp của lá đơn: của câu hỏi tải tệp và minh chứng. Tệp dùng ở nhiều câu thì có nhiều lần, mỗi lần kèm đoạn trích của câu đó.
 * @param sections  các phần của loại đơn
 * @param content   câu trả lời, minh chứng
 * @returns         các tệp
 */
export function formFilesIn(sections: readonly FormSection[], { answers, evidence }: FormContent): (FileRef | EvidenceFile)[] {
  return [...fileRefsIn(sections, answers), ...Object.values(evidence).flat()];
}

/**
 * Thay chữ máy và các ô của mọi đoạn trích trên các tệp. Đoạn trích không đổi chỗ trên tệp đã lưu thì giữ bản cũ, không đọc lại.
 * @param files        các tệp mới của một câu
 * @param oldFiles     các tệp đang lưu của chính câu đó (câu khác dùng cùng tệp có đoạn trích riêng, nhãn có thể khác vì nộp cùng tệp khác)
 * @param readMachine  lấy chữ máy của một đoạn trích
 * @returns             các tệp, đoạn trích mang chữ máy của máy chủ
 */
function withReplacedCites<Cite extends AnyCite, File extends CitedFile<Cite>>(
  files: readonly File[],
  oldFiles: readonly CitedFile<Cite>[],
  readMachine: ReadMachine,
): Promise<File[]> {
  const oldCites = new Map(oldFiles.map((file) => [file.id, file.cites ?? []]));
  const fileIds = files.map((file) => file.id);
  return Promise.all(
    files.map(async (file) => {
      if (!file.cites?.length) return file;
      const cites = file.cites.map(async ({ cells: _sentCells, ...cite }) => {
        const keptCite = oldCites.get(file.id)?.find((oldCite) => isSameCitePlace(oldCite, cite as Cite));
        const machine = keptCite ? { text: keptCite.machineText, cells: keptCite.cells } : await readMachine(file.id, cite as Cite, fileIds);
        return { ...cite, machineText: machine.text, ...(machine.cells && { cells: machine.cells }) } as Cite;
      });
      return { ...file, cites: await Promise.all(cites) };
    }),
  );
}

/**
 * Thay chữ máy và các ô trình duyệt gửi bằng bản máy chủ lấy từ tệp thật.
 * @param sections     các phần của loại đơn
 * @param content      câu trả lời, minh chứng đã kiểm tra
 * @param oldContent   bản đang lưu (nộp đơn mới: trống)
 * @param readMachine  lấy chữ máy của một đoạn trích
 * @returns            nội dung đơn, mọi đoạn trích mang chữ máy của máy chủ
 */
export async function withMachineTexts(sections: readonly FormSection[], content: FormContent, oldContent: FormContent, readMachine: ReadMachine): Promise<FormContent> {
  // Câu tải tệp
  const answers: FormAnswers = { ...content.answers };
  for (const question of sections.flatMap((section) => section.questions)) {
    const answer = content.answers[question.id];
    if (question.type !== 'file' || !Array.isArray(answer)) continue;
    answers[question.id] = await withReplacedCites<FileCite, FileRef>(answer as FileRef[], fileRefsOf(oldContent.answers[question.id]), readMachine);
  }

  // Minh chứng
  const evidence: FormEvidence = {};
  for (const [questionId, files] of Object.entries(content.evidence)) {
    evidence[questionId] = await withReplacedCites<EvidenceCite, EvidenceFile>(files, oldContent.evidence[questionId] ?? [], readMachine);
  }
  return { answers, evidence };
}

/**
 * Tệp đem lưu: id, tên, dung lượng lấy ở máy chủ, đoạn trích lấy theo bản mới.
 * @param sentFile     tệp trong bản mới (đoạn trích đã có chữ máy của máy chủ)
 * @param storedFiles  thông tin tệp ở máy chủ, theo id trong bản mới
 * @returns            tệp; không có đoạn trích thì bỏ trường cites
 */
function toStoredFile<File extends FileRef | EvidenceFile>(sentFile: File, storedFiles: ReadonlyMap<string, StoredFile>): File {
  const { id, name, sizeBytes } = storedFiles.get(sentFile.id)!;
  const { cites, ...fileInfo } = sentFile;
  return { ...fileInfo, id, name, sizeBytes, ...(cites?.length && { cites }) } as File;
}

/**
 * Nội dung đơn đem lưu. Câu trả lời: chỉ lấy câu hỏi có trong loại đơn, đè lên câu trả lời cũ
 * (câu trả lời cũ của câu hỏi không còn trong loại đơn vẫn giữ). Minh chứng: lấy trọn bản mới.
 * Tệp nào cũng lấy id, tên, dung lượng ở máy chủ.
 * @param sections    các phần của loại đơn lúc nộp
 * @param content     nội dung đã kiểm tra, đã lấy lại chữ máy (withMachineTexts); tệp mới mang id tạm
 * @param oldContent  bản đang lưu (nộp đơn mới: trống)
 * @param newFiles    tệp mới theo id tạm
 * @returns           nội dung mới
 */
export function mergeContent(sections: readonly FormSection[], content: FormContent, oldContent: FormContent, newFiles: ReadonlyMap<string, StoredFile>): FormContent {
  const storedFiles = new Map([...formFilesIn(sections, oldContent).map((file) => [file.id, file] as const), ...newFiles]);
  const answers: FormAnswers = { ...oldContent.answers };
  for (const question of sections.flatMap((section) => section.questions).filter(isAnswerable)) {
    const answer = content.answers[question.id];
    if (answer === undefined) continue;
    answers[question.id] = question.type === 'file' && Array.isArray(answer) ? (answer as FileRef[]).map((file) => toStoredFile(file, storedFiles)) : answer;
  }
  const evidence = Object.fromEntries(Object.entries(content.evidence).map(([questionId, files]) => [questionId, files.map((file) => toStoredFile(file, storedFiles))]));
  return { answers, evidence };
}
