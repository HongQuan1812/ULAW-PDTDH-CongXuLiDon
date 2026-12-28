/* Trích đoạn minh chứng trong trình xem tệp (nộp đơn, sửa đơn): chọn thông tin cần xác minh, chỉ chỗ trên tệp, máy điền sẵn chữ, người nộp sửa rồi lưu.
   Lúc xem đơn (không có onFilesChange) thì chỉ xem: chọn thông tin để tới chỗ đã trích, không trích, không sửa.
   Mỗi thông tin đúng một đoạn trích, ở tệp nào của câu trả lời cũng được: lưu ở tệp này thì bỏ đoạn cũ ở tệp khác.
   Trạng thái nằm ngoài phần xem một tệp (chuyển tab tệp thì phần đó dựng lại), nên chọn thông tin rồi sang tệp khác vẫn còn. */
import { useRef, useState } from 'react';
import { CITE_EXTENSIONS, fileExtension, findCite, previewKindOf, type FileCheck, type FileCite, type FileRef } from '@ulaw/shared';
import { ApiError } from '../../api/client';
import { readFileRegion } from '../form-renderer/regionReading';
import { hueOf, type CiteHits } from './citeHits';
import type { CitePick, CitePlace, PickProps } from './citePick';

/** Phần trích của trình xem: thông tin cần xác minh, các tệp của câu trả lời, ghi lại khi lưu / xoá đoạn trích. */
export interface CiteEditing {
  checks: readonly FileCheck[];
  /** các tệp của câu trả lời, cùng thứ tự với dải tab của trình xem */
  files: readonly FileRef[];
  /** lưu / xoá đoạn trích: các tệp kèm đoạn trích mới; không có: chỉ xem các đoạn đã trích */
  onFilesChange?: (files: FileRef[]) => void;
  /** mở trình xem ở thông tin này; không có: thông tin đầu tiên chưa trích (chỉ xem: không chọn thông tin nào) */
  startCheckId?: string;
}

/** Đoạn đang trích, chưa lưu. */
interface CiteDraft {
  fileIndex: number;
  place: CitePlace;
  /** chữ máy lấy được (bôi đen: chính đoạn đó; khung: máy chủ đọc) */
  machineText: string;
  /** chữ người nộp ghi, điền sẵn bằng chữ máy */
  typedText: string;
  /** đang đợi máy chủ đọc chữ trong khung */
  reading: boolean;
}

/** Khóa localStorage: lúc xem đơn, phần Đoạn trích đang ẩn (nhớ trên máy này). */
const PANEL_HIDDEN_KEY = 'citePanel.hidden';

/**
 * Đọc lựa chọn ẩn phần Đoạn trích đã nhớ; trình duyệt chặn localStorage thì coi như chưa ẩn.
 * @returns  true: lần trước đã ẩn
 */
