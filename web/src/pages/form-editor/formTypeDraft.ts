/* Bản đang soạn của một loại đơn và các phép sửa trên đó. Mọi hàm đều thuần: nhận bản cũ, trả bản mới, không sửa bản cũ. */
import {
  TITLE_LABEL,
  DEFAULT_IDENTITY_LABELS,
  EMPTY_RICH_TEXT_DOC,
  FORM_TYPE_PREFIX_MAX,
  PLACEHOLDER_QUESTION_TYPES,
  defaultEvidenceLabels,
  evidenceKeySlots,
  needsEvidence,
  normalizeCiteText,
  type AnswerableQuestion,
  type EvidenceExtraKey,
  type EvidenceKey,
  type EvidenceKeySlot,
  type EvidenceQuestion,
  type EvidenceSettings,
  type FileCheck,
  type FormSection,
  type KeyedQuestion,
  type FormTypeStatus,
  type FormTypeVersion,
  type OptionLimits,
  type Question,
  type QuestionOf,
  type QuestionType,
  type TableColumn,
} from '@ulaw/shared';

/** Phần thông tin chung và nội dung của loại đơn mà trình soạn sửa được. */
export interface FormTypeDraft {
  name: string;
  prefix: string;
  /** Mô tả ngắn; '' = không có */
  description: string;
  status: FormTypeStatus;
  sections: FormSection[];
}

/** Câu hỏi có danh sách lựa chọn. */
export const CHOICE_QUESTION_TYPES: readonly QuestionType[] = ['radio', 'check', 'select'];

/** Các nhóm định dạng tệp người soạn chọn được: [các đuôi tệp, tên hiện]. */
export const FILE_FORMAT_GROUPS: readonly [readonly string[], string][] = [
  [['jpg', 'png'], 'Ảnh JPG, PNG'],
  [['pdf'], 'PDF'],
];

/** Dung lượng tối đa mỗi tệp (MB) khi tạo câu hỏi tải tệp, và giới hạn người soạn đặt được. */
export const DEFAULT_MAX_MB = 10;
export const MAX_MB_LIMIT = 50;

/** Đuôi tệp chọn sẵn của câu Tải tệp mới, minh chứng mới bật. */
const DEFAULT_ACCEPT: readonly string[] = ['pdf', 'jpg', 'png'];

/**
 * Id mới cho phần, câu hỏi, key người soạn thêm: tiền tố và 8 kí tự ngẫu nhiên, vd 'q-1a2b3c4d'.
 * @param prefix  's' cho phần, 'q' cho câu hỏi, 'k' cho key
 * @returns       id chưa dùng
 */
function newId(prefix: 's' | 'q' | 'k'): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

/**
 * Câu hỏi mới, chưa có nội dung.
 * @param type  loại câu hỏi, mặc định Trả lời ngắn
 * @returns     câu hỏi với thuộc tính mặc định của loại đó
 */
export function newQuestion(type: QuestionType = 'text'): Question {
  return changeQuestionType({ id: newId('q'), type: 'text', label: '', help: '', required: false }, type);
}

/**
 * Phần mới: chưa có tiêu đề, có sẵn một câu hỏi trống.
 * @returns  phần mới
 */
export function newSection(): FormSection {
  return { id: newId('s'), title: '', hint: '', main: false, questions: [newQuestion()] };
}

/**
 * Bản soạn của loại đơn mới (như "+ Tạo loại đơn"): trạng thái Nháp, một phần, một câu hỏi trống.
 * @returns  bản soạn
 */
export function newFormTypeDraft(): FormTypeDraft {
  return { name: '', prefix: '', description: '', status: 'draft', sections: [newSection()] };
}

/**
 * Bản sao để tạo loại đơn mới từ khung loại đơn cũ: giữ mô tả, các phần, câu hỏi; tên thêm "(bản sao)",
 * mã đơn để trống (mỗi loại đơn một mã), trạng thái Nháp.
 * @param draft  bản soạn của phiên bản đang xem
 * @returns      bản soạn của loại đơn mới
 */
