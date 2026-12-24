/* Xử lí câu trả lời của một lá đơn: tìm các tệp trong câu trả lời, lấy lại chữ máy của đoạn trích, ghép câu trả lời mới đè lên câu trả lời cũ. */
import { isAnswerable, type FileCite, type FileRef, type FormAnswers, type FormSection } from '@ulaw/shared';

/**
 * Mọi tệp trong câu trả lời của các câu hỏi tải tệp.
 * @param sections  các phần của loại đơn
 * @param answers   câu trả lời theo id câu hỏi
 * @returns         các FileRef
 */
export function fileRefsIn(sections: readonly FormSection[], answers: FormAnswers): FileRef[] {
  return sections
    .flatMap((section) => section.questions)
    .filter((question) => question.type === 'file')
    .flatMap((question) => (Array.isArray(answers[question.id]) ? (answers[question.id] as FileRef[]) : []));
}

/** Lấy chữ máy của một đoạn trích từ tệp thật (tệp mới: id tạm; tệp đã lưu: id ở máy chủ). */
export type ReadMachineText = (file: FileRef, cite: FileCite) => Promise<string>;

/**
 * Hai đoạn trích có cùng chỗ trên tệp không (không xét chữ).
 * @param first   đoạn trích thứ nhất
 * @param second  đoạn trích thứ hai
 * @returns       true: cùng trang, cùng khung và góc xoay / cùng đoạn bôi đen
 */
function sameCitePlace(first: FileCite, second: FileCite): boolean {
  if (first.page !== second.page) return false;
  if (first.kind === 'box') return second.kind === 'box' && first.turn === second.turn && first.box.every((edge, index) => edge === second.box[index]);
  return second.kind === 'text' && first.quote === second.quote && first.occurrence === second.occurrence;
}

/**
 * Thay chữ máy trình duyệt gửi bằng chữ máy chủ lấy từ tệp thật. Đoạn trích không đổi chỗ trên tệp đã lưu (sửa đơn) thì giữ chữ máy cũ, không đọc lại.
 * @param sections         các phần của loại đơn
 * @param answers          câu trả lời đã kiểm tra
 * @param oldAnswers       câu trả lời đang lưu ({} khi nộp đơn mới)
 * @param readMachineText  lấy chữ máy của một đoạn trích
 * @returns                câu trả lời, mọi đoạn trích mang chữ máy của máy chủ
 */
export async function withMachineTexts(
  sections: readonly FormSection[],
  answers: FormAnswers,
  oldAnswers: FormAnswers,
  readMachineText: ReadMachineText,
): Promise<FormAnswers> {
  const oldCites = new Map(fileRefsIn(sections, oldAnswers).map((file) => [file.id, file.cites ?? []]));
  const readCite = async (file: FileRef, cite: FileCite): Promise<FileCite> => {
    const keptCite = oldCites.get(file.id)?.find((oldCite) => sameCitePlace(oldCite, cite));
    return { ...cite, machineText: keptCite ? keptCite.machineText : await readMachineText(file, cite) };
  };

  // Chỉ câu tải tệp có đoạn trích mới phải đọc
  const checkedAnswers: FormAnswers = { ...answers };
  for (const question of sections.flatMap((section) => section.questions)) {
    const answer = answers[question.id];
    if (question.type !== 'file' || !Array.isArray(answer)) continue;
    checkedAnswers[question.id] = await Promise.all(
      (answer as FileRef[]).map(async (file) => (file.cites?.length ? { ...file, cites: await Promise.all(file.cites.map((cite) => readCite(file, cite))) } : file)),
    );
  }
  return checkedAnswers;
}

/**
 * FileRef đem lưu: id, tên, dung lượng lấy ở máy chủ, đoạn trích lấy theo câu trả lời mới.
 * @param sentFile    tệp trong câu trả lời mới (đoạn trích đã có chữ máy của máy chủ)
 * @param storedFile  tệp ở máy chủ (đã lưu, hoặc vừa nhận từ tệp tạm)
 * @returns           FileRef; không có đoạn trích thì bỏ trường cites
 */
function storedFileRef(sentFile: FileRef, storedFile: FileRef): FileRef {
  const { cites: _oldCites, ...fileInfo } = storedFile;
  return sentFile.cites?.length ? { ...fileInfo, cites: sentFile.cites } : fileInfo;
}

/**
 * Câu trả lời đem lưu: chỉ lấy câu trả lời của câu hỏi có trong loại đơn, đè lên câu trả lời cũ
 * (câu trả lời cũ của câu hỏi không còn trong loại đơn vẫn giữ). Tệp đã lưu giữ nguyên;
 * tệp mới được thay bằng FileRef đã lưu (id, tên, dung lượng ở máy chủ); đoạn trích lấy theo câu trả lời mới.
 * @param sections    các phần của loại đơn lúc nộp
 * @param answers     câu trả lời đã kiểm tra, đã lấy lại chữ máy (withMachineTexts); tệp mới mang id tạm
 * @param oldAnswers  câu trả lời đang lưu ({} khi nộp đơn mới)
 * @param savedFiles  FileRef của tệp mới theo id tạm
 * @returns           câu trả lời mới
 */
export function mergeAnswers(
  sections: readonly FormSection[],
  answers: FormAnswers,
  oldAnswers: FormAnswers,
  savedFiles: ReadonlyMap<string, FileRef>,
): FormAnswers {
  const keptFiles = new Map(fileRefsIn(sections, oldAnswers).map((file) => [file.id, file]));
  const storedAnswers: FormAnswers = { ...oldAnswers };
  for (const question of sections.flatMap((section) => section.questions).filter(isAnswerable)) {
    const answer = answers[question.id];
    if (answer === undefined) continue;
    storedAnswers[question.id] =
      question.type === 'file' && Array.isArray(answer)
        ? (answer as FileRef[]).map((file) => storedFileRef(file, keptFiles.get(file.id) ?? savedFiles.get(file.id)!))
        : answer;
  }
  return storedAnswers;
}
