/* Tệp người nộp đơn vừa chọn, chưa thuộc đơn nào ở máy chủ.
   Câu trả lời của câu hỏi tải tệp, minh chứng chỉ lưu id, tên, dung lượng; nội dung tệp giữ ở đây theo id,
   để tải lên chỗ tạm ngay lúc chọn (tempUploads), tải lại khi tệp tạm hết hạn, và xem lại tệp trước khi gửi. Tải lại trang thì mất. */
import { ANSWER_MESSAGES, type FileRef, type FormSection } from '@ulaw/shared';
import { sendWithUploads } from '../uploads/tempUploads';
import type { FormContent } from './formAnswers';

/** Một tệp trên trang, chưa kể đoạn trích. */
export type UploadedFile = Pick<FileRef, 'id' | 'name' | 'sizeBytes'>;

/** Tiền tố id của tệp vừa chọn, để phân biệt với tệp đã có ở máy chủ. */
export const LOCAL_FILE_ID_PREFIX = 'local-';

const localFiles = new Map<string, File>();

/**
 * Giữ một tệp vừa chọn.
 * @param file  tệp người dùng chọn hoặc kéo thả vào
 * @returns     tệp có id dạng 'local-…', dùng làm câu trả lời, minh chứng
 */
export function keepLocalFile(file: File): UploadedFile {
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
 * Các tệp vừa chọn (id 'local-…') trong câu trả lời, minh chứng. Tệp đã ở máy chủ (sửa đơn) thì bỏ qua.
 * @param sections  các phần của loại đơn
 * @param content   câu trả lời, minh chứng trên trang
 * @returns         các tệp vừa chọn; tệp dùng ở nhiều câu chỉ tính một lần
 */
function localFileRefs(sections: readonly FormSection[], { answers, evidence }: FormContent): UploadedFile[] {
  const answerFiles = sections
    .flatMap((section) => section.questions)
    .filter((question) => question.type === 'file')
    .flatMap((question) => (Array.isArray(answers[question.id]) ? (answers[question.id] as FileRef[]) : []));
  const refs = [...answerFiles, ...Object.values(evidence).flat()].filter((file) => file.id.startsWith(LOCAL_FILE_ID_PREFIX));
  return [...new Map(refs.map((file) => [file.id, file])).values()];
}

/**
 * Nội dung các tệp vừa chọn còn trong trình duyệt, để tải lên chỗ tạm.
 * @param sections  các phần của loại đơn
 * @param content   câu trả lời, minh chứng trên trang
 * @returns         các tệp; tệp không còn (đã tải lại trang) thì bỏ qua, lúc gửi sẽ báo lỗi
 */
export function localFilesIn(sections: readonly FormSection[], content: FormContent): File[] {
  return localFileRefs(sections, content).flatMap((file) => readLocalFile(file.id) ?? []);
}

/**
 * Gửi đơn kèm tệp vừa chọn: đợi các tệp tải lên chỗ tạm xong (tempUploads) rồi gửi nội dung kèm mã tệp tạm theo id tạm.
 * @param sections  các phần của loại đơn
 * @param content   câu trả lời, minh chứng trên trang
 * @param send      gửi nội dung, nhận mã tệp tạm theo id tạm (uploadIds của body)
 * @returns         giá trị send trả về
 * @throws          tệp vừa chọn mà không còn trong trình duyệt (vd đã tải lại trang): không gửi gì · lỗi tải lên · lỗi của send
 */
export async function sendWithLocalFiles<Result>(
  sections: readonly FormSection[],
  content: FormContent,
  send: (uploadIds: Record<string, string>) => Promise<Result>,
): Promise<Result> {
  // Mọi tệp vừa chọn phải còn trong trình duyệt
  const refs = localFileRefs(sections, content);
  const files = refs.map((file) => {
    const localFile = readLocalFile(file.id);
    if (!localFile) throw new Error(ANSWER_MESSAGES.fileMissing(file.name));
    return localFile;
  });

  // Tải xong rồi gửi, mã tệp tạm theo id tạm
  return sendWithUploads(files, (ids) => send(Object.fromEntries(refs.map((file, index) => [file.id, ids[index]!]))));
}