export function copyFormTypeDraft(draft: FormTypeDraft): FormTypeDraft {
  return { ...structuredClone(draft), name: `${draft.name} (bản sao)`, prefix: '', status: 'draft' };
}

/**
 * Hai bản soạn có cùng nội dung không (không tính thứ tự khóa trong đối tượng, bỏ qua khóa mang giá trị undefined).
 * @param firstDraft   bản thứ nhất
 * @param secondDraft  bản thứ hai
 * @returns            true nếu giống hệt nhau
 */
export function sameDraft(firstDraft: FormTypeDraft, secondDraft: FormTypeDraft): boolean {
  return stableJson(firstDraft) === stableJson(secondDraft);
}

/**
 * Chuỗi JSON với khóa của mọi đối tượng xếp theo thứ tự chữ cái, để so nội dung.
 * @param input  giá trị cần đổi
 * @returns      chuỗi JSON
 */
function stableJson(input: unknown): string {
  return JSON.stringify(input, (_key, nested: unknown) =>
    nested && typeof nested === 'object' && !Array.isArray(nested)
      ? Object.fromEntries(Object.entries(nested).sort(([firstKey], [secondKey]) => firstKey.localeCompare(secondKey)))
      : nested,
  );
}

/**
 * Bản soạn từ một phiên bản đã lưu (bản sao, sửa không ảnh hưởng dữ liệu đã tải).
 * @param prefix   mã đơn của loại đơn
 * @param version  phiên bản tải từ máy chủ
 * @returns        bản soạn
 */
export function draftFromVersion(prefix: string, version: FormTypeVersion): FormTypeDraft {
  return {
    name: version.name,
    prefix,
    description: version.description ?? '',
    status: version.status,
    sections: structuredClone(version.sections),
  };
}

/**
 * Đổi loại câu hỏi, giữ id, nội dung, mô tả; thêm thuộc tính mặc định của loại mới.
 * Lựa chọn, cột bảng, định dạng tệp đang có thì giữ lại khi loại mới cũng dùng.
 * @param question  câu hỏi đang soạn
 * @param type      loại mới
 * Tùy chọn minh chứng cũng giữ (câu Tải tệp, khối thông báo không có).
 * @returns         câu hỏi mới; khối thông báo thì không còn "Bắt buộc"
 */
export function changeQuestionType(question: Question, type: QuestionType): Question {
  const changed = withQuestionType(question, type);
  if (changed.type === question.type || changed.type === 'info' || changed.type === 'file' || !needsEvidence(question)) return changed;
  // Bảng có key theo từng cột, loại khác một key của câu trả lời: đổi qua lại thì lấy key mặc định, key thêm giữ nguyên
  const { answerKey, ...evidence } = question.evidence;
  if (changed.type === 'table') return { ...changed, evidence };
  const nextKey = answerKey ?? (evidence.hasKeys && question.type === 'table' ? { labels: defaultEvidenceLabels(changed.label) } : undefined);
  return { ...changed, evidence: { ...evidence, ...(nextKey && { answerKey: nextKey }) } };
}

