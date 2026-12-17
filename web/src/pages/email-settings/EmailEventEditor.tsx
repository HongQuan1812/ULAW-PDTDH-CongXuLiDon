/* Thư của một lúc gửi trên trang Cấu hình email:
   công tắc "Gửi email", tiêu đề, nút chèn mã, nội dung (soạn có định dạng như trình soạn văn bản); xem trước bằng dữ liệu mẫu; gửi thư thử.
   Lúc gửi đang tắt: phần soạn và xem trước mờ đi và không bấm được, công tắc vẫn bấm được. */
import { useState } from 'react';
import {
  EMAIL_EVENT_RECIPIENT,
  EMAIL_MESSAGES,
  EMAIL_SAMPLE_RECIPIENT,
  EMAIL_SAMPLE_STAFF_RECIPIENT,
  EMAIL_SAMPLE_VALUES,
  isStaffEmailEvent,
  SendTestEmailRequestSchema,
  formLink,
  splitEmailTemplate,
  type EmailEventSetting,
  type EmailSender,
  type EmailTagValues,
} from '@ulaw/shared';
import { useSendTestEmail } from '../../api/email';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { Switch } from '../../components/Switch';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../features/auth/useAuth';
import { EmailComposer } from './EmailComposer';
import type { FieldErrors } from './EmailSettingsPage';
import { RichTextView } from '../../components/rich-text/RichTextView';
import styles from './EmailSettingsPage.module.css';

interface EmailEventEditorProps {
  /** thư của lúc gửi đang chọn (bản nháp) */
  event: EmailEventSetting;
  /** vị trí lúc gửi trong cấu hình, để tìm câu báo lỗi, vd 'events.1.subject' */
  eventIndex: number;
  /** người gửi (bản nháp), cho khung xem trước và thư thử */
  sender: EmailSender;
  /** địa chỉ gửi (từ cấu hình SMTP của máy chủ), cho khung xem trước */
  senderAddress: string;
  /** câu báo lỗi theo ô của cả cấu hình */
  fieldErrors: FieldErrors;
  /** sửa thư của lúc gửi này */
  onChange: (changes: Partial<EmailEventSetting>) => void;
}

/**
 * Phần soạn, xem trước và gửi thử thư của một lúc gửi.
 * @returns  hai mục: Soạn thư, Xem trước
 */
