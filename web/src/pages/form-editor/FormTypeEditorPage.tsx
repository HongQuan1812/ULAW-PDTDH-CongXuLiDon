/* Trình soạn loại đơn (#/soan-don/<mã loại đơn>[?phien-ban=<số>], tạo mới: #/soan-don/moi).
   Gồm: nút quay lại, tiêu đề, menu ⋯ (Phiên bản · Xuất danh sách đơn · Link nộp đơn · đổi trạng thái · Xóa loại đơn; EditorMoreMenu.tsx), tab Soạn / Xem trước / Thống kê (loại đơn đã lưu; FormTypeStatsPanel.tsx), khung Phiên bản bên phải (màn hình hẹp: trượt ra), nhãn "Chưa lưu", khung báo lỗi, câu nhắc về phiên bản,
   thẻ Thông tin loại đơn, các phần và câu hỏi, nút + Thêm phần, hàng nút cuối dính đáy màn hình (Bỏ thay đổi · Lưu, chỉ hiện khi có thay đổi).

   Phiên bản (xem shared/src/api-contract/form-types.ts):
   - Phiên bản Nháp sửa được; Lưu ở Nháp để soạn tiếp, hoặc ở Đang mở để mở (nội dung khóa lại).
   - Phiên bản đã khóa (Đang mở / Đã đóng) chỉ đổi được trạng thái. Sửa nội dung của nó thì trình soạn tự chép ra phiên bản mới;
     nếu đang có phiên bản Nháp thì phiên bản đã khóa chỉ xem được.
   Cấu hình thời gian (thời gian xử lí, giờ tự mở / đóng) và mẫu xuất file (đơn và danh sách đơn) thuộc loại đơn (mọi phiên bản), mỗi thứ một ô trong nút menu nổi
   ở góc phải dưới, mở một khung nổi: sửa cũng là thay đổi chưa lưu, bấm Lưu thì gửi lên sau khi lưu loại đơn (kể cả khi đang xem phiên bản đã khóa).
   Thay đổi chưa lưu được giữ lại khi đi trang khác (formTypeDrafts.ts). */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  DRAFT_SAVE_STATUSES,
  EMPTY_FORM_TYPE_TIME_SETTINGS,
  EXPORT_MESSAGES,
  FORM_TYPE_MESSAGES,
  FORM_TYPE_STATUSES,
  FORM_TYPE_STATUS_LABEL,
  FORM_TYPE_TIME_MESSAGES,
  LOCKED_VERSION_STATUSES,
  issueMessages,
  revertToDraftBlock,
  validateFormTypeDraft,
  vietnamTimeOf,
  type FormSection,
  type FormTypeStatus,
  type ManagedFormType,
  type SaveFormTypeVersionRequest,
} from '@ulaw/shared';
import {
  useDeleteFormType,
  useDeleteFormTypeVersion,
  useFormTypeTimeSettings,
  useFormTypes,
  useManagedFormType,
  useSaveFormTypeTimeSettings,
  useSaveFormTypeVersion,
  useSetFormTypeVersionStatus,
  type SaveFormTypeVersionTarget,
} from '../../api/form-types';
import { useSaveExportTemplates } from '../../api/exports';
import { FORM_TYPE_VERSION_PARAM, NEW_FORM_TYPE_ID, PAGE_LABEL, PAGE_PATH, formTypeEditorPath, readPreviousPageLabel, type ReturnState } from '../../app/paths';
import { Button } from '../../components/Button';
import { LoadError, loadErrorMessage } from '../../components/LoadError';
import { StickyHead } from '../../components/StickyHead';
import { RefreshButton } from '../../components/RefreshButton';
import { useToast } from '../../components/Toast';
import { useUndoable } from '../../features/undo/UndoProvider';
import { startUploads, useFormUploads } from '../../features/uploads/tempUploads';
import { flash } from '../../lib/flash';
import { useMountedRef } from '../../lib/useMountedRef';
import { DraftIssuesContext } from './draftIssues';
import { EditorMoreMenu } from './EditorMoreMenu';
import { EditorDock, type EditorDockPanel } from './EditorDock';
import { NO_TEMPLATE_CHANGES, hasTemplateChanges, sendTemplateChanges, stagedTemplateFiles } from './exportTemplateChanges';
import { FormTypeInfoCard } from './FormTypeInfoCard';
import { useFormInfoPanel } from '../form/FormInfoPanel';
import { FormTypePreview } from './FormTypePreview';
import { FormTypeStatsPanel } from './FormTypeStatsPanel';
import { FormTypeVersionPanel, VERSION_PANEL_STORAGE_KEY, type VersionChoice } from './FormTypeVersionPanel';
import { draftFromVersion, copyFormTypeDraft, moveItem, moveQuestion, sameDraft, newFormTypeDraft, newSection, removeAt, replaceAt, sectionFlashKey, type FormTypeDraft } from './formTypeDraft';
import {
  discardTemplateChanges,
  discardUnsavedEdit,
  keepTemplateChanges,
  keepTimeChanges,
  keepUnsavedEdit,
  startNewFormType,
  readTemplateChanges,
  readTimeChanges,
  readUnsavedEdit,
  type UnsavedEdit,
} from './formTypeDrafts';
import { formOfTimeSettings, sameTimeSettings, timeSettingsIssues, toSaveTimeSettingsRequest, type TimeSettingsForm } from './timeSettingsForm';
import type { AutoOpenVersionChoice } from './TimeSettingsPanel';
import { SectionEditor, type SectionAction } from './SectionEditor';
import styles from './FormTypeEditor.module.css';
import { BackButton } from '../../components/BackButton';

/** Câu báo khi không tải được loại đơn mà máy chủ không gửi kèm câu báo lỗi (vd mất mạng). */
const LOAD_FAILED_TEXT = 'Không tải được loại đơn.';

/** Các chế độ của trình soạn: soạn, xem trước, thống kê câu trả lời (chỉ loại đơn đã lưu). */
type EditorMode = 'edit' | 'preview' | 'stats';
const EDITOR_MODES: readonly (readonly [EditorMode, string])[] = [
  ['edit', 'Soạn'],
  ['preview', 'Xem trước'],
  ['stats', 'Thống kê'],
];

