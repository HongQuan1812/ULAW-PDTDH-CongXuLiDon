/* Trích đoạn minh chứng trong trình xem tệp (nộp đơn, sửa đơn): chọn mục cần trích, chỉ chỗ trên tệp, máy đọc chữ, sửa ô Nhập tay nếu cần, rồi lưu.
   Lúc xem đơn (không có onCiteChange) thì chỉ xem: chọn mục để tới chỗ đã trích, không trích, không sửa.
   Mỗi mục đúng một đoạn trích, ở tệp nào cũng được (trừ mục chỉ thuộc một tệp): lưu ở tệp này thì bỏ đoạn cũ ở tệp khác.
   Trạng thái nằm ngoài phần xem một tệp (chuyển tab tệp thì phần đó dựng lại), nên chọn mục rồi sang tệp khác vẫn còn. */
import { useRef, useState } from 'react';
import { CITE_EXTENSIONS, fileExtension, previewKindOf, type AnswerValue, type EvidenceReading } from '@ulaw/shared';
import { ApiError } from '../../api/client';
import { readFileRegion } from '../form-renderer/regionReading';
import { hueOf, type CiteHits } from './citeHits';
import type { CitePick, PickProps } from './citePick';
import type { CiteEditing, CiteEdits, CiteTarget, PlacedCite } from './citeTargets';