export function EmailEventEditor({ event, eventIndex, sender, senderAddress, fieldErrors, onChange }: EmailEventEditorProps) {
  const toast = useToast();
  const { user } = useAuth();
  const sendTestEmail = useSendTestEmail();
  const [testRecipient, setTestRecipient] = useState(user.email);
  const [testError, setTestError] = useState<string | null>(null);

  const subjectError = fieldErrors[`events.${eventIndex}.subject`];
  const bodyError = fieldErrors[`events.${eventIndex}.body`];
  // Dữ liệu mẫu; đường dẫn tới đơn theo địa chỉ trang đang mở (dev: localhost, bản thật: địa chỉ cổng), giống thư gửi đi
  const sampleValues: EmailTagValues = {
    ...EMAIL_SAMPLE_VALUES,
    link_don: formLink(window.location.origin, EMAIL_SAMPLE_VALUES.ma_don),
    chu_ki: sender.signature,
  };
  // Người nhận mẫu ở dòng "Tới": thư cho cán bộ gửi người xử lí mẫu, thư cho người nộp đơn gửi người nộp mẫu
  const isStaffEmail = isStaffEmailEvent(event.kind);
  const sampleRecipientName = isStaffEmail ? EMAIL_SAMPLE_VALUES.nguoi_xu_li : EMAIL_SAMPLE_VALUES.ho_ten;
  const sampleRecipientEmail = isStaffEmail ? EMAIL_SAMPLE_STAFF_RECIPIENT : EMAIL_SAMPLE_RECIPIENT;
  const recipientNote = isStaffEmail ? EMAIL_EVENT_RECIPIENT[event.kind] : 'email trên trang Thông tin cá nhân';
  // Lúc gửi đang tắt: làm mờ phần soạn, xem trước (kèm inert để không bấm, không gõ được)
  const dimmedClass = event.enabled ? '' : styles.dimmed;

  /** Gửi thư thử theo bản đang soạn; địa chỉ sai thì báo ngay dưới ô địa chỉ; máy chủ báo lỗi thì hiện toast. */
  const sendTest = async () => {
    setTestError(null);
    const parsed = SendTestEmailRequestSchema.safeParse({ to: testRecipient, sender, subject: event.subject, body: event.body });
    if (!parsed.success) {
      setTestError(parsed.error.issues[0]?.message ?? null);
      return;
    }
    try {
      const response = await sendTestEmail.mutateAsync(parsed.data);
      toast(response.message, 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : EMAIL_MESSAGES[422], 'error');
    }
  };

  return (
    <>
      <div className={styles.section}>
        <div className={styles.captionRow}>
          <p className={styles.caption}>Soạn thư</p>
          <div className={styles.sendToggle}>
            <span className={styles.sendNote}>{event.enabled ? `Gửi tới ${EMAIL_EVENT_RECIPIENT[event.kind]}` : 'Đang tắt, không gửi email'}</span>
            <Switch checked={event.enabled} onChange={(isEnabled) => onChange({ enabled: isEnabled })} label="Gửi email" labelBefore />
          </div>
        </div>

        <div className={`${styles.fields} ${dimmedClass}`} inert={!event.enabled}>
          <EmailComposer subject={event.subject} body={event.body} subjectError={subjectError} bodyError={bodyError} onChange={onChange} />
        </div>
      </div>

      <div className={`${styles.section} ${dimmedClass}`} inert={!event.enabled}>
        <p className={styles.caption}>
          Xem trước <span>· dữ liệu mẫu, phần đã thay được tô nền</span>
        </p>
        <div className={styles.mail}>
          <dl className={styles.mailHead}>
            <dt>Từ</dt>
            <dd>
              {sender.name} &lt;{senderAddress}&gt;
            </dd>
            <dt>Tới</dt>
            <dd>
              {sampleRecipientName} &lt;{sampleRecipientEmail}&gt; <span className={styles.toNote}>· {recipientNote}</span>
            </dd>
            <dt>Tiêu đề</dt>
            <dd className={styles.mailSubject}>
              <FilledText template={event.subject} values={sampleValues} highlight={false} />
            </dd>
          </dl>
          <div className={styles.mailBody}>
            <RichTextView value={event.body} renderText={(text) => <FilledText template={text} values={sampleValues} highlight />} />
          </div>
        </div>

        <div className={styles.testRow}>
          <Field label="Gửi thử tới" error={testError ?? undefined}>
            <input
              type="email"
              autoComplete="off"
              value={testRecipient}
              aria-invalid={!!testError}
              onChange={(changeEvent) => {
                setTestRecipient(changeEvent.target.value);
                setTestError(null);
              }}
            />
          </Field>
          <Button onClick={sendTest} disabled={sendTestEmail.isPending}>
            {sendTestEmail.isPending ? 'Đang gửi…' : 'Gửi email thử'}
          </Button>
        </div>
        <p className={styles.hint}>Email thử có chữ [Thử] ở đầu tiêu đề và dùng dữ liệu mẫu ở trên.</p>
      </div>
    </>
  );
}

/**
 * Tiêu đề / nội dung thư sau khi thay mã bằng dữ liệu mẫu.
 * @param template   chữ có mã
 * @param values     giá trị của từng mã
 * @param highlight  true: tô nền phần đã thay; mã lạ luôn tô đỏ
 * @returns          các đoạn chữ
 */
function FilledText({ template, values, highlight }: { template: string; values: EmailTagValues; highlight: boolean }) {
  return splitEmailTemplate(template, values).map((part, index) => {
    if (part.kind === 'unknown') {
      return (
        <mark key={index} className={styles.unknownTag} title="Mã này không có, thư sẽ giữ nguyên chữ này">
          {part.text}
        </mark>
      );
    }
    if (part.kind === 'filled' && highlight) {
      return (
        <mark key={index} className={styles.filledTag}>
          {part.text}
        </mark>
      );
    }
    return <span key={index}>{part.text}</span>;
  });
}