/**
 * Trang trình soạn: tạo mới thì soạn ngay từ bản trống; sửa thì tải loại đơn (kèm mọi phiên bản) rồi soạn.
 * @returns  giao diện trang
 */
export function FormTypeEditorPage() {
  const { formTypeId = NEW_FORM_TYPE_ID } = useParams();
  const [searchParams] = useSearchParams();
  const requestedVersion = Number(searchParams.get(FORM_TYPE_VERSION_PARAM)) || null;
  const isNew = formTypeId === NEW_FORM_TYPE_ID;
  const { backLabel, goBack } = useLeaveEditor();

  return (
    <div className={styles.page}>
      <BackButton label={backLabel} onClick={goBack} />
      {isNew ? (
        <FormTypeEditor key="new" managed={null} requestedVersion={null} />
      ) : (
        <SavedFormTypeEditor key={formTypeId} formTypeId={formTypeId} requestedVersion={requestedVersion} />
      )}
    </div>
  );
}

/**
 * Cách rời trình soạn: mở từ trang khác thì quay về trang đó; mở thẳng đường dẫn thì về Quản lí loại đơn.
 * @returns  backLabel: tên trang sẽ về · goBack: hàm quay lại
 */
function useLeaveEditor() {
  const navigate = useNavigate();
  const location = useLocation();
  const previousPageLabel = location.key === 'default' ? undefined : readPreviousPageLabel(location.state);
  if (previousPageLabel) return { backLabel: previousPageLabel, goBack: () => navigate(-1) };
  return {
    backLabel: PAGE_LABEL.formTypes,
    goBack: () => navigate(PAGE_PATH.formTypes, { replace: true }),
  };
}

/**
 * Tải loại đơn kèm mọi phiên bản rồi mở trình soạn.
 * @param formTypeId        mã loại đơn
 * @param requestedVersion  phiên bản muốn mở (từ đường dẫn); null = mặc định
 * @returns                 đang tải / câu báo lỗi kèm nút ↻ / trình soạn
 */
function SavedFormTypeEditor({ formTypeId, requestedVersion }: { formTypeId: string; requestedVersion: number | null }) {
  const managedQuery = useManagedFormType(formTypeId);
  if (managedQuery.isPending) return <p className={styles.muted}>Đang tải loại đơn…</p>;
  if (!managedQuery.data) {
    return (
      <section className={styles.errorCard}>
        <LoadError message={loadErrorMessage(managedQuery) ?? LOAD_FAILED_TEXT} />
        <RefreshButton query={managedQuery} label="loại đơn" />
      </section>
    );
  }
  return <FormTypeEditor managed={managedQuery.data} requestedVersion={requestedVersion} />;
}

/**
 * Đổi bản soạn thành dữ liệu gửi lên máy chủ: bỏ khoảng trắng thừa ở tên, mô tả; mô tả trống thành null.
 * @param draft  bản soạn (trạng thái Nháp hoặc Đang mở)
 * @returns      body của lệnh lưu
 */
function toSaveRequest(draft: FormTypeDraft): SaveFormTypeVersionRequest {
  return {
    prefix: draft.prefix,
    name: draft.name.trim(),
    description: draft.description.trim() || null,
    status: draft.status === 'open' ? 'open' : 'draft',
    sections: draft.sections,
  };
}

/**
 * Đưa con trỏ tới ô lỗi đầu tiên trong trình soạn; lỗi chung (không gắn với ô nào) chỉ báo bằng thông báo.
 * Gọi sau khi giao diện đã vẽ lại với các ô lỗi.
 */
function focusFirstIssue(): void {
  const firstInvalid = document.querySelector<HTMLElement>('#editor-panel-edit [aria-invalid="true"]');
  if (firstInvalid) {
    firstInvalid.scrollIntoView({ block: 'center', behavior: 'smooth' });
    firstInvalid.focus({ preventScroll: true });
  }
}

/**
 * Câu giải thích dưới các nút trạng thái.
 * @param status            trạng thái đang chọn
 * @param isLockedVersion   phiên bản đã khóa (chọn Đang mở / Đã đóng, hoặc Nháp khi chưa có đơn nộp theo)
 * @param savedStatus       trạng thái đang lưu của phiên bản; phiên bản chưa lưu thì null
 * @param otherOpenVersion  phiên bản khác đang mở (sẽ tự đóng khi mở phiên bản này); không có thì null
 * @returns                 câu giải thích
 */
function statusHintOf(status: FormTypeStatus, isLockedVersion: boolean, savedStatus: FormTypeStatus | null, otherOpenVersion: number | null): string {
  const autoClose = otherOpenVersion ? `; phiên bản ${otherOpenVersion} đang mở sẽ tự chuyển sang Đã đóng` : '';
  if (status === 'draft' && isLockedVersion) return 'Bấm Lưu để đưa phiên bản này về Nháp: ngừng nhận đơn, nội dung sửa lại được.';
  if (status === 'draft') return 'Người nộp đơn chưa thấy phiên bản này. Lưu ở Nháp để soạn tiếp lúc khác.';
  if (status === 'closed') return 'Không nhận đơn mới theo phiên bản này; các đơn đã nộp vẫn xử lí bình thường.';
  if (savedStatus === 'open') return 'Người nộp đơn đang nộp theo phiên bản này.';
  if (isLockedVersion) return `Bấm Lưu để mở lại phiên bản này${autoClose}.`;
  return `Bấm Lưu để mở phiên bản này: người nộp đơn chọn được khi bấm “Nộp đơn mới”, nội dung khóa lại không sửa được nữa${autoClose}.`;
}

interface FormTypeEditorProps {
  /** Loại đơn kèm mọi phiên bản; tạo mới thì null */
  managed: ManagedFormType | null;
  /** Phiên bản muốn mở trước (từ đường dẫn); null = phiên bản đang sửa dở, không có thì phiên bản mới nhất */
  requestedVersion: number | null;
}

