/* Tệp người nộp đơn vừa chọn, chưa tải lên máy chủ.
   Câu trả lời của câu hỏi tải tệp chỉ lưu FileRef (id, tên, dung lượng); nội dung tệp giữ ở đây theo id,
   để lúc bấm Gửi đơn / Lưu thay đổi tải lên chỗ tạm (tempUploads) rồi gửi kèm mã tệp tạm, hoặc để xem lại tệp trước khi gửi. Tải lại trang thì mất. */
import { ANSWER_MESSAGES, type FileRef, type FormAnswers, type FormSection } from '@ulaw/shared';
import { sendWithUploads } from '../uploads/tempUploads';

/** Tiền tố id của tệp chưa tải lên, để phân biệt với tệp đã có ở máy chủ. */
export const LOCAL_FILE_ID_PREFIX = 'local-';

const localFiles = new Map<string, File>();

/**
 * Giữ một tệp vừa chọn.
 * @param file  tệp người dùng chọn hoặc kéo thả vào
 * @returns     FileRef có id dạng 'local-…', dùng làm câu trả lời
 */
export function keepLocalFile(file: File): FileRef {
  const id = `${LOCAL_FILE_ID_PREFIX}${crypto.randomUUID()}`;
  localFiles.set(id, file);
  return { id, name: file.name, sizeBytes: file.size };
}

/**
 * Lấy lại nội dung một tệp vừa chọn.
 * @param fileId  id trong FileRef
 * @returns       tệp; không có (tệp đã ở máy chủ, hoặc đã tải lại trang) thì undefined
 */
export function readLocalFile(fileId: string): File | undefined {
  return localFiles.get(fileId);
}

/**
 * Các tệp vừa chọn (id 'local-…') trong câu trả lời. Tệp đã ở máy chủ (sửa đơn) thì bỏ qua.
 * @param sections  các phần của loại đơn
 * @param answers   câu trả lời trên trang
 * @returns         FileRef của các tệp vừa chọn
 */
function localFileRefs(sections: readonly FormSection[], answers: FormAnswers): FileRef[] {
  return sections
    .flatMap((section) => section.questions)
    .filter((question) => question.type === 'file')
    .flatMap((question) => (Array.isArray(answers[question.id]) ? (answers[question.id] as FileRef[]) : []))
    .filter((file) => file.id.startsWith(LOCAL_FILE_ID_PREFIX));
}

/**
 * Nội dung các tệp vừa chọn còn trong trình duyệt, để tải lên chỗ tạm lúc bấm gửi hoặc bỏ khi Hoàn tác.
 * @param sections  các phần của loại đơn
 * @param answers   câu trả lời trên trang
 * @returns         các tệp; tệp không còn (đã tải lại trang) thì bỏ qua, lúc gửi sẽ báo lỗi
 */
export function localFilesIn(sections: readonly FormSection[], answers: FormAnswers): File[] {
  return localFileRefs(sections, answers).flatMap((file) => readLocalFile(file.id) ?? []);
}

/**
 * Gửi đơn kèm tệp vừa chọn: đợi các tệp tải lên chỗ tạm xong (tempUploads) rồi gửi nội dung kèm mã tệp tạm theo id tạm.
 * @param sections  các phần của loại đơn
 * @param answers   câu trả lời trên trang
 * @param send      gửi nội dung, nhận mã tệp tạm theo id tạm (uploadIds của body)
 * @returns         giá trị send trả về
 * @throws          tệp vừa chọn mà không còn trong trình duyệt (vd đã tải lại trang): không gửi gì · lỗi tải lên · lỗi của send
 */
export async function sendWithLocalFiles<Result>(
  sections: readonly FormSection[],
  answers: FormAnswers,
  send: (uploadIds: Record<string, string>) => Promise<Result>,
): Promise<Result> {
  // Mọi tệp vừa chọn phải còn trong trình duyệt
  const refs = localFileRefs(sections, answers);
  const files = refs.map((file) => {
    const content = readLocalFile(file.id);
    if (!content) throw new Error(ANSWER_MESSAGES.fileMissing(file.name));
    return content;
  });

  // Tải xong rồi gửi, mã tệp tạm theo id tạm
  return sendWithUploads(files, (ids) => send(Object.fromEntries(refs.map((file, index) => [file.id, ids[index]!]))));
}
