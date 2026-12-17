/* Thẻ "Thông tin loại đơn" của trình soạn:
   tên loại đơn, mã đơn, mô tả ngắn của phiên bản đang xem, và trạng thái của phiên bản đó kèm câu giải thích.
   Trạng thái chỉ để xem: hiện đủ Nháp / Đang mở / Đã đóng, tô trạng thái đang chọn; đổi trạng thái ở menu ⋯ đầu trang (EditorMoreMenu).
   Thời gian xử lí tối đa thuộc loại đơn (mọi phiên bản) nên nằm ở khung Cấu hình thời gian (nút đồng hồ), không ở đây. */
import { FORM_TYPE_ISSUE_TARGET, FORM_TYPE_PREFIX_MAX, FORM_TYPE_PREFIX_MIN, FORM_TYPE_STATUSES, FORM_TYPE_STATUS_LABEL, type FormTypeStatus } from '@ulaw/shared';
import { Field } from '../../components/Field';
import { GrowingTextarea } from '../../features/form-renderer/GrowingTextarea';
import { useDraftIssues } from './draftIssues';
import { cleanPrefix, type FormTypeDraft } from './formTypeDraft';
import styles from './FormTypeEditor.module.css';

interface FormTypeInfoCardProps {
  draft: FormTypeDraft;
  /** Đã có phiên bản từng được mở: khóa ô mã đơn */
  prefixLocked: boolean;
  /** Không sửa được tên, mô tả (phiên bản đã khóa khi đang có phiên bản khác đang soạn) */
  contentLocked: boolean;
  /** Trạng thái đang chọn của phiên bản (chọn ở menu ⋯) */
  status: FormTypeStatus;
  /** Câu giải thích dưới các trạng thái */
  statusHint: string;
  /** Gọi với tên, mã đơn, mô tả đã đổi */
  onChange: (changes: Partial<Pick<FormTypeDraft, 'name' | 'prefix' | 'description'>>) => void;
}

/**
 * Thẻ thông tin chung của phiên bản đang xem.
 * @param props  xem FormTypeInfoCardProps
 * @returns      thẻ <section>
 */
export function FormTypeInfoCard({ draft, prefixLocked, contentLocked, status, statusHint, onChange }: FormTypeInfoCardProps) {
  const invalidTargets = useDraftIssues();
  return (
    <section className={styles.card} aria-labelledby="form-type-info-title">
      <div className={styles.cardHead}>
        <h2 id="form-type-info-title">Thông tin loại đơn</h2>
      </div>

      {/* Tên, mã đơn, mô tả */}
      <div className={styles.grid2}>
        <Field label="Tên loại đơn" required hint="Dùng ở mọi nơi: tiêu đề trang đơn, danh sách chọn loại đơn, bảng và thống kê">
          <GrowingTextarea
            className={styles.growing}
            value={draft.name}
            disabled={contentLocked}
            aria-invalid={invalidTargets.has(FORM_TYPE_ISSUE_TARGET.name) || undefined}
            placeholder="VD: Xin bảo lưu kết quả học tập"
            onValueChange={(name) => onChange({ name })}
          />
        </Field>
        <Field
          label="Mã đơn"
          required
          hint={
            prefixLocked
              ? 'Loại đơn đã phát hành nên không đổi được mã đơn'
              : `${FORM_TYPE_PREFIX_MIN}–${FORM_TYPE_PREFIX_MAX} chữ in hoa, đứng đầu mã mỗi đơn (vd XMR-2026-001-00001, 001 là phiên bản)`
          }
        >
          <input
            value={draft.prefix}
            placeholder="VD: BL"
            readOnly={prefixLocked}
            aria-invalid={invalidTargets.has(FORM_TYPE_ISSUE_TARGET.prefix) || undefined}
            onChange={(event) => onChange({ prefix: cleanPrefix(event.target.value) })}
          />
        </Field>
        <div className={styles.wide}>
          <Field label="Mô tả ngắn">
            <GrowingTextarea
              className={styles.growing}
              value={draft.description}
              placeholder="Làm rõ nội dung loại đơn"
              disabled={contentLocked}
              onValueChange={(description) => onChange({ description })}
            />
          </Field>
        </div>
      </div>

      {/* Trạng thái của phiên bản: chỉ để xem, đổi ở menu ⋯ */}
      <div className={styles.segment} role="group" aria-labelledby="form-type-status-title">
        <p id="form-type-status-title" className={styles.segmentTitle}>
          Trạng thái phiên bản
        </p>
        {FORM_TYPE_STATUSES.map((choice) => (
          <span key={choice} className={styles.segmentItem} aria-current={status === choice || undefined}>
            {FORM_TYPE_STATUS_LABEL[choice]}
          </span>
        ))}
        <span className={`${styles.hint} ${styles.segmentHint}`}>{statusHint}</span>
      </div>
    </section>
  );
}
