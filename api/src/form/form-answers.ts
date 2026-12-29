/* Xử lí câu trả lời, minh chứng của một lá đơn: tìm các tệp, lấy lại chữ máy của đoạn trích từ tệp thật, ghép bản mới đè lên bản đang lưu. */
import {
  isAnswerable,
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

/** Lấy chữ máy của một đoạn trích từ tệp thật (tệp mới: id tạm; tệp đã lưu: id ở máy chủ). */
export type ReadMachine = (fileId: string, cite: AnyCite) => Promise<MachineRead>;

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
    .flatMap((question) => (Array.isArray(answers[question.id]) ? (answers[question.id] as FileRef[]) : []));
}

/**
 * Mọi tệp của lá đơn: của câu hỏi tải tệp và minh chứng.
 * @param sections  các phần của loại đơn
 * @param content   câu trả lời, minh chứng
 * @returns         các tệp
 */
export function formFilesIn(sections: readonly FormSection[], { answers, evidence }: FormContent): (FileRef | EvidenceFile)[] {
  return [...fileRefsIn(sections, answers), ...Object.values(evidence).flat()];
}

/**
 * Hai đoạn trích có cùng chỗ trên tệp không (không xét chữ).
 * @param first   đoạn trích thứ nhất
 * @param second  đoạn trích thứ hai
 * @returns       true: cùng trang, cùng khung và góc xoay / cùng đoạn bôi đen
 */
function sameCitePlace(first: AnyCite, second: AnyCite): boolean {
  if (first.page !== second.page) return false;
  if (first.kind === 'box') return second.kind === 'box' && first.turn === second.turn && first.box.every((edge, index) => edge === second.box[index]);
  return second.kind === 'text' && first.quote === second.quote && first.occurrence === second.occurrence;
}

/**
 * Thay chữ máy của mọi đoạn trích trên các tệp. Đoạn trích không đổi chỗ trên tệp đã lưu thì giữ bản cũ, không đọc lại.
 * @param files         các tệp mới
 * @param oldFiles      các tệp đang lưu
 * @param replaceCite   dựng đoạn trích đem lưu từ đoạn mới và đoạn cũ cùng chỗ (không có: undefined)
 * @returns             các tệp, đoạn trích mang chữ máy của máy chủ
 */
function withReplacedCites<Cite extends AnyCite, File extends CitedFile<Cite>>(
  files: readonly File[],
  oldFiles: readonly CitedFile<Cite>[],
  replaceCite: (file: File, cite: Cite, keptCite: Cite | undefined) => Promise<Cite>,
): Promise<File[]> {
  const oldCites = new Map(oldFiles.map((file) => [file.id, file.cites ?? []]));
  return Promise.all(
    files.map(async (file) => {
      if (!file.cites?.length) return file;
      const cites = file.cites.map((cite) => replaceCite(file, cite, oldCites.get(file.id)?.find((oldCite) => sameCitePlace(oldCite, cite))));
      return { ...file, cites: await Promise.all(cites) };
    }),
  );
}

/**
 * Thay chữ máy (và các ô, với minh chứng) trình duyệt gửi bằng bản máy chủ lấy từ tệp thật.
 * @param sections     các phần của loại đơn
 * @param content      câu trả lời, minh chứng đã kiểm tra
 * @param oldContent   bản đang lưu (nộp đơn mới: trống)
 * @param readMachine  lấy chữ máy của một đoạn trích
 * @returns            nội dung đơn, mọi đoạn trích mang chữ máy của máy chủ
 */
export async function withMachineTexts(sections: readonly FormSection[], content: FormContent, oldContent: FormContent, readMachine: ReadMachine): Promise<FormContent> {
  // Câu tải tệp
  const oldFileRefs = fileRefsIn(sections, oldContent.answers);
  const answers: FormAnswers = { ...content.answers };
  for (const question of sections.flatMap((section) => section.questions)) {
    const answer = content.answers[question.id];
    if (question.type !== 'file' || !Array.isArray(answer)) continue;
    answers[question.id] = await withReplacedCites<FileCite, FileRef>(answer as FileRef[], oldFileRefs, async (file, cite, keptCite) => ({
      ...cite,
      machineText: keptCite ? keptCite.machineText : (await readMachine(file.id, cite)).text,
    }));
  }

  // Minh chứng
  const oldEvidenceFiles = Object.values(oldContent.evidence).flat();
  const evidence: FormEvidence = {};
  for (const [questionId, files] of Object.entries(content.evidence)) {
    evidence[questionId] = await withReplacedCites<EvidenceCite, EvidenceFile>(files, oldEvidenceFiles, async (file, { cells: _sentCells, ...cite }, keptCite) => {
      const machine = keptCite ? { text: keptCite.machineText, cells: keptCite.cells } : await readMachine(file.id, cite);
      return { ...cite, machineText: machine.text, ...(machine.cells && { cells: machine.cells }) };
    });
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
