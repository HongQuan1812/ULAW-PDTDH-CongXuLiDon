/* Các tệp đang có trong lá đơn (mọi câu Tải tệp, mọi khối Minh chứng), để câu này lấy lại tệp đã tải ở câu khác mà không phải tải lần nữa. */
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { acceptedExtensions, acceptedExtensionsText, fileExtension, needsEvidence, usedChecks, type FileRef, type FileRules, type FormSection } from '@ulaw/shared';
import type { FormContent } from './formAnswers';
import type { UploadedFile } from './localFiles';

/** Một tệp đang có trong đơn. */
export interface FormFile extends UploadedFile {
  /** Đã đo chất lượng chữ: có câu phải trích đang dùng tệp này */
  measured: boolean;
}

/**
 * Gom tệp của mọi câu, tệp dùng ở nhiều câu chỉ tính một lần.
 * @param sections  các phần của loại đơn
 * @param content   câu trả lời, minh chứng trên trang
 * @returns         các tệp, theo thứ tự câu hỏi
 */
export function formFilesOf(sections: readonly FormSection[], { answers, evidence }: FormContent): FormFile[] {
  const filesById = new Map<string, FormFile>();
  for (const question of sections.flatMap((section) => section.questions)) {
    // Tệp của câu, và câu này có phải trích không
    const answer = answers[question.id];
    const [files, needsCites]: [readonly UploadedFile[], boolean] =
      question.type === 'file'
        ? [Array.isArray(answer) ? (answer as FileRef[]) : [], usedChecks(question).length > 0]
        : needsEvidence(question)
          ? [evidence[question.id] ?? [], question.evidence.hasKeys]
          : [[], false];

    for (const { id, name, sizeBytes } of files) {
      filesById.set(id, { id, name, sizeBytes, measured: needsCites || Boolean(filesById.get(id)?.measured) });
    }
  }
  return [...filesById.values()];
}

/**
 * Vì sao câu đang làm không lấy được tệp này.
 * @param file      tệp đang có trong đơn
 * @param rules     luật nhận tệp của câu đang làm
 * @param ownFiles  các tệp câu đang làm có rồi
 * @returns         lí do, để ghi dưới tệp; lấy được: ''
 */
export function whyNotReusable(file: FormFile, rules: FileRules, ownFiles: readonly Pick<UploadedFile, 'id' | 'name'>[]): string {
  if (ownFiles.some(({ id }) => id === file.id)) return 'Đang dùng';
  if (!acceptedExtensions(rules).includes(fileExtension(file.name))) return `Chỉ nhận ${acceptedExtensionsText(rules)}`;
  if (file.sizeBytes > rules.maxMB * 1024 * 1024) return `Quá ${rules.maxMB} MB`;
  if (ownFiles.some(({ name }) => name === file.name)) return 'Trùng tên tệp đang dùng';
  return '';
}

const FormFilesContext = createContext<readonly FormFile[]>([]);

/**
 * Đưa các tệp của lá đơn xuống mọi chỗ tải tệp.
 * @param sections  các phần của loại đơn
 * @param content   câu trả lời, minh chứng trên trang
 * @param children  nội dung đơn
 * @returns         nơi cung cấp
 */
export function FormFilesProvider({ sections, content: { answers, evidence }, children }: { sections: readonly FormSection[]; content: FormContent; children: ReactNode }) {
  const files = useMemo(() => formFilesOf(sections, { answers, evidence }), [sections, answers, evidence]);
  return <FormFilesContext value={files}>{children}</FormFilesContext>;
}

/** @returns  các tệp đang có trong lá đơn */
export const useFormFiles = () => useContext(FormFilesContext);
