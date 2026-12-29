/* Ô trả lời tải tệp: chỗ tải tệp (FileUploads); câu có key cần trích thì kèm phần trích, đoạn trích lưu trong FileRef.cites. */
import { usedChecks, type FileRef } from '@ulaw/shared';
import { fileCheckCiting } from '../file-preview/citeTargets';
import type { AnswerProps } from './answerProps';
import { FileUploads } from './FileUploads';

/**
 * Đọc câu trả lời thành danh sách tệp.
 * @param answerValue  câu trả lời đã lưu
 * @returns            các tệp; câu trả lời không phải danh sách tệp thì []
 */
function readFiles(answerValue: unknown): FileRef[] {
  if (!Array.isArray(answerValue)) return [];
  return answerValue.filter(
    (file): file is FileRef => typeof file === 'object' && file !== null && 'id' in file && 'name' in file,
  );
}

/**
 * Câu tải tệp. Câu trả lời lưu: các tệp (FileRef).
 * @returns  chỗ tải tệp, các mục cần trích
 */
export function FileAnswer({ question, answerValue, onAnswerChange, readOnly, ...labelling }: AnswerProps<'file'>) {
  const files = readFiles(answerValue);
  const hasKeys = usedChecks(question).length > 0;
  return (
    <FileUploads<FileRef>
      rules={question}
      needsCites={hasKeys}
      files={files}
      onFilesChange={onAnswerChange}
      citing={hasKeys ? fileCheckCiting(question, files, readOnly ? undefined : onAnswerChange) : undefined}
      readOnly={readOnly}
      {...labelling}
    />
  );
}