/** Phần đổi loại của changeQuestionType, chưa tính minh chứng. */
function withQuestionType(question: Question, type: QuestionType): Question {
  // Khối thông báo: chỉ có nội dung, không cần trả lời (đổi sang loại khác thì không mang nội dung theo)
  if (type === 'info') return question.type === 'info' ? question : { id: question.id, type, content: EMPTY_RICH_TEXT_DOC };
  const base = { id: question.id, label: 'label' in question ? question.label : '', help: 'help' in question ? (question.help ?? '') : '' };
  const required = 'required' in question ? question.required : false;

  // Loại có cài đặt riêng: lấy cài đặt đang có, không có thì dùng mặc định
  if (type === 'radio' || type === 'check' || type === 'select') {
    const hasOptions = 'options' in question && question.options.length > 0;
    const options = hasOptions ? question.options : ['Lựa chọn 1'];
    const optionLimits = hasOptions && 'optionLimits' in question ? question.optionLimits : undefined;
    return { ...base, required, type, options: [...options], ...(optionLimits ? { optionLimits: { ...optionLimits } } : {}) };
  }
  if (type === 'table') {
    return question.type === 'table'
      ? structuredClone(question)
      : { ...base, required, type, rowName: 'dòng', columns: [{ label: 'Cột 1', type: 'text' }] };
  }
  if (type === 'file') {
    return question.type === 'file' ? { ...question } : { ...base, required, type, accept: [...DEFAULT_ACCEPT], maxMB: DEFAULT_MAX_MB };
  }
  // Trả lời ngắn, Đoạn văn, Số: giữ chữ gợi ý đang có; câu Ngày không có chữ gợi ý
  const placeholder = 'placeholder' in question && (PLACEHOLDER_QUESTION_TYPES as readonly string[]).includes(type) ? question.placeholder : undefined;
  return placeholder ? { ...base, required, type, placeholder } : { ...base, required, type };
}

/* ---------- Minh chứng đi theo câu trả lời ---------- */

/**
 * Bật / tắt "Cần minh chứng". Mới bật: chỉ tải tệp (chưa cần khớp với câu trả lời).
 * @param question  câu hỏi bật được minh chứng
 * @param isOn      true: bật
 * @returns         câu hỏi mới; tắt thì bỏ hết tùy chọn minh chứng, kể cả ở các cột
 */
export function setNeedsEvidence(question: EvidenceQuestion, isOn: boolean): EvidenceQuestion {
  if (isOn) return { ...question, evidence: { hasKeys: false, accept: [...DEFAULT_ACCEPT], maxMB: DEFAULT_MAX_MB } };
  const { evidence: _evidence, ...withoutEvidence } = question;
  if (withoutEvidence.type !== 'table') return withoutEvidence;
  return { ...withoutEvidence, columns: withoutEvidence.columns.map(({ evidence: _columnEvidence, ...column }) => column) };
}

/**
 * Bật / tắt "Cần khớp với câu trả lời". Bật mà chưa chọn key nào thì chọn sẵn key của câu trả lời (bảng: người soạn tự chọn cột).
 * Tắt thì giữ các key đã chọn để bật lại không phải nhập lại.
 * @param question  câu hỏi đang bật minh chứng
 * @param hasKeys   true: cần khớp
 * @returns         câu hỏi mới
 */
export function setEvidenceHasKeys(question: EvidenceQuestion & { evidence: EvidenceSettings }, hasKeys: boolean): EvidenceQuestion {
  const changed = { ...question, evidence: { ...question.evidence, hasKeys } };
  const [answerSlot] = evidenceKeySlots(changed);
  if (!hasKeys || question.type === 'table' || evidenceKeySlots(changed).some(({ key }) => key)) return changed;
  return chooseEvidenceKey(changed, answerSlot!, true);
}

/**
 * Ghi tùy chọn của một key.
 * @param question  câu Tải tệp, hoặc câu đang bật minh chứng
 * @param slot      key; slot.kept có thì ghi là đang bỏ tick
 * @param key       tùy chọn mới; null = bỏ key (key tự đặt, key của câu Tải tệp thì xóa hẳn)
 * @returns         câu hỏi mới
 */
export function setEvidenceKey<Keyed extends KeyedQuestion>(question: Keyed, slot: EvidenceKeySlot, key: EvidenceKey | null): Keyed {
  return (question.type === 'file' ? withFileKey(question, slot, key) : withEvidenceKey(question, slot, key)) as Keyed;
}

/**
 * Ghi một key vào list: thay tại chỗ, chưa có thì thêm ở cuối.
 * @param keys    các key đang có
 * @param isThis  nhận ra key cần ghi
 * @param next    key mới; null = xóa
 * @returns       list mới
 */
function putKey<Item>(keys: readonly Item[], isThis: (key: Item) => boolean, next: Item | null): Item[] {
  const added = next ? [next] : [];
  return keys.some(isThis) ? keys.flatMap((key) => (isThis(key) ? added : [key])) : [...keys, ...added];
}