/**
 * Trình soạn một loại đơn theo phiên bản.
 * @param props  xem FormTypeEditorProps
 * @returns      tiêu đề, tab, khung báo lỗi, thẻ thông tin, các phần, hàng nút cuối, khung Phiên bản
 */
function FormTypeEditor({ managed, requestedVersion }: FormTypeEditorProps) {
  const isNew = managed === null;
  const formTypeId = managed?.id ?? NEW_FORM_TYPE_ID;
  const versions = useMemo(() => managed?.versions ?? [], [managed]);
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const formTypesQuery = useFormTypes();
  const saveVersion = useSaveFormTypeVersion();
  const setVersionStatus = useSetFormTypeVersionStatus(formTypeId);
  const deleteVersion = useDeleteFormTypeVersion(formTypeId);
  const deleteFormType = useDeleteFormType(formTypeId);
  const saveTemplates = useSaveExportTemplates();
  const timeSettingsQuery = useFormTypeTimeSettings(formTypeId, !isNew);
  const saveTimeSettings = useSaveFormTypeTimeSettings();
  const versionPanel = useFormInfoPanel(VERSION_PANEL_STORAGE_KEY);
  const undoable = useUndoable();
  // Lưu, xóa chờ 10 giây (Hoàn tác được); mỗi loại đơn chỉ chờ một thao tác một lúc
  const undoKey = `loai-don:${formTypeId}`;
  const mountedRef = useMountedRef();

  // Thay đổi chưa lưu (giữ lại từ lần trước nếu có), phiên bản đang xem, trạng thái mới chọn cho phiên bản đã khóa
  const [edit, setEdit] = useState<UnsavedEdit | null>(() => readUnsavedEdit(formTypeId) ?? null);
  // Thay đổi chưa lưu về mẫu xuất file (không theo phiên bản)
  const [templateChanges, setTemplateChanges] = useState(() => readTemplateChanges(formTypeId) ?? NO_TEMPLATE_CHANGES);
  // Cấu hình thời gian chưa lưu (không theo phiên bản); null = không có thay đổi
  const [timeForm, setTimeForm] = useState<TimeSettingsForm | null>(() => readTimeChanges(formTypeId) ?? null);
  // Khung nổi đang mở ở cạnh phải (cấu hình thời gian, mẫu xuất file)
  const [openDockPanel, setOpenDockPanel] = useState<EditorDockPanel | null>(null);
  // Đã bấm Lưu mà cấu hình thời gian còn lỗi: từ đó kiểm tra lại mỗi lần sửa
  const [showTimeIssues, setShowTimeIssues] = useState(false);
  const [selectedVersion, setSelectedVersion] = useState(() => {
    if (requestedVersion && versions.some((version) => version.version === requestedVersion)) return requestedVersion;
    return edit?.version ?? versions[0]?.version ?? 1;
  });
  const [statusChange, setStatusChange] = useState<{
    version: number;
    status: FormTypeStatus;
  } | null>(null);
  const [emptyDraft] = useState(newFormTypeDraft);
  const [editorMode, setEditorMode] = useState<EditorMode>('edit');
  // Phần / câu hỏi vừa thêm: đưa con trỏ vào ô đầu tiên của nó
  const [focusTarget, setFocusTarget] = useState<{
    sectionId: string | null;
    questionId: string | null;
  }>({ sectionId: null, questionId: null });
  // Đã bấm Lưu mà còn lỗi: từ đó kiểm tra lại mỗi lần sửa, sửa hết lỗi thì khung báo lỗi tự ẩn
  const [showIssues, setShowIssues] = useState(false);

  // Mở trình soạn ở phiên bản khác qua đường dẫn (vd bấm dòng phiên bản khác trong bảng). Mỗi đường dẫn chỉ áp dụng một lần:
  // lưu ra phiên bản mới thì danh sách phiên bản đổi, không được nhảy về phiên bản trên đường dẫn
  const appliedRequestRef = useRef<number | null>(null);
  useEffect(() => {
    if (!requestedVersion || appliedRequestRef.current === requestedVersion) return;
    if (!versions.some((version) => version.version === requestedVersion)) return;
    appliedRequestRef.current = requestedVersion;
    setSelectedVersion(requestedVersion);
  }, [requestedVersion, versions]);

  // Giữ thay đổi chưa lưu để đi trang khác rồi quay lại vẫn còn. Sửa tay về đúng như lúc bắt đầu thì coi như không còn thay đổi:
  // bỏ bản đang sửa (phiên bản mới chép ra thì bỏ luôn, quay về phiên bản đã chép)
  useEffect(() => {
    if (!edit) return;
    if (!sameDraft(edit.draft, edit.baseDraft)) {
      keepUnsavedEdit(formTypeId, edit);
      return;
    }
    if (edit.isNewVersion && edit.baseVersion !== null) setSelectedVersion(edit.baseVersion);
    discardUnsavedEdit(formTypeId);
    setEdit(null);
  }, [formTypeId, edit]);
  useEffect(() => keepTemplateChanges(formTypeId, templateChanges), [formTypeId, templateChanges]);
  useEffect(() => keepTimeChanges(formTypeId, timeForm), [formTypeId, timeForm]);

  // Phiên bản đang xem: đã lưu chưa, có đang sửa không, sửa được không
  const selectedSaved = versions.find((version) => version.version === selectedVersion) ?? null;
  const editingSelected = edit !== null && edit.version === selectedVersion;
  const savedDraftVersion = versions.find((version) => version.status === 'draft')?.version ?? null;
  const isLockedVersion = !editingSelected && selectedSaved !== null && selectedSaved.status !== 'draft';
  // Phiên bản đã khóa: sửa nội dung thì chép ra phiên bản mới, trừ khi đang có phiên bản khác đang soạn
  const canStartNewVersion = isLockedVersion && savedDraftVersion === null && edit === null;
  const contentLocked = isLockedVersion && !canStartNewVersion;
  const draftInProgress = edit?.version ?? savedDraftVersion;
  const latestVersionNumber = versions[0]?.version ?? 0;
  // Trạng thái chọn được: phiên bản đã khóa thì mở / đóng, thêm Nháp khi chưa có đơn nộp theo (revertToDraftBlock)
  // và không có phiên bản mới đang soạn dở (một loại đơn chỉ có một bản Nháp)
  const canRevertToDraft = isLockedVersion && edit === null && managed !== null && revertToDraftBlock(versions, selectedVersion, managed.versionsWithForms) === null;
  const statusChoices: readonly FormTypeStatus[] = !isLockedVersion
    ? DRAFT_SAVE_STATUSES
    : canRevertToDraft
      ? FORM_TYPE_STATUSES
      : LOCKED_VERSION_STATUSES;

  // Bản soạn đang hiện
  const savedDraft = useMemo(() => (managed && selectedSaved ? draftFromVersion(managed.prefix, selectedSaved) : null), [managed, selectedSaved]);
  const shownDraft = editingSelected ? edit.draft : (savedDraft ?? edit?.draft ?? emptyDraft);
  // Bản soạn đang hiện cho khung Mẫu xuất file (kiểm tra mã, ví dụ theo câu hỏi đang soạn)
  const exportDraft = useMemo(
    () => ({ name: shownDraft.name, prefix: shownDraft.prefix, sections: shownDraft.sections }),
    [shownDraft.name, shownDraft.prefix, shownDraft.sections],
  );
  const shownStatus = isLockedVersion && statusChange?.version === selectedVersion ? statusChange.status : shownDraft.status;
  const otherOpenVersion = versions.find((version) => version.status === 'open' && version.version !== selectedVersion)?.version ?? null;
  // Chỉ tính thay đổi của phiên bản đang xem: phiên bản khác đang sửa dở thì "Chưa lưu", "Bỏ thay đổi" không hiện ở đây
  // (khung Phiên bản vẫn ghi "Chưa lưu" ở phiên bản đó). Thay đổi về mẫu xuất file thì tính ở mọi phiên bản.
  const statusChanged = isLockedVersion && statusChange?.version === selectedVersion;
  const templatesChanged = hasTemplateChanges(templateChanges);
  // File của các mẫu mới: chọn là tải lên chỗ tạm ngay
  const templateFiles = useMemo(() => stagedTemplateFiles(templateChanges), [templateChanges]);
  const timeChanged = timeForm !== null;
  const dirty = editingSelected || statusChanged || templatesChanged || timeChanged;

  // Cấu hình thời gian: đã lưu (loại đơn mới thì chưa có gì; đang tải thì null), các phiên bản chọn được làm phiên bản tự mở
  const savedTimeSettings = isNew ? EMPTY_FORM_TYPE_TIME_SETTINGS : (timeSettingsQuery.data ?? null);
  const autoOpenChoices: AutoOpenVersionChoice[] = useMemo(
    () => (isNew ? [{ version: 1, status: 'draft' }] : versions.map(({ version, status }) => ({ version, status }))),
    [isNew, versions],
  );
  const savedVersionNumbers = useMemo(() => autoOpenChoices.map((choice) => choice.version), [autoOpenChoices]);
  const baseTimeForm = useMemo(
    () => formOfTimeSettings(savedTimeSettings ?? EMPTY_FORM_TYPE_TIME_SETTINGS, savedVersionNumbers[0] ?? 1),
    [savedTimeSettings, savedVersionNumbers],
  );
  const shownTimeForm = timeForm ?? baseTimeForm;
  const timeIssues = useMemo(
    () => (showTimeIssues && timeForm && savedTimeSettings ? timeSettingsIssues(timeForm, savedVersionNumbers, savedTimeSettings, vietnamTimeOf(new Date())) : []),
    [showTimeIssues, timeForm, savedTimeSettings, savedVersionNumbers],
  );

  /**
   * Sửa cấu hình thời gian; sửa về đúng như đã lưu thì coi như không còn thay đổi.
   * @param nextTimeForm  các ô mới của khung Cấu hình thời gian
   */
  const changeTimeForm = (nextTimeForm: TimeSettingsForm) => setTimeForm(sameTimeSettings(nextTimeForm, baseTimeForm) ? null : nextTimeForm);

  // Lỗi của bản soạn (chỉ sau khi đã bấm Lưu); mã đơn so với các loại đơn khác trong danh sách đã tải
  const otherPrefixes = useMemo(
    () => (formTypesQuery.data ?? []).filter((formType) => formType.id !== managed?.id).map((formType) => formType.prefix),
    [formTypesQuery.data, managed?.id],
  );
  const issues = useMemo(
    () => (showIssues && !isLockedVersion ? validateFormTypeDraft(shownDraft, otherPrefixes) : []),
    [showIssues, isLockedVersion, shownDraft, otherPrefixes],
  );
  const invalidTargets = useMemo(() => new Set(issues.flatMap((issue) => (issue.target ? [issue.target] : []))), [issues]);

  /**
   * Sửa bản soạn của phiên bản đang xem. Phiên bản Nháp: sửa thẳng. Phiên bản đã khóa (chưa có phiên bản nào đang soạn):
   * chép ra phiên bản mới ở trạng thái Nháp rồi sửa trên đó, chuyển sang xem phiên bản mới.
   * @param changeDraft  hàm nhận bản cũ, trả bản mới
   */
  const editDraft = (changeDraft: (current: FormTypeDraft) => FormTypeDraft) => {
    if (contentLocked) return;
    if (editingSelected) {
      // Bản đang sửa có thể vừa bị bỏ (sửa về đúng như lúc đầu) mà trang chưa kịp vẽ lại, vd bộ gõ tiếng Việt
      // xóa "d" rồi chèn "Đ" liền nhau: khi đó sửa tiếp trên bản ngay trước, không bỏ mất chữ vừa gõ,
      // và xem lại phiên bản của bản đó (lúc bị bỏ, phiên bản mới chép ra đã chuyển về phiên bản gốc)
      setEdit((current) => {
        const latestEdit = current ?? edit;
        return latestEdit && { ...latestEdit, draft: changeDraft(latestEdit.draft) };
      });
      setSelectedVersion(edit.version);
      return;
    }
    if (isNew || selectedSaved?.status === 'draft') {
      setEdit({
        version: selectedVersion,
        isNewVersion: isNew,
        baseVersion: null,
        baseDraft: shownDraft,
        draft: changeDraft(shownDraft),
      });
      return;
    }
    const newVersion = latestVersionNumber + 1;
    const copiedDraft: FormTypeDraft = { ...shownDraft, status: 'draft' };
    setEdit({
      version: newVersion,
      isNewVersion: true,
      baseVersion: selectedVersion,
      baseDraft: copiedDraft,
      draft: changeDraft(copiedDraft),
    });
    setSelectedVersion(newVersion);
    setStatusChange(null);
  };
  const setSections = (changeSections: (sections: FormSection[]) => FormSection[]) =>
    editDraft((current) => ({
      ...current,
      sections: changeSections(current.sections),
    }));

  /**
   * Chọn trạng thái: phiên bản đã khóa thì ghi nhận để Lưu đổi trạng thái; phiên bản Nháp thì là một phần của bản soạn.
   * @param status  trạng thái mới
   */
  const changeStatus = (status: FormTypeStatus) => {
    if (isLockedVersion) {
      setStatusChange(status === selectedSaved.status ? null : { version: selectedVersion, status });
      return;
    }
    editDraft((current) => ({ ...current, status }));
  };

  /**
   * Làm một việc với phần ở vị trí index.
   * @param index   vị trí phần
   * @param action  đưa lên, đưa xuống (phần đó nháy lên để không mất dấu), xóa
   */
  const actOnSection = (index: number, action: SectionAction) => {
    if (action === 'delete') {
      setSections((sections) => removeAt(sections, index));
      return;
    }
    setSections((sections) => moveItem(sections, index, action === 'moveUp' ? index - 1 : index + 1));
    flash([sectionFlashKey(shownDraft.sections[index]!.id)], true);
  };

  /** Thêm phần mới ở cuối (có sẵn một câu hỏi trống), đưa con trỏ vào ô tiêu đề phần. */
  const addSection = () => {
    const section = newSection();
    setSections((sections) => [...sections, section]);
    setFocusTarget({ sectionId: section.id, questionId: null });
  };

  /**
   * Chuyển giữa Soạn, Xem trước và Thống kê, về đầu trang. Bỏ đích đưa con trỏ, để quay lại tab Soạn không nhảy về ô vừa thêm lần trước.
   * @param mode  chế độ muốn mở
   */
  const changeEditorMode = (mode: EditorMode) => {
    setEditorMode(mode);
    setFocusTarget({ sectionId: null, questionId: null });
    window.scrollTo({ top: 0 });
  };

  /**
   * Xem một phiên bản khác. Trạng thái mới chọn cho phiên bản đã khóa (chưa lưu) thì bỏ.
   * @param version  số phiên bản
   */
  const selectVersion = (version: number) => {
    setSelectedVersion(version);
    setStatusChange(null);
    setShowIssues(false);
    setFocusTarget({ sectionId: null, questionId: null });
  };

  /**
   * Lưu (về tab Soạn): kiểm tra xong thì chờ 10 giây (Hoàn tác được) rồi gửi lần lượt từng phần có thay đổi;
   * một phần lỗi thì báo và dừng, các thay đổi chưa lưu vẫn giữ:
   * 1. Phiên bản đã khóa: đổi trạng thái (mở thì phiên bản đang mở khác tự đóng).
   * 2. Phiên bản Nháp / loại đơn mới: kiểm tra bản soạn (còn lỗi: tô đỏ, liệt kê, đưa con trỏ tới ô lỗi đầu tiên, không lưu gì)
   *    rồi tạo loại đơn, thêm phiên bản mới, hoặc lưu đè phiên bản Nháp.
   * 3. Cấu hình thời gian (loại đơn mới thì sau khi đã tạo). Còn lỗi thì kiểm tra ngay từ đầu, mở khung Cấu hình thời gian, không lưu gì.
   * 4. Mẫu xuất file: file mới đã tải lên chỗ tạm từ lúc chọn (Hoàn tác thì giữ); gửi mọi thay đổi kèm mã tệp tạm trong một lần
   *    (loại đơn mới thì sau khi đã tạo).
   */
  const save = async () => {
    setEditorMode('edit');
    const contentChanged = !isLockedVersion && (editingSelected || isNew);
    if (!contentChanged && !statusChanged && !templatesChanged && !timeChanged) {
      toast('Không có thay đổi để lưu.', 'info');
      return;
    }

    // Kiểm tra bản soạn trước khi gửi
    if (contentChanged) {
      setShowIssues(true);
      const draftIssues = issueMessages(validateFormTypeDraft(shownDraft, otherPrefixes));
      if (draftIssues.length) {
        const otherCount = draftIssues.length - 1;
        toast(`${draftIssues[0]}${otherCount ? ` (còn ${otherCount} lỗi khác, xem các ô tô đỏ)` : ''}`, 'error');
        setTimeout(focusFirstIssue);
        return;
      }
    }

    // Kiểm tra cấu hình thời gian trước khi gửi
    if (timeForm) {
      if (!savedTimeSettings) {
        toast(FORM_TYPE_TIME_MESSAGES.notLoaded, 'info');
        return;
      }
      const timeMessages = issueMessages(timeSettingsIssues(timeForm, savedVersionNumbers, savedTimeSettings, vietnamTimeOf(new Date())));
      if (timeMessages.length) {
        setShowTimeIssues(true);
        setOpenDockPanel('time');
        const otherCount = timeMessages.length - 1;
        toast(`${timeMessages[0]}${otherCount ? ` (còn ${otherCount} lỗi khác, xem khung Cấu hình thời gian)` : ''}`, 'error');
        return;
      }
    }

    undoable.run({
      key: undoKey,
      message: isNew ? `Tạo loại đơn ${shownDraft.name.trim()}` : `Lưu loại đơn ${versions[0]!.name}`,
      perform: send,
    });
    // File mẫu tải lỗi từ lúc chọn thì tải lại ngay trong lúc chờ
    startUploads(templateFiles);
  };

  /** Gửi các phần có thay đổi (hết 10 giây chờ của save). */
  const send = async () => {
    const contentChanged = !isLockedVersion && (editingSelected || isNew);

    // 1. Trạng thái của phiên bản đã khóa
    if (statusChanged && statusChange && selectedSaved) {
      const { version, status } = statusChange;
      try {
        await setVersionStatus.mutateAsync({ version, status });
      } catch (error) {
        toast(error instanceof Error ? error.message : String(error), 'error');
        return;
      }
      setStatusChange(null);
      const statusMessage = {
        draft: FORM_TYPE_MESSAGES.revertedToDraft(selectedSaved.name, version),
        open: FORM_TYPE_MESSAGES.opened(selectedSaved.name, version, otherOpenVersion),
        closed: FORM_TYPE_MESSAGES.closed(selectedSaved.name, version),
      }[status];
      toast(statusMessage, 'success');
    }

    // 2. Nội dung: tạo loại đơn, thêm phiên bản mới, hoặc lưu đè phiên bản Nháp
    let savedFormTypeId = formTypeId;
    let savedVersion: number | null = null;
    if (contentChanged) {
      const target: SaveFormTypeVersionTarget = isNew
        ? { kind: 'createFormType' }
        : edit?.isNewVersion
          ? { kind: 'addVersion', formTypeId }
          : { kind: 'saveDraft', formTypeId, version: selectedVersion };
      try {
        const savedFormType = await saveVersion.mutateAsync({ target, saveRequest: toSaveRequest(shownDraft) });
        savedFormTypeId = savedFormType.id;
        savedVersion = target.kind === 'saveDraft' ? selectedVersion : savedFormType.versions[0]!.version;
      } catch (error) {
        toast(error instanceof Error ? error.message : String(error), 'error');
        return;
      }
      const name = shownDraft.name.trim();
      discardUnsavedEdit(formTypeId);
      setEdit(null);
      setShowIssues(false);
      toast(
        shownDraft.status === 'open'
          ? FORM_TYPE_MESSAGES.opened(name, savedVersion, otherOpenVersion)
          : FORM_TYPE_MESSAGES.saved(name, savedVersion, FORM_TYPE_STATUS_LABEL.draft),
        'success',
      );
    }

    // 3. Cấu hình thời gian. Lỗi thì giữ các thay đổi (loại đơn vừa tạo thì chuyển sang giữ theo mã mới) để bấm Lưu lại
    if (timeForm) {
      try {
        await saveTimeSettings.mutateAsync({ formTypeId: savedFormTypeId, saveRequest: toSaveTimeSettingsRequest(timeForm) });
        keepTimeChanges(formTypeId, null);
        setTimeForm(null);
        setShowTimeIssues(false);
        if (!contentChanged && !statusChanged) toast(FORM_TYPE_TIME_MESSAGES.saved(versions[0]?.name ?? shownDraft.name.trim()), 'success');
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        toast(contentChanged || statusChanged ? FORM_TYPE_TIME_MESSAGES.notSaved(reason) : reason, 'error');
        if (isNew) {
          keepTimeChanges(savedFormTypeId, timeForm);
          keepTimeChanges(formTypeId, null);
        }
      }
    }

    // 4. Mẫu xuất file. Lỗi thì giữ các thay đổi (loại đơn vừa tạo thì chuyển sang giữ theo mã mới) để bấm Lưu lại
    if (templatesChanged) {
      try {
        await sendTemplateChanges(templateChanges, (changes) => saveTemplates.mutateAsync({ formTypeId: savedFormTypeId, changes }));
        discardTemplateChanges(formTypeId);
        setTemplateChanges(NO_TEMPLATE_CHANGES);
        if (!contentChanged && !statusChanged) toast(EXPORT_MESSAGES.saved, 'success');
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        toast(contentChanged || statusChanged ? EXPORT_MESSAGES.notSaved(reason) : reason, 'error');
        if (isNew) {
          keepTemplateChanges(savedFormTypeId, templateChanges);
          discardTemplateChanges(formTypeId);
        }
      }
    }

    // Loại đơn mới: mở trình soạn của loại đơn vừa tạo; còn lại xem phiên bản vừa lưu
    if (!mountedRef.current) return;
    if (isNew) navigate(formTypeEditorPath(savedFormTypeId), { replace: true, state: location.state });
    else if (savedVersion !== null) setSelectedVersion(savedVersion);
  };

  /** Bỏ thay đổi (cả thay đổi về mẫu xuất file, cấu hình thời gian): về bản đã lưu; đang soạn phiên bản mới (chưa lưu) thì quay về phiên bản đã chép ra. */
  const discardChanges = () => {
    if (edit?.isNewVersion) setSelectedVersion(edit.baseVersion ?? versions[0]?.version ?? 1);
    discardUnsavedEdit(formTypeId);
    discardTemplateChanges(formTypeId);
    keepTimeChanges(formTypeId, null);
    setEdit(null);
    setTemplateChanges(NO_TEMPLATE_CHANGES);
    setTimeForm(null);
    setStatusChange(null);
    setShowIssues(false);
    setShowTimeIssues(false);
    toast(FORM_TYPE_MESSAGES.discarded, 'info');
  };

  /** Xóa phiên bản Nháp đang xem (menu ⋯, chỉ khi loại đơn còn phiên bản khác): chờ 10 giây rồi xóa, xong xem phiên bản mới nhất còn lại. */
  const removeDraftVersion = () => {
    if (!selectedSaved) return;
    const { version, name } = selectedSaved;
    undoable.run({
      key: undoKey,
      message: `Xóa phiên bản nháp ${version} của ${name}`,
      perform: async () => {
        const remaining = await deleteVersion.mutateAsync(version);
        discardUnsavedEdit(formTypeId);
        if (!remaining) return;
        toast(FORM_TYPE_MESSAGES.draftDeleted(version), 'success');
        setEdit(null);
        setSelectedVersion(remaining.versions[0]!.version);
      },
    });
  };

  /** Xóa loại đơn kèm mọi phiên bản và mọi đơn đã nộp theo (menu ⋯): chờ 10 giây rồi xóa, xong về trang Quản lí loại đơn. */
  const removeFormType = () => {
    if (!managed) return;
    const name = versions[0]!.name;
    undoable.run({
      key: undoKey,
      message: managed.formCount > 0 ? `Xóa loại đơn ${name} và ${managed.formCount} đơn` : `Xóa loại đơn ${name}`,
      perform: async () => {
        await deleteFormType.mutateAsync();
        discardUnsavedEdit(formTypeId);
        discardTemplateChanges(formTypeId);
        keepTimeChanges(formTypeId, null);
        toast(FORM_TYPE_MESSAGES.deleted(name), 'success');
        if (mountedRef.current) navigate(PAGE_PATH.formTypes, { replace: true });
      },
    });
  };

  /** Tạo bản sao (menu ⋯): mở trình soạn loại đơn mới với nội dung phiên bản đang xem, chưa lưu; nút quay lại về loại đơn này. */
  const copyFormType = () => {
    const name = shownDraft.name;
    startNewFormType(copyFormTypeDraft(shownDraft));
    navigate(formTypeEditorPath(NEW_FORM_TYPE_ID), { state: { previousPageLabel: `loại đơn ${name}` } satisfies ReturnState });
    toast(FORM_TYPE_MESSAGES.copied(name), 'info');
  };

  // Các phiên bản để chọn: phiên bản mới đang soạn (chưa lưu) đứng đầu, rồi các phiên bản đã lưu, mới trước.
  // Phiên bản đang sửa dở thì ghi tên theo bản đang sửa.
  const versionChoices: VersionChoice[] = [
    ...(edit?.isNewVersion && !isNew
      ? [
          {
            version: edit.version,
            name: edit.draft.name,
            prefix: edit.draft.prefix,
            description: edit.draft.description,
            status: edit.draft.status,
            unsaved: true,
          },
        ]
      : []),
    ...versions.map((version) => {
      const editedDraft = edit?.version === version.version ? edit.draft : null;
      const pendingStatus = statusChange?.version === version.version ? statusChange.status : null;
      return {
        version: version.version,
        name: editedDraft?.name ?? version.name,
        prefix: managed?.prefix ?? '',
        description: editedDraft?.description ?? version.description,
        status: pendingStatus ?? editedDraft?.status ?? version.status,
        unsaved: editedDraft !== null || pendingStatus !== null,
      };
    }),
  ];
  const showsVersionPanel = !isNew;

  // Câu nhắc ở đầu trang. Tab Xem trước: báo đây là bản xem trước. Tab Soạn: về phiên bản đang xem
  // (phiên bản mới chép ra, phiên bản đã khóa sửa được bằng cách chép, hoặc chỉ xem được)
  let pageNotice: ReactNode = null;
  if (editorMode === 'preview') {
    pageNotice = (
      <p className={styles.previewNotice} role="note">
        Đây là bản xem trước, giống như người nộp đơn sẽ thấy. Bạn có thể thử điền nhưng không có gì được lưu.
      </p>
    );
  } else if (editorMode === 'edit' && editingSelected && edit.isNewVersion && edit.baseVersion !== null) {
    pageNotice = (
      <p className={styles.versionNotice}>
        <b>
          Phiên bản {edit.version} chép từ phiên bản {edit.baseVersion}, chưa lưu.
        </b>{' '}
        Phiên bản {edit.baseVersion} giữ nguyên. Lưu ở trạng thái Nháp để soạn tiếp lúc khác, hoặc Đang mở để mở luôn.
      </p>
    );
  } else if (editorMode === 'edit' && canStartNewVersion) {
    pageNotice = (
      <p className={styles.versionNotice}>
        <b>Phiên bản {selectedVersion} đã phát hành nên nội dung đã khóa.</b> Sửa bất kì chỗ nào sẽ tạo phiên bản {latestVersionNumber + 1} chép từ
        phiên bản này; phiên bản {selectedVersion} giữ nguyên.
      </p>
    );
  } else if (editorMode === 'edit' && contentLocked && draftInProgress !== null) {
    pageNotice = (
      <p className={styles.versionNotice}>
        <b>Phiên bản {selectedVersion} đã phát hành nên chỉ xem được.</b> Đang soạn phiên bản {draftInProgress}.{' '}
        <button type="button" className={styles.inlineLink} onClick={() => selectVersion(draftInProgress)}>
          Mở phiên bản {draftInProgress}
        </button>
      </p>
    );
  }
  const deletesWholeFormType = versions.length === 1;
  const isSaving =
    undoable.isPending(undoKey) || saveVersion.isPending || setVersionStatus.isPending || saveTemplates.isPending || saveTimeSettings.isPending || deleteVersion.isPending || deleteFormType.isPending;

  // Chọn file mẫu là tải lên chỗ tạm ngay; gỡ mẫu mới, Bỏ thay đổi thì máy chủ xóa. Rời trang thì giữ, vì thay đổi chưa lưu còn giữ file (quay lại Lưu tiếp được)
  useFormUploads(templateFiles, isSaving, false);

  return (
    <DraftIssuesContext.Provider value={invalidTargets}>
      <StickyHead kind="formType" className={styles.head}>
        {/* Tiêu đề chạy theo ô Tên loại đơn của phiên bản đang xem (chưa lưu cũng đổi); ô trống thì chỉ còn "Tạo loại đơn" / "Soạn loại đơn" */}
        <h1 className={styles.title}>{`${isNew ? 'Tạo' : 'Soạn'} loại đơn ${shownDraft.name.trim()}`.trim()}</h1>
        <div className={styles.headActions}>
          <div className={styles.tabs} role="tablist" aria-label="Chế độ">
            {EDITOR_MODES.filter(([mode]) => mode !== 'stats' || managed).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                role="tab"
                id={`editor-tab-${mode}`}
                aria-selected={editorMode === mode}
                aria-controls={`editor-panel-${mode}`}
                className={styles.tab}
                onClick={() => changeEditorMode(mode)}
              >
                {label}
              </button>
            ))}
          </div>
          {/* Menu ⋯: Phiên bản · Xuất danh sách đơn · Link nộp đơn · Tạo bản sao · đổi trạng thái · Xóa bản nháp · Xóa loại đơn (loại đơn mới chưa lưu chỉ có đổi trạng thái) */}
          <EditorMoreMenu
            managed={managed}
            versionPanel={versionPanel}
            selectedVersion={selectedVersion}
            status={shownStatus}
            statusChoices={statusChoices}
            onStatusChange={changeStatus}
            onCopy={copyFormType}
            onDeleteDraft={selectedSaved?.status === 'draft' && !deletesWholeFormType ? removeDraftVersion : null}
            onDelete={removeFormType}
          />
          {dirty && <span className={styles.dirty}>Chưa lưu</span>}
        </div>
      </StickyHead>

      {/* Khung câu nhắc: dài hết bề ngang trang, trên cả nội dung và khung Phiên bản (như khung thông báo ở trang chi tiết đơn) */}
      {pageNotice && <div className={styles.notices}>{pageNotice}</div>}

      {/* Nội dung soạn; khung Phiên bản đang nằm bên phải thì chia 2 cột */}
      <div className={`${styles.layout} ${showsVersionPanel && !versionPanel.isNarrow && versionPanel.isOpen ? styles.withSide : ''}`}>
        <div className={styles.main}>
          {/* Xem trước: dựng lại mỗi lần mở tab hoặc đổi phiên bản, nên luôn theo bản đang hiện và câu trả lời thử bắt đầu từ trống */}
          {editorMode === 'preview' && (
            <div id="editor-panel-preview" role="tabpanel" aria-labelledby="editor-tab-preview">
              <FormTypePreview key={selectedVersion} draft={shownDraft} />
            </div>
          )}

          {/* Thống kê: câu trả lời các đơn đã nộp, có bộ lọc riêng (không theo phiên bản đang xem) */}
          {editorMode === 'stats' && managed && (
            <div id="editor-panel-stats" role="tabpanel" aria-labelledby="editor-tab-stats">
              <FormTypeStatsPanel formTypeId={managed.id} versions={managed.versions} />
            </div>
          )}

          {/* Soạn: chỉ ẩn khi xem trước, thống kê; không bỏ khỏi trang */}
          <div id="editor-panel-edit" role="tabpanel" aria-labelledby="editor-tab-edit" className={styles.editor} hidden={editorMode !== 'edit'}>
            <FormTypeInfoCard
              draft={shownDraft}
              prefixLocked={managed?.prefixLocked ?? false}
              contentLocked={contentLocked}
              status={shownStatus}
              statusHint={statusHintOf(shownStatus, isLockedVersion, selectedSaved?.status ?? null, otherOpenVersion)}
              onChange={(changes) => editDraft((current) => ({ ...current, ...changes }))}
            />

            {/* Các phần: phiên bản chỉ xem được thì khóa mọi ô và nút bên trong */}
            <fieldset className={styles.sectionList} disabled={contentLocked}>
              {shownDraft.sections.map((section, index) => (
                <SectionEditor
                  key={section.id}
                  section={section}
                  index={index}
                  sectionCount={shownDraft.sections.length}
                  focusQuestionId={focusTarget.questionId}
                  autoFocus={section.id === focusTarget.sectionId}
                  onChange={(nextSection) => setSections((sections) => replaceAt(sections, index, nextSection))}
                  onAction={(action) => actOnSection(index, action)}
                  onMoveQuestion={(questionIndex, step) => setSections((sections) => moveQuestion(sections, index, questionIndex, step))}
                  onQuestionAdded={(questionId) => setFocusTarget({ sectionId: null, questionId })}
                />
              ))}

              {/* Nút thêm phần: ngay dưới phần cuối */}
              <div>
                <Button variant="primary" onClick={addSection}>
                  + Thêm phần
                </Button>
              </div>
            </fieldset>

            {/* Cấu hình thời gian, mẫu xuất đơn (Word) và danh sách đơn (Excel): ba ô của nút menu nổi ở góc phải dưới, mỗi ô mở một khung nổi
                (nằm trong phần Soạn nên tab Xem trước thì ẩn). Thuộc loại đơn (mọi phiên bản) nên không bị khóa theo phiên bản;
                thay đổi chờ bấm Lưu */}
            <EditorDock
              templates={{
                formTypeId: managed?.id ?? null,
                draft: exportDraft,
                version: selectedVersion,
                changes: templateChanges,
                onChangesChange: setTemplateChanges,
                saving: isSaving,
              }}
              timeSettings={{
                form: shownTimeForm,
                settingsQuery: isNew ? null : timeSettingsQuery,
                versionChoices: autoOpenChoices,
                issues: timeIssues,
                onFormChange: changeTimeForm,
                saving: isSaving,
                unsaved: timeChanged,
              }}
              openPanel={openDockPanel}
              onOpenPanelChange={setOpenDockPanel}
            />

            {/* Hàng nút dính đáy màn hình khi cuộn (như trang chi tiết đơn): Bỏ thay đổi · Lưu bên phải, chỉ hiện khi phiên bản đang xem có thay đổi.
                Xóa bản nháp, Xóa loại đơn nằm ở menu ⋯ */}
            {dirty && (
              <div className={styles.bottom} data-avoid-floating-button>
                <span className={styles.spacer} />
                <Button onClick={discardChanges} disabled={isSaving}>
                  Bỏ thay đổi
                </Button>
                <Button variant="primary" onClick={() => void save()} disabled={isSaving}>
                  {isSaving ? 'Đang lưu…' : 'Lưu'}
                </Button>
              </div>
            )}
          </div>
        </div>

        {showsVersionPanel && (
          <FormTypeVersionPanel panel={versionPanel} choices={versionChoices} selectedVersion={selectedVersion} onSelect={selectVersion} />
        )}
      </div>

    </DraftIssuesContext.Provider>
  );
}