function readPanelHidden(): boolean {
  try {
    return localStorage.getItem(PANEL_HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Nhớ lựa chọn ẩn / hiện phần Đoạn trích; trình duyệt chặn localStorage thì bỏ qua.
 * @param hidden  true: đã ẩn
 */
function savePanelHidden(hidden: boolean): void {
  try {
    localStorage.setItem(PANEL_HIDDEN_KEY, hidden ? '1' : '0');
  } catch {
    // không nhớ được thì chỉ có hiệu lực trong lần mở này
  }
}

/** Tệp đang mở trong trình xem. */
export interface OpenCiteFile {
  index: number;
  name: string;
}

/**
 * Tệp có trích được không: ảnh JPG / PNG, PDF, Word .docx (.doc cũ không xem được).
 * @param fileName  tên tệp
 * @returns         true: trích được
 */
export function canCiteFile(fileName: string): boolean {
  return (CITE_EXTENSIONS as readonly string[]).includes(fileExtension(fileName)) && previewKindOf(fileName) !== 'none';
}

/**
 * Đổi đoạn trích đã lưu ra chỗ trích.
 * @param cite  đoạn trích
 * @returns     chỗ trích
 */
const placeOf = (cite: FileCite): CitePlace =>
  cite.kind === 'box'
    ? { kind: 'box', page: cite.page, box: cite.box, turn: cite.turn }
    : { kind: 'text', page: cite.page, quote: cite.quote, occurrence: cite.occurrence };

/**
 * Bản nháp từ đoạn trích đã lưu (bấm vào thông tin đã trích).
 * @param files    các tệp
 * @param checkId  thông tin
 * @returns        bản nháp; chưa trích: null
 */
function draftOf(files: readonly FileRef[], checkId: string): CiteDraft | null {
  const found = findCite(files, checkId);
  return found && { fileIndex: found.fileIndex, place: placeOf(found.cite), machineText: found.cite.machineText, typedText: found.cite.typedText, reading: false };
}

/**
 * @param editing       phần trích; không trích (chỉ xem): undefined
 * @param onSelectFile  chuyển trình xem sang tệp thứ index (mở đoạn trích ở tệp khác)
 * @returns             thông tin đang trích, bản nháp, các thao tác; tô và chọn trên tệp đang mở (hitsFor, pickFor)
 */
export function useCiteEditor(editing: CiteEditing | undefined, onSelectFile: (index: number) => void) {
  const checks = editing?.checks ?? [];
  const files = editing?.files ?? [];
  const readOnly = !editing?.onFilesChange;

  // Thông tin đang trích: mở theo startCheckId, không có thì thông tin đầu tiên chưa trích
  const [activeId, setActiveId] = useState<string | null>(() => {
    if (!editing) return null;
    if (editing.startCheckId || readOnly) return editing.startCheckId ?? null;
    return checks.find((check) => !findCite(files, check.id))?.id ?? null;
  });
  const [draft, setDraft] = useState<CiteDraft | null>(() => (activeId ? draftOf(files, activeId) : null));
  const [error, setError] = useState('');
  // Số lần bấm chọn thông tin, để bấm lại thì trình xem cuộn lại tới chỗ trích
  const [chooseTurn, setChooseTurn] = useState(0);
  // Lần đọc khung mới nhất: kết quả của lần cũ hơn thì bỏ
  const readTokenRef = useRef(0);
  // Hiện bảng và khung tô: đang trích thì mở tệp luôn hiện (bắt buộc trích); chỉ xem thì theo lần trước, mở từ một thông tin thì luôn hiện
  const [panelOpen, setPanelOpen] = useState(() => !readOnly || !!editing?.startCheckId || !readPanelHidden());
  const citedCount = checks.filter((check) => findCite(files, check.id)).length;

  /** Ẩn / hiện bảng và khung tô; phần đang trích dở giữ nguyên. Chỉ xem thì nhớ lựa chọn trên máy này. */
  const togglePanel = () => {
    setPanelOpen(!panelOpen);
    if (readOnly) savePanelHidden(panelOpen);
  };

  /**
   * Chọn thông tin để trích; đã trích thì mở lại đoạn đó (sang đúng tệp). Bấm lại thông tin đang chọn thì thu lại (chỉ xem: tới lại chỗ trích).
   * @param checkId  thông tin
   */
  const choose = (checkId: string) => {
    readTokenRef.current++;
    setError('');
    setChooseTurn((turn) => turn + 1);
    if (checkId === activeId && !readOnly) {
      setActiveId(null);
      setDraft(null);
      return;
    }
    const saved = draftOf(files, checkId);
    setActiveId(checkId);
    setDraft(saved);
    if (saved) onSelectFile(saved.fileIndex);
  };

  /**
   * Nhận chỗ vừa chọn trên tệp đang mở: bôi đen thì chữ máy là đoạn đó; khung thì nhờ máy chủ đọc.
   * @param pick   chỗ chọn; chọn không được: null
   * @param file   tệp đang mở
   * @param pickError  lí do chọn không được
   */
  const pick = (pick: CitePick | null, file: OpenCiteFile, pickError?: string) => {
    setError(pickError ?? '');
    if (!pick) return;
    const token = ++readTokenRef.current;
    const openFile = files[file.index];
    const needsReading = pick.place.kind === 'box' && !!openFile;
    setDraft({ fileIndex: file.index, place: pick.place, machineText: pick.text, typedText: pick.text, reading: needsReading });
    if (pick.place.kind !== 'box' || !openFile) return;

    // Đọc chữ trong khung; người nộp đã gõ trong lúc chờ thì giữ chữ họ gõ
    const { page, box, turn } = pick.place;
    readFileRegion(openFile, { page, box, turn })
      .then((text) => {
        if (token !== readTokenRef.current) return;
        setDraft((current) => current && { ...current, machineText: text, typedText: current.typedText || text, reading: false });
      })
      .catch((readError: unknown) => {
        if (token !== readTokenRef.current) return;
        setDraft((current) => current && { ...current, reading: false });
        setError(readError instanceof ApiError ? readError.message : 'Chưa đọc được chữ trong khung. Hãy ghi chữ bạn thấy.');
      });
  };

  /**
   * Ghi chữ người nộp.
   * @param typedText  chữ mới
   */
  const setTypedText = (typedText: string) => setDraft((current) => current && { ...current, typedText });

  /**
   * Các tệp sau khi bỏ đoạn trích của một thông tin ở mọi tệp, rồi (nếu có) thêm đoạn mới vào một tệp.
   * @param checkId  thông tin
   * @param added    đoạn mới và tệp nhận; chỉ xoá: undefined
   * @returns        các tệp mới
   */
  const filesWith = (checkId: string, added?: { fileIndex: number; cite: FileCite }): FileRef[] =>
    files.map((file, index) => {
      const cites = (file.cites ?? []).filter((cite) => cite.checkId !== checkId);
      if (added?.fileIndex === index) cites.push(added.cite);
      const nextFile: FileRef = { ...file, cites };
      if (!cites.length) delete nextFile.cites;
      return nextFile;
    });

  /** Lưu bản nháp, rồi chuyển sang thông tin tiếp theo chưa trích (hết thì thu lại). */
  const save = () => {
    if (!editing?.onFilesChange || !activeId || !draft || draft.reading || !draft.typedText.trim()) return;
    const texts = { checkId: activeId, machineText: draft.machineText, typedText: draft.typedText.trim() };
    const cite: FileCite = draft.place.kind === 'box' ? { ...texts, ...draft.place } : { ...texts, ...draft.place };
    const nextFiles = filesWith(activeId, { fileIndex: draft.fileIndex, cite });
    editing.onFilesChange(nextFiles);
    // Bỏ vùng bôi đen của trình duyệt để thấy màu tô của đoạn vừa lưu
    window.getSelection()?.removeAllRanges();
    const nextId = checks.find((check) => check.id !== activeId && !findCite(nextFiles, check.id))?.id ?? null;
    setActiveId(nextId);
    setDraft(null);
    setError('');
  };

  /** Bỏ thay đổi: về đoạn đã lưu (chưa lưu: chưa chọn chỗ). */
  const revert = () => {
    readTokenRef.current++;
    setError('');
    setDraft(activeId ? draftOf(files, activeId) : null);
  };

  /** Xoá đoạn trích đã lưu của thông tin đang chọn. */
  const remove = () => {
    if (!editing?.onFilesChange || !activeId) return;
    readTokenRef.current++;
    editing.onFilesChange(filesWith(activeId));
    setDraft(null);
    setError('');
  };

  /**
   * Khung tô trên tệp đang mở: đoạn đã lưu của các thông tin khác; đoạn đang trích (bôi đen) tô đậm. Chỉ xem: mọi đoạn đã lưu, đoạn đang chọn tô đậm.
   * @param fileIndex  tệp đang mở
   * @returns          khung tô (đang ẩn phần Đoạn trích: không có khung nào); không trích: undefined
   */
  const hitsFor = (fileIndex: number): CiteHits | undefined => {
    if (!editing) return undefined;
    if (!panelOpen) return { hits: [], currentId: null };
    const hits = checks.flatMap((check, index) => {
      const [fill, line] = hueOf(index);
      if (check.id === activeId && !readOnly) {
        return draft && draft.fileIndex === fileIndex && draft.place.kind === 'text' ? [{ id: check.id, place: draft.place, fill, line }] : [];
      }
      const cite = files[fileIndex]?.cites?.find((candidate) => candidate.checkId === check.id);
      return cite ? [{ id: check.id, place: placeOf(cite), fill, line }] : [];
    });
    return { hits, currentId: activeId };
  };

  /**
   * Chế độ chọn trên tệp đang mở: đang hiện phần Đoạn trích, có thông tin đang trích và tệp trích được.
   * @param file  tệp đang mở
   * @returns     chỗ đang chọn, báo chỗ mới; không chọn được: undefined
   */
  const pickFor = (file: OpenCiteFile): PickProps | undefined => {
    if (readOnly || !panelOpen || !activeId || !canCiteFile(file.name)) return undefined;
    return { picked: draft && draft.fileIndex === file.index ? draft.place : null, onPick: (picked, pickError) => pick(picked, file, pickError) };
  };

  return { enabled: !!editing, readOnly, panelOpen, togglePanel, citedCount, chooseTurn, checks, files, activeId, draft, error, choose, setTypedText, save, revert, remove, hitsFor, pickFor };
}

export type CiteEditor = ReturnType<typeof useCiteEditor>;