/** Dạng lưu của một key người soạn tự thêm; đang bỏ tick thì đánh dấu unused. */
const addedKeyOf = ({ id, label, kept }: EvidenceKeySlot, key: EvidenceKey) => ({ ...key, id, label, ...(kept && { unused: true as const }) });

/** Phần của setEvidenceKey cho câu Tải tệp: thay tại chỗ, chưa có thì thêm ở cuối; hết key thì bỏ trường checks. */
function withFileKey(question: QuestionOf<'file'>, slot: EvidenceKeySlot, key: EvidenceKey | null): QuestionOf<'file'> {
  const { checks = [], ...withoutChecks } = question;
  const nextChecks = putKey<FileCheck>(checks, ({ id }) => id === slot.id, key && addedKeyOf(slot, key));
  return nextChecks.length ? { ...withoutChecks, checks: nextChecks } : withoutChecks;
}

/** Phần của setEvidenceKey cho câu có minh chứng. */
function withEvidenceKey(question: EvidenceQuestion, slot: EvidenceKeySlot, key: EvidenceKey | null): EvidenceQuestion {
  // Key của cột: nằm ở cột
  if (question.type === 'table' && slot.columnIndex !== null) {
    const columns = question.columns.map((column, index) => {
      if (index !== slot.columnIndex) return column;
      const { evidence: _evidence, ...withoutKey } = column;
      return key ? { ...withoutKey, evidence: key } : withoutKey;
    });
    return { ...question, columns };
  }
  if (!question.evidence) return question;
  const { extraKind } = slot;
  if (!extraKind) {
    const { answerKey: _answerKey, ...evidence } = question.evidence;
    return { ...question, evidence: key ? { ...evidence, answerKey: key } : evidence };
  }

  // Key thêm: thay tại chỗ, chưa có thì thêm ở cuối
  const { extraKeys = [], ...evidence } = question.evidence;
  const isThis = (extraKey: EvidenceExtraKey) => (extraKey.kind === 'custom' ? extraKey.id === slot.id : extraKey.kind === extraKind);
  const nextKey: EvidenceExtraKey | null = key && (extraKind === 'custom' ? { ...addedKeyOf(slot, key), kind: extraKind } : { ...key, kind: extraKind });
  const nextKeys = putKey(extraKeys, isThis, nextKey);
  return { ...question, evidence: { ...evidence, ...(nextKeys.length && { extraKeys: nextKeys }) } };
}

/**
 * Chọn / bỏ một key cần khớp. Mới chọn thì trích khung riêng, nhãn điền sẵn: tên câu hỏi, tên cột, hoặc các nhãn thường gặp của định danh.
 * Key người soạn thêm: bỏ tick thì vẫn còn trong danh sách, giữ tên và nhãn; tick lại thì dùng tiếp.
 * @param question  câu Tải tệp, hoặc câu đang bật minh chứng
 * @param slot      key
 * @param isOn      true: chọn
 * @returns         câu hỏi mới
 */
export function chooseEvidenceKey<Keyed extends KeyedQuestion>(question: Keyed, slot: EvidenceKeySlot, isOn: boolean): Keyed {
  if (slot.extraKind === 'custom') {
    const { labels } = slot.key ?? slot.kept!;
    return setEvidenceKey(question, { ...slot, kept: isOn ? undefined : { labels } }, { labels });
  }
  if (!isOn) return setEvidenceKey(question, slot, null);
  return setEvidenceKey(question, slot, { labels: slot.extraKind ? [...DEFAULT_IDENTITY_LABELS[slot.extraKind]] : defaultEvidenceLabels(slot.label) });
}

/**
 * Thêm một key, chưa có tên, chưa có nhãn.
 * @param question  câu Tải tệp, hoặc câu đang bật minh chứng
 * @returns         câu hỏi mới, id của key vừa thêm
 */
