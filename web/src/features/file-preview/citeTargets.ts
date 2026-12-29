/* Các mục phải trích trên tệp, chung cho hai nơi: key của câu Tải tệp (người nộp ghi chữ), minh chứng của một câu trả lời (câu trả lời chính là chữ đó).
   Trình xem tệp và danh sách dưới ô tệp chỉ biết CiteTarget; chỗ lưu đoạn trích của từng nơi nằm ở đây. */
import {
  evidenceItems,
  evidenceKeyFrames,
  evidenceKeySlots,
  findCites,
  isCiteOf,
  matchEvidenceItem,
  matchFileCheck,
  suggestCheckTexts,
  usedChecks,
  type AnswerValue,
  type EvidenceApplicant,
  type EvidenceCite,
  type EvidenceFile,
  type EvidenceItem,
  type EvidenceMatch,
  type FileCheck,
  type FileCite,
  type FileRef,
  type MachineCell,
  type Question,
  type QuestionOf,
} from '@ulaw/shared';
import { formatDate } from '../../lib/format';
import type { CitePlace } from './citePick';

/** Chữ ở chỗ trích. */
export interface CiteRead {
  machineText: string;
  /** Các box máy đọc trong khung; bôi đen: không có */
  cells?: MachineCell[];
  /** Chữ người nộp ghi, mỗi key trong khung một chữ; mục không cần ghi: [] */
  typedTexts: string[];
}

/** Đoạn trích của một mục và chỗ trích. */
export interface PlacedCite extends CiteRead {
  /** Tệp chứa đoạn trích, theo thứ tự các tệp */
  fileIndex: number;
  place: CitePlace;
}

/** Một mục phải trích. */
export interface CiteTarget {
  id: string;
  /** vd 'Số CCCD', 'Dòng 2 · Môn học + Điểm' */
  label: string;
  /** Các giá trị phải có trong khung, để người nộp biết cần chỉ chỗ nào; câu Tải tệp: khung nhiều key thì tên các key (text ''), một key thì [] */
  parts: { name: string; text: string }[];
  /** Đoạn đã trích; chưa trích: null */
  found: PlacedCite | null;
  /** Người nộp phải ghi chữ: tên từng key, hàm lấy chữ điền sẵn cho từng key; mục không cần ghi chữ: null */
  typing: { names: string[]; suggest: (read: Pick<CiteRead, 'machineText' | 'cells'>) => string[] } | null;
  /** Kết quả so theo thứ tự các key trong khung */
  matchesOf: (read: CiteRead) => EvidenceMatch[];
}

/** Phần trích của trình xem: các mục, các tệp, ghi lại khi lưu / xoá đoạn trích. */
export interface CiteEditing {
  /** Tên danh sách, vd 'Thông tin cần xác minh' */
  title: string;
  targets: readonly CiteTarget[];
  /** các tệp, cùng thứ tự với dải tab của trình xem */
  files: readonly { id: string; name: string }[];
  /** lưu (cite) hoặc xoá (null) đoạn trích của một mục; không có: chỉ xem các đoạn đã trích */
  onCiteChange?: (targetId: string, cite: PlacedCite | null) => void;
}

/** Tệp có đoạn trích. */
type CitedFile<Cite> = { cites?: Cite[] };

/** Đổi đoạn trích đã lưu ra chỗ trích. */
const placeOf = (cite: FileCite | EvidenceCite): CitePlace =>
  cite.kind === 'box'
    ? { kind: 'box', page: cite.page, box: cite.box, turn: cite.turn }
    : { kind: 'text', page: cite.page, quote: cite.quote, occurrence: cite.occurrence };

/**
 * Các tệp sau khi bỏ đoạn trích cũ của một mục, rồi (nếu có) thêm các đoạn mới vào một tệp.
 * @param files  các tệp
 * @param isOld  đoạn trích này có phải của mục đang ghi không
 * @param added  các đoạn mới và tệp nhận; chỉ xoá: null
 * @returns      các tệp mới; tệp hết đoạn trích thì bỏ trường cites
 */
function replaceCites<Cite, File extends CitedFile<Cite>>(files: readonly File[], isOld: (cite: Cite) => boolean, added: { fileIndex: number; cites: Cite[] } | null): File[] {
  return files.map((file, fileIndex) => {
    const cites = (file.cites ?? []).filter((cite) => !isOld(cite));
    if (added?.fileIndex === fileIndex) cites.push(...added.cites);
    const { cites: _oldCites, ...fileInfo } = file;
    return (cites.length ? { ...fileInfo, cites } : fileInfo) as File;
  });
}

/** Phần máy đọc của đoạn trích đem lưu. */
const machineOf = ({ machineText, cells }: CiteRead) => ({ machineText, ...(cells && { cells }) });