/** Mục đang trích, chưa lưu; chữ của key phải nhập được điền sẵn bằng chữ máy. */
interface CiteDraft extends CiteEdits {
  /** Đoạn đã chỉ trên tệp; chưa chỉ: null */
  picked: Omit<PlacedCite, 'typedTexts'> | null;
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
 * Bản nháp lúc vừa bấm vào một mục: theo đoạn trích đã lưu.
 * @param target  mục; không chọn mục nào: undefined
 * @returns       bản nháp, chưa sửa gì
 */
function draftOf(target: CiteTarget | undefined): CiteDraft {
  if (!target?.found) return { picked: null, typedTexts: [], reading: false };
  const { typedTexts, ...picked } = target.found;
  return { picked, typedTexts, reading: false };
}

/**
 * @param editing       phần trích; không trích (chỉ xem tệp): undefined
 * @param startId       mở trình xem ở mục này; không có: mục đầu tiên chưa trích mà tệp đang mở trích được (chỉ xem: không chọn mục nào)
 * @param onSelectFile  chuyển trình xem sang tệp thứ index (mở đoạn trích ở tệp khác)
 * @returns             mục đang trích, bản nháp, các thao tác; tô và chọn trên tệp đang mở (hitsFor, pickFor)
 */
export function useCiteEditor(editing: CiteEditing | undefined, startId: string | undefined, onSelectFile: (index: number) => void) {
  const targets = editing?.targets ?? [];
  const files = editing?.files ?? [];
  const readOnly = !editing?.onCiteChange;
  const targetOf = (targetId: string | null) => targets.find((target) => target.id === targetId);

  // Mục đang trích
  const [activeId, setActiveId] = useState<string | null>(() => {
    if (startId || readOnly) return startId ?? null;
    return targets.find((target) => !target.found)?.id ?? null;
  });
  const [draft, setDraft] = useState<CiteDraft>(() => draftOf(targetOf(activeId)));
  const [error, setError] = useState('');
  // Số lần bấm chọn mục, để bấm lại thì trình xem cuộn lại tới chỗ trích
  const [chooseTurn, setChooseTurn] = useState(0);
  // Lần đọc khung mới nhất: kết quả của lần cũ hơn thì bỏ
  const readTokenRef = useRef(0);
  // Hiện bảng và khung tô: đang trích thì mở tệp luôn hiện (bắt buộc trích); chỉ xem thì theo lần trước, mở từ một mục thì luôn hiện
  const [panelOpen, setPanelOpen] = useState(() => !readOnly || !!startId || !readPanelHidden());
  const citedCount = targets.filter((target) => target.found).length;

  /** Ẩn / hiện bảng và khung tô; phần đang trích dở giữ nguyên. Chỉ xem thì nhớ lựa chọn trên máy này. */
  const togglePanel = () => {
    setPanelOpen(!panelOpen);
    if (readOnly) savePanelHidden(panelOpen);
  };

  /**
   * Chọn mục để trích; đã trích thì mở lại đoạn đó (sang đúng tệp). Bấm lại mục đang chọn thì thu lại (chỉ xem: tới lại chỗ trích).
   * @param targetId  mục
   */
  const choose = (targetId: string) => {
    readTokenRef.current++;
    setError('');
    setChooseTurn((turn) => turn + 1);
    if (targetId === activeId && !readOnly) {
      setActiveId(null);
      setDraft(draftOf(undefined));
      return;
    }
    const target = targetOf(targetId);
    setActiveId(targetId);
    setDraft(draftOf(target));
    if (target?.found) onSelectFile(target.found.fileIndex);
  };

  /**
   * Nhận chỗ vừa chọn trên tệp đang mở: bôi đen thì chữ máy là đoạn đó; khung thì nhờ máy chủ đọc.
   * @param pick       chỗ chọn; chọn không được: null
   * @param file       tệp đang mở
   * @param pickError  lí do chọn không được
   */
  const pick = (pick: CitePick | null, file: OpenCiteFile, pickError?: string) => {
    setError(pickError ?? '');
    if (!pick) return;
    const token = ++readTokenRef.current;
    const openFile = files[file.index];
    const target = targetOf(activeId);
    const needsReading = pick.place.kind === 'box' && !!openFile;
    const suggestedNow = target?.suggest?.({ machineText: pick.text }) ?? [];
    // Chỉ chỗ lần đầu thì giữ chữ người nộp đã gõ trước đó; trích lại thì điền theo chỗ mới. Câu trả lời đang sửa luôn giữ
    setDraft((current) => ({
      ...current,
      picked: { fileIndex: file.index, place: pick.place, machineText: pick.text },
      typedTexts: suggestedNow.map((text, index) => (current.picked ? text : current.typedTexts[index] || text)),
      reading: needsReading,
    }));
    if (pick.place.kind !== 'box' || !openFile) return;

    // Đọc chữ trong khung; người nộp đã gõ trong lúc chờ thì giữ chữ họ gõ
    const { page, box, turn } = pick.place;
    readFileRegion(openFile, { page, box, turn }, files)
      .then(({ text, cells }) => {
        if (token !== readTokenRef.current) return;
        const read = { machineText: text, cells };
        const suggested = target?.suggest?.(read) ?? [];
        setDraft((current) => ({ ...current, picked: current.picked && { ...current.picked, ...read }, typedTexts: suggested.map((text, index) => current.typedTexts[index] || text), reading: false }));
      })
      .catch((readError: unknown) => {
        if (token !== readTokenRef.current) return;
        setDraft((current) => ({ ...current, reading: false }));
        const nextStep = target?.suggest ? 'Hãy ghi chữ bạn thấy.' : 'Hãy kéo lại khung.';
        setError(readError instanceof ApiError ? readError.message : `Chưa đọc được chữ trong khung. ${nextStep}`);
      });
  };

  /**
   * Ghi chữ người nộp cho một key trong khung.
   * @param index      thứ tự key
   * @param typedText  chữ mới
   */
  const setTypedText = (index: number, typedText: string) =>
    setDraft((current) => {
      const typedTexts = [...current.typedTexts];
      typedTexts[index] = typedText;
      return { ...current, typedTexts: Array.from(typedTexts, (text) => text ?? '') };
    });

  /**
   * Sửa câu trả lời ngay trong trình xem; bấm Lưu mới ghi ra ngoài.
   * @param answer  cả câu trả lời mới
   */
  const setAnswer = (answer: AnswerValue) => setDraft((current) => ({ ...current, answer }));

  // Mục đang trích: các giá trị theo những gì đang sửa
  const draftParts = targetOf(activeId)?.partsWith(draft) ?? [];
  // Có gì để Bỏ: đã chỉ chỗ, hoặc đã sửa một ô Nhập tay
  const hasDraft = !!draft.picked || draft.answer !== undefined || draft.typedTexts.some((text) => text.trim());
  // Lưu được: đã chỉ chỗ, đã đọc xong, không ô Nhập tay nào trống
  const canSave = !!draft.picked && !draft.reading && draftParts.every(({ input, text }) => !input || text.trim());

  /** Kết quả so, chữ máy đọc của đoạn đang trích; chưa chỉ chỗ, đang đọc: null. */
  const draftReading: EvidenceReading | null = draft.picked && !draft.reading ? (targetOf(activeId)?.readingOf({ ...draft.picked, typedTexts: [...draft.typedTexts], answer: draft.answer }) ?? null) : null;

  /** Lưu bản nháp, rồi chuyển sang mục tiếp theo chưa trích (hết thì thu lại). */
  const save = () => {
    if (!editing?.onCiteChange || !activeId || !draft.picked || !canSave) return;
    editing.onCiteChange(activeId, { ...draft.picked, typedTexts: draft.typedTexts.map((text) => text.trim()) }, draft.answer);
    // Bỏ vùng bôi đen của trình duyệt để thấy màu tô của đoạn vừa lưu
    window.getSelection()?.removeAllRanges();
    const next = targets.find((target) => target.id !== activeId && !target.found);
    setActiveId(next?.id ?? null);
    setDraft(draftOf(next));
    setError('');
  };

  /** Bỏ thay đổi: về đoạn đã lưu (chưa lưu: chưa chọn chỗ). */
  const revert = () => {
    readTokenRef.current++;
    setError('');
    setDraft(draftOf(targetOf(activeId)));
  };

  /** Xoá đoạn trích đã lưu của mục đang chọn. */
  const remove = () => {
    if (!editing?.onCiteChange || !activeId) return;
    readTokenRef.current++;
    editing.onCiteChange(activeId, null);
    setDraft(draftOf(undefined));
    setError('');
  };

  /**
   * Khung tô trên tệp đang mở: đoạn đã lưu của các mục khác; đoạn đang trích (bôi đen) tô đậm. Chỉ xem: mọi đoạn đã lưu, đoạn đang chọn tô đậm.
   * @param fileIndex  tệp đang mở
   * @returns          khung tô (đang ẩn phần Đoạn trích: không có khung nào); không trích: undefined
   */
  const hitsFor = (fileIndex: number): CiteHits | undefined => {
    if (!editing) return undefined;
    if (!panelOpen) return { hits: [], currentId: null };
    const hits = targets.flatMap(({ id, found }, index) => {
      const [fill, line] = hueOf(index);
      if (id === activeId && !readOnly) {
        return draft.picked?.fileIndex === fileIndex && draft.picked.place.kind === 'text' ? [{ id, place: draft.picked.place, fill, line }] : [];
      }
      return found?.fileIndex === fileIndex ? [{ id, place: found.place, fill, line }] : [];
    });
    return { hits, currentId: activeId };
  };

  /**
   * Chế độ chọn trên tệp đang mở: đang hiện phần Đoạn trích, có mục đang trích, tệp trích được.
   * @param file  tệp đang mở
   * @returns     chỗ đang chọn, báo chỗ mới; không chọn được: undefined
   */
  const pickFor = (file: OpenCiteFile): PickProps | undefined => {
    const target = targetOf(activeId);
    if (readOnly || !panelOpen || !target || !canCiteFile(file.name)) return undefined;
    return { picked: draft.picked?.fileIndex === file.index ? draft.picked.place : null, onPick: (picked, pickError) => pick(picked, file, pickError) };
  };

  return {
    enabled: targets.length > 0,
    title: editing?.title ?? '',
    readOnly,
    panelOpen,
    togglePanel,
    citedCount,
    chooseTurn,
    targets,
    files,
    activeId,
    draft,
    draftParts,
    draftReading,
    hasDraft,
    error,
    canSave,
    choose,
    setTypedText,
    setAnswer,
    save,
    revert,
    remove,
    hitsFor,
    pickFor,
  };
}

export type CiteEditor = ReturnType<typeof useCiteEditor>;