export function addEvidenceKey<Keyed extends KeyedQuestion>(question: Keyed): { question: Keyed; keyId: string } {
  const keyId = newId('k');
  return { question: setEvidenceKey(question, { id: keyId, label: '', columnIndex: null, extraKind: 'custom', key: null }, { labels: [] }), keyId };
}

/**
 * Đổi tên một key người soạn thêm; nhãn điền sẵn đổi theo tên.
 * @param question  câu Tải tệp, hoặc câu đang bật minh chứng
 * @param slot      key
 * @param label     tên mới
 * @returns         câu hỏi mới
 */
export function renameEvidenceKey<Keyed extends KeyedQuestion>(question: Keyed, slot: EvidenceKeySlot, label: string): Keyed {
  const { labels, ...key } = slot.key ?? slot.kept!;
  return setEvidenceKey(question, { ...slot, label }, { ...key, labels: evidenceLabelsAfterRename(labels, slot.label, label) });
}

/**
 * Gom các key vào chung một khung trích, hoặc tách ra mỗi key một khung.
 * @param question    câu Tải tệp, hoặc câu đang bật minh chứng
 * @param slots       các key cần gom / tách (đều đã chọn)
 * @param isTogether  true: gom chung một khung; false: tách ra
 * @returns           câu hỏi mới
 */
export function setKeysTogether<Keyed extends KeyedQuestion>(question: Keyed, slots: readonly EvidenceKeySlot[], isTogether: boolean): Keyed {
  // Số nhóm chưa key nào dùng
  const newGroup = Math.max(0, ...evidenceKeySlots(question).map(({ key }) => key?.group ?? 0)) + 1;
  // Gom thêm thì giữ key chính đã chọn; hai khung đều có thì lấy khung đầu
  const mainSlot = slots.find(({ key }) => key?.isMain);
  return slots.reduce((changed, slot) => {
    const { labels } = slot.key!;
    return setEvidenceKey(changed, slot, isTogether ? { labels, group: newGroup, ...(slot === mainSlot && { isMain: true }) } : { labels });
  }, question);
}

/**
 * Chọn key chính của một khung.
 * @param question  câu Bảng
 * @param frame     các key trong khung
 * @param mainSlot  cột làm key chính
 * @returns         câu hỏi, trong khung chỉ cột này là key chính
 */
export function setMainKey<Keyed extends KeyedQuestion>(question: Keyed, frame: readonly EvidenceKeySlot[], mainSlot: EvidenceKeySlot): Keyed {
  return frame.reduce((changed, slot) => {
    if (slot.columnIndex === null) return changed;
    const { isMain: _, ...key } = slot.key!;
    return setEvidenceKey(changed, slot, slot.id === mainSlot.id ? { ...key, isMain: true } : key);
  }, question);
}

/**
 * Thêm nhãn câu hỏi: bỏ nhãn trống và nhãn đã có. So như lúc máy ghép nhãn: không dấu, không hoa thường, không dấu câu.
 * Gõ '#tiêu đề' (có dấu, không dấu, dính liền đều được) là chọn nhãn có sẵn TITLE_LABEL.
 * @param labels  các nhãn đang có
 * @param typed   chữ gõ hoặc dán vào; mỗi dòng một nhãn
 * @returns       các nhãn mới
 */
export function addEvidenceLabels(labels: readonly string[], typed: string): string[] {
  const next = [...labels];
  for (const line of typed.split(/\r?\n/)) {
    const typedLabel = line.trim();
    const isTitle = typedLabel.startsWith('#') && normalizeCiteText(typedLabel).replaceAll(' ', '') === 'tieude';
    const label = isTitle ? TITLE_LABEL : typedLabel;
    // Nhãn có sẵn khác với chữ 'Tiêu đề' in trên giấy nên so riêng
    const isSameLabel = (existing: string) => existing === label || (existing !== TITLE_LABEL && !isTitle && normalizeCiteText(existing) === normalizeCiteText(label));
    if (normalizeCiteText(label) && !next.some(isSameLabel)) next.push(label);
  }
  return next;
}