/**
 * Phần trích của câu Tải tệp: mỗi khung một mục (key gom chung thì chung một khung), ở tệp nào cũng được.
 * Lưu mỗi key một đoạn trích, các key chung khung thì cùng một chỗ.
 * @param question       câu Tải tệp
 * @param files          các tệp của câu trả lời
 * @param onFilesChange  ghi lại các tệp; chỉ xem: undefined
 * @returns              phần trích; câu không có key: không có mục nào
 */
export function fileCheckCiting(question: QuestionOf<'file'>, files: readonly FileRef[], onFilesChange?: (files: FileRef[]) => void): CiteEditing {
  const checkById = new Map(usedChecks(question).map((check) => [check.id, check]));
  const frames = evidenceKeyFrames(evidenceKeySlots(question)).map((frame) => frame.map(({ id }) => checkById.get(id)!));
  const idOf = (checks: readonly FileCheck[]) => checks.map(({ id }) => id).join('+');

  return {
    title: 'Thông tin cần xác minh',
    files,
    targets: frames.map((checks) => {
      const found = findCites(files, checks.map(({ id }) => id));
      const [first] = found?.cites ?? [];
      return {
        id: idOf(checks),
        label: checks.map(({ label }) => label).join(' + '),
        parts: checks.length > 1 ? checks.map(({ label }) => ({ name: label, text: '' })) : [],
        found: found && first ? { fileIndex: found.fileIndex, place: placeOf(first), machineText: first.machineText, cells: first.cells, typedTexts: found.cites.map(({ typedText }) => typedText) } : null,
        typing: { names: checks.map(({ label }) => label), suggest: (read) => suggestCheckTexts(checks, read) },
        matchesOf: (read) => checks.map((check, index) => matchFileCheck(check, { ...read, typedText: read.typedTexts[index] ?? '' })),
      };
    }),
    onCiteChange:
      onFilesChange &&
      ((targetId, cite) => {
        const checks = frames.find((frame) => idOf(frame) === targetId);
        if (!checks) return;
        const added = cite && {
          fileIndex: cite.fileIndex,
          cites: checks.map(({ id }, index): FileCite => ({ checkId: id, typedText: cite.typedTexts[index] ?? '', ...machineOf(cite), ...cite.place })),
        };
        onFilesChange(replaceCites<FileCite, FileRef>(files, (oldCite) => checks.some(({ id }) => id === oldCite.checkId), added));
      }),
  };
}

/**
 * Phần trích minh chứng của một câu hỏi: các mục trích một lần (vd họ tên) trước, rồi các mục của câu trả lời; mục nào cũng trích một lần, ở tệp nào cũng được.
 * @param question       câu hỏi
 * @param answer         câu trả lời
 * @param files          các tệp minh chứng
 * @param applicant      hồ sơ của đơn, để so định danh
 * @param onFilesChange  ghi lại các tệp; chỉ xem: undefined
 * @returns              phần trích; minh chứng không key, câu chưa trả lời mà không cần định danh: không có mục nào
 */
export function evidenceCiting(
  question: Question,
  answer: AnswerValue | undefined,
  files: readonly EvidenceFile[],
  applicant: EvidenceApplicant,
  onFilesChange?: (files: EvidenceFile[]) => void,
): CiteEditing {
  const items = evidenceItems(question, answer, applicant);
  const idOf = (item: EvidenceItem) => item.parts.map((part) => part.key).join('+');

  return {
    title: 'Minh chứng cần trích',
    files,
    targets: items.map((item) => {
      const found = files.flatMap((file, fileIndex) => (file.cites ?? []).filter((cite) => isCiteOf(cite, item)).map((cite) => ({ fileIndex, cite })))[0];
      return {
        id: idOf(item),
        label: item.label,
        parts: item.parts.map((part) => ({ name: part.label, text: part.kind === 'date' && part.value ? formatDate(part.value) : part.value })),
        found: found ? { fileIndex: found.fileIndex, place: placeOf(found.cite), machineText: found.cite.machineText, cells: found.cite.cells, typedTexts: [] } : null,
        typing: null,
        matchesOf: (read) => matchEvidenceItem(item.parts, read),
      };
    }),
    onCiteChange:
      onFilesChange &&
      ((targetId, cite) => {
        const item = items.find((candidate) => idOf(candidate) === targetId);
        if (!item) return;
        onFilesChange(
          replaceCites<EvidenceCite, EvidenceFile>(files, (oldCite) => isCiteOf(oldCite, item), cite && { fileIndex: cite.fileIndex, cites: [{ keys: item.parts.map((part) => part.key), ...machineOf(cite), ...cite.place }] }),
        );
      }),
  };
}