/**
 * Key đã có nhãn này chưa, so như lúc thêm nhãn (addEvidenceLabels).
 * @param labels  các nhãn đang có
 * @param label   nhãn cần xem
 * @returns       true: đã có
 */
export function hasEvidenceLabel(labels: readonly string[], label: string): boolean {
  return addEvidenceLabels(labels, label).length === labels.length;
}

/**
 * Tick hoặc bỏ tick các nhãn gợi ý.
 * @param labels  các nhãn đang có
 * @param ticked  các nhãn vừa tick / bỏ tick
 * @param isOn    true: thêm nhãn chưa có · false: bỏ các nhãn đó
 * @returns       các nhãn mới
 */
export function tickEvidenceLabels(labels: readonly string[], ticked: readonly string[], isOn: boolean): string[] {
  return isOn ? addEvidenceLabels(labels, ticked.join('\n')) : labels.filter((existing) => !ticked.some((label) => hasEvidenceLabel([existing], label)));
}

/**
 * Nhãn câu hỏi sau khi đổi tên câu hỏi / cột: nhãn điền sẵn theo tên cũ đổi theo tên mới, nhãn người soạn tự thêm giữ nguyên.
 * @param labels   các nhãn đang có
 * @param oldName  tên cũ
 * @param newName  tên mới
 * @returns        các nhãn mới; người soạn đã bỏ nhãn theo tên cũ thì không đổi
 */
export function evidenceLabelsAfterRename(labels: readonly string[], oldName: string, newName: string): string[] {
  const [oldLabel] = defaultEvidenceLabels(oldName);
  const [newLabel] = defaultEvidenceLabels(newName);
  if (oldLabel !== undefined && !labels.includes(oldLabel)) return [...labels];
  const others = labels.filter((label) => label !== oldLabel && label !== newLabel);
  if (newLabel === undefined) return others;
  // Giữ nguyên chỗ của nhãn cũ; tên cũ trống (chưa có nhãn) thì đứng đầu
  const index = oldLabel === undefined ? 0 : labels.indexOf(oldLabel);
  return [...others.slice(0, index), newLabel, ...others.slice(index)];
}

/**
 * Đổi nội dung câu hỏi, kèm nhãn câu hỏi điền sẵn theo nó.
 * @param question  câu hỏi
 * @param label     nội dung mới
 * @returns         câu hỏi mới
 */
export function renameQuestion(question: AnswerableQuestion, label: string): AnswerableQuestion {
  if (!needsEvidence(question) || !question.evidence.answerKey) return { ...question, label };
  const { answerKey } = question.evidence;
  return { ...question, label, evidence: { ...question.evidence, answerKey: { ...answerKey, labels: evidenceLabelsAfterRename(answerKey.labels, question.label, label) } } };
}

/**
 * Đổi tên cột, kèm nhãn câu hỏi điền sẵn theo nó.
 * @param column  cột của bảng
 * @param label   tên mới
 * @returns       cột mới
 */
export function renameColumn(column: TableColumn, label: string): TableColumn {
  if (!column.evidence) return { ...column, label };
  return { ...column, label, evidence: { ...column.evidence, labels: evidenceLabelsAfterRename(column.evidence.labels, column.label, label) } };
}

/**
 * Chuyển một phần tử của mảng sang vị trí khác.
 * @param items  mảng
 * @param from   vị trí đang ở
 * @param to     vị trí mới
 * @returns      mảng mới; vị trí ngoài mảng thì trả bản sao không đổi
 */
export function moveItem<Item>(items: readonly Item[], from: number, to: number): Item[] {
  const next = [...items];
  if (to < 0 || to >= items.length || from === to) return next;
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved!);
  return next;
}

/**
 * Khóa nháy (lib/flash.ts) của một phần trong trình soạn, để phần vừa đưa lên / xuống nháy lên.
 * @param sectionId  id phần
 * @returns          vd 'phan:s1'
 */
export const sectionFlashKey = (sectionId: string) => `phan:${sectionId}`;

/**
 * Khóa nháy (lib/flash.ts) của một câu hỏi trong trình soạn, để câu vừa đưa lên / xuống (kể cả sang phần khác) nháy lên.
 * @param questionId  id câu hỏi
 * @returns           vd 'cau-hoi:q1'
 */
export const questionFlashKey = (questionId: string) => `cau-hoi:${questionId}`;

/**
 * Đưa câu hỏi lên / xuống một bậc. Câu đầu phần đi lên thì sang cuối phần trên; câu cuối phần đi xuống thì sang đầu phần dưới.
 * @param sections       các phần
 * @param sectionIndex   vị trí phần chứa câu hỏi
 * @param questionIndex  vị trí câu hỏi trong phần
 * @param step           -1 đưa lên, 1 đưa xuống
 * @returns              các phần mới; câu đầu của phần đầu đi lên, câu cuối của phần cuối đi xuống thì trả bản sao không đổi
 */
export function moveQuestion(sections: readonly FormSection[], sectionIndex: number, questionIndex: number, step: -1 | 1): FormSection[] {
  const section = sections[sectionIndex]!;
  const to = questionIndex + step;

  // Còn trong phần: đổi chỗ trong phần
  if (to >= 0 && to < section.questions.length) return replaceAt(sections, sectionIndex, { ...section, questions: moveItem(section.questions, questionIndex, to) });

  // Ra khỏi phần: sang cuối phần trên hoặc đầu phần dưới
  const targetIndex = sectionIndex + step;
  const target = sections[targetIndex];
  if (!target) return [...sections];
  const question = section.questions[questionIndex]!;
  const targetQuestions = step < 0 ? [...target.questions, question] : [question, ...target.questions];
  return sections.map((current, i) => {
    if (i === sectionIndex) return { ...current, questions: removeAt(current.questions, questionIndex) };
    if (i === targetIndex) return { ...current, questions: targetQuestions };
    return current;
  });
}

/**
 * Nhân bản câu hỏi: bản sao có id mới, đứng ngay sau câu gốc.
 * @param questions  các câu hỏi của phần
 * @param index      vị trí câu gốc
 * @returns          các câu hỏi mới
 */
export function duplicateQuestion(questions: readonly Question[], index: number): Question[] {
  const copy = { ...structuredClone(questions[index]!), id: newId('q') };
  return [...questions.slice(0, index + 1), copy, ...questions.slice(index + 1)];
}

/**
 * Thay phần tử ở một vị trí.
 * @param items     mảng
 * @param index     vị trí
 * @param nextItem  phần tử mới
 * @returns         mảng mới
 */
export function replaceAt<Item>(items: readonly Item[], index: number, nextItem: Item): Item[] {
  return items.map((item, i) => (i === index ? nextItem : item));
}

/**
 * Bỏ phần tử ở một vị trí.
 * @param items  mảng
 * @param index  vị trí
 * @returns      mảng mới
 */
export function removeAt<Item>(items: readonly Item[], index: number): Item[] {
  return items.filter((_, i) => i !== index);
}

/**
 * Xóa một cột của bảng; các cột khác đang "tính riêng theo" cột đó thì bỏ cột đó ra, cột phía sau lùi số thứ tự.
 * @param columns  các cột
 * @param index    cột cần xóa
 * @returns        các cột mới
 */
export function removeTableColumn(columns: readonly TableColumn[], index: number): TableColumn[] {
  return removeAt(columns, index).map((column) => {
    if (!column.limitGroupColumns) return column;
    const limitGroupColumns = column.limitGroupColumns.filter((group) => group !== index).map((group) => (group > index ? group - 1 : group));
    return { ...column, limitGroupColumns: limitGroupColumns.length ? limitGroupColumns : undefined };
  });
}

/**
 * Thêm một lựa chọn trống ngay dưới một lựa chọn (Enter ở cuối ô lựa chọn). Dùng cả cho danh sách số lượng tối đa đi kèm.
 * @param options     các lựa chọn (hoặc số lượng tối đa cùng thứ tự)
 * @param index       lựa chọn đang gõ
 * @param emptyValue  giá trị của ô mới; mặc định chuỗi rỗng
 * @returns           danh sách mới; ô mới nằm ở index + 1
 */
export function insertEmptyOption<Item = string>(options: readonly Item[], index: number, emptyValue: Item = '' as Item): Item[] {
  return [...options.slice(0, index + 1), emptyValue, ...options.slice(index + 1)];
}

/**
 * Số lượng tối đa theo thứ tự lựa chọn (trình soạn sửa theo thứ tự, lưu theo chữ của lựa chọn).
 * @param options  các lựa chọn
 * @param limits   số lượng tối đa theo chữ lựa chọn
 * @returns        mỗi lựa chọn một số; không giới hạn thì null
 */
export function optionLimitList(options: readonly string[], limits: OptionLimits | undefined): (number | null)[] {
  return options.map((option) => limits?.[option] ?? null);
}

/**
 * Ghép số lượng tối đa theo chữ lựa chọn để lưu. Lựa chọn còn trống chữ thì không có số lượng tối đa.
 * @param options    các lựa chọn
 * @param limitList  số lượng tối đa cùng thứ tự; null = không giới hạn
 * @returns          số lượng tối đa theo chữ lựa chọn; không lựa chọn nào giới hạn thì undefined
 */
export function optionLimitsOf(options: readonly string[], limitList: readonly (number | null)[]): OptionLimits | undefined {
  const entries = options.flatMap((option, i) => (option && limitList[i] ? [[option, limitList[i]] as const] : []));
  return entries.length ? Object.fromEntries(entries) : undefined;
}

/**
 * Đọc số lượng tối đa người soạn gõ: chỉ giữ chữ số.
 * @param typed  chữ trong ô
 * @returns      số nguyên dương; trống hoặc 0 thì null (không giới hạn)
 */
export function parseOptionLimit(typed: string): number | null {
  const digits = typed.replace(/\D/g, '').slice(0, 6);
  const limit = Number(digits);
  return digits && limit > 0 ? limit : null;
}

/**
 * Dán chữ nhiều dòng vào ô lựa chọn: mỗi dòng (bỏ dòng trống) thành một lựa chọn, chèn tại con trỏ.
 * Chữ trước con trỏ ghép với dòng đầu, chữ sau con trỏ ghép với dòng cuối.
 * @param options        các lựa chọn
 * @param index          lựa chọn đang gõ
 * @param selectionStart đầu vùng chọn
 * @param selectionEnd   cuối vùng chọn
 * @param pastedText     chữ dán vào
 * @returns              các lựa chọn mới và vị trí lựa chọn cuối vừa dán; chữ dán chỉ một dòng thì null (để ô tự dán như thường)
 */
export function pasteOptions(
  options: readonly string[],
  index: number,
  selectionStart: number,
  selectionEnd: number,
  pastedText: string,
): { options: string[]; lastIndex: number } | null {
  const lines = pastedText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 2) return null;

  // Ghép chữ trước con trỏ vào dòng đầu, chữ sau con trỏ vào dòng cuối
  const option = options[index] ?? '';
  const pasted = [...lines];
  pasted[0] = option.slice(0, selectionStart) + pasted[0];
  pasted[pasted.length - 1] = pasted[pasted.length - 1] + option.slice(selectionEnd);
  return { options: [...options.slice(0, index), ...pasted, ...options.slice(index + 1)], lastIndex: index + pasted.length - 1 };
}

/**
 * Mã đơn người soạn gõ: bỏ dấu, chỉ giữ chữ in hoa A–Z, tối đa FORM_TYPE_PREFIX_MAX chữ.
 * @param typed  chữ vừa gõ
 * @returns      mã đơn đã làm sạch, vd 'bl1' → 'BL', 'đơn' → 'DON'
 */
export function cleanPrefix(typed: string): string {
  return typed
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'D')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, FORM_TYPE_PREFIX_MAX);
}
