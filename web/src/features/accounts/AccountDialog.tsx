/* Hộp thoại "Tạo tài khoản mới" / "Sửa thông tin tài khoản", dùng chung một hộp ở mọi nơi:
   - nút "Sửa thông tin" ở trang Thông tin cá nhân (tài khoản của mình)
   - nút "+ Tạo tài khoản" và nút Sửa ở trang Quản lí tài khoản
   - nút "Sửa thông tin" ở trang thông tin người khác (quyền editApplicant)
   - hộp "Bổ sung thông tin" tự hiện khi hồ sơ của mình thiếu ô bắt buộc (RequiredProfilePrompt): không có nút Đóng, có nút Đăng xuất
   Hộp thay đổi theo VAI TRÒ người đang dùng, không theo trang: có quyền manageAccounts (Admin) thì có phần Vai trò
   (vai trò của chính mình bị khóa); vai trò khác không thấy phần Vai trò.
   Tạo: họ tên, email trường, vai trò bắt buộc; CCCD, SĐT không bắt buộc (người dùng tự điền khi đăng nhập lần đầu).
   Sửa: email không đổi được. Sửa tài khoản của mình lưu qua PUT /profile/me (vai trò nào cũng dùng được), tài khoản khác qua PUT /accounts/:userId.
   Bấm lưu thì hộp đóng, chờ 10 giây (Hoàn tác được) rồi mới gửi, lỗi thì hộp hiện lại. */
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  ACCOUNT_MESSAGES,
  CreateAccountRequestSchema,
  ROLES,
  ROLE_IDS,
  SCHOOL_EMAIL_DOMAINS,
  UpdateAccountRequestSchema,
  UpdateProfileRequestSchema,
  can,
  canChangeAccountRole,
  type Account,
  type CreateAccountRequest,
} from '@ulaw/shared';
import { useCreateAccount, useUpdateAccount } from '../../api/accounts';
import { useMyFullCccd, usePersonFullCccd, useUpdateProfile } from '../../api/profile';
import { Button } from '../../components/Button';
import { DateInput } from '../../components/DateInput';
import { Field, RequiredMark } from '../../components/Field';
import { LoadError, loadErrorMessage } from '../../components/LoadError';
import { useToast } from '../../components/Toast';
import { useAuth } from '../auth/useAuth';
import { useLogoutAction } from '../auth/useLogoutAction';
import { FormModal, useSendForm } from '../undo/FormModal';
import { useUndoable } from '../undo/UndoProvider';
import styles from './AccountDialog.module.css';

/** Câu báo khi sửa xong tài khoản của mình ("Đã cập nhật thông tin" khi sửa từ trang thông tin). */
const MY_PROFILE_UPDATED_TEXT = 'Đã cập nhật thông tin';

/* Sửa tài khoản: kiểm tra như máy chủ (UpdateAccountRequestSchema); ô email chỉ để xem nên nhận mọi chuỗi. */
const EDIT_FORM_SCHEMA = UpdateAccountRequestSchema.extend({ email: z.string() });
/* Sửa tài khoản của mình: ngày sinh, số điện thoại bắt buộc như PUT /profile/me (UpdateProfileRequestSchema). */
const EDIT_MINE_FORM_SCHEMA = EDIT_FORM_SCHEMA.extend({
  birthDate: UpdateProfileRequestSchema.shape.birthDate,
  phone: UpdateProfileRequestSchema.shape.phone,
});

interface AccountDialogProps {
  open: boolean;
  /** Tài khoản cần sửa; null = tạo tài khoản mới */
  account: Account | null;
  /** Gọi khi đóng (bấm Đóng, Esc, nền mờ, hoặc lưu xong) */
  onClose: () => void;
  /** Gọi sau khi tạo xong, kèm tài khoản vừa tạo (để bảng hiện tài khoản đó). Chỉ cần khi có thể tạo mới */
  onCreated?: (account: Account) => void;
  /** true: hộp "Bổ sung thông tin" bắt buộc điền (tài khoản của mình), không có nút Đóng */
  required?: boolean;
}

/**
 * Hộp thoại tạo / sửa tài khoản. Sửa tài khoản có CCCD thì tải số đầy đủ trước để điền sẵn (nơi mở hộp chỉ có số đã che).
 * @param props  xem AccountDialogProps
 * @returns      hộp thoại
 */
export function AccountDialog({ open, account, onClose, onCreated, required = false }: AccountDialogProps) {
  const { user } = useAuth();
  const isMine = account?.id === user.id;
  const hasCccd = account?.maskedCccd != null;

  // Số CCCD đầy đủ: của mình qua /profile/me/cccd (ai cũng xem được số của mình), của người khác qua /profile/:userId/cccd
  const myCccdQuery = useMyFullCccd(open && hasCccd && isMine);
  const personCccdQuery = usePersonFullCccd(account?.id ?? '', open && hasCccd && !isMine);
  const fullCccdQuery = isMine ? myCccdQuery : personCccdQuery;
  const fullCccdError = loadErrorMessage(fullCccdQuery);

  // Chờ số CCCD đầy đủ (nếu có CCCD) rồi mới vẽ form, để ô CCCD có sẵn giá trị đúng
  const cccdReady = !hasCccd || fullCccdQuery.isSuccess;

  return (
    <FormModal open={open} onClose={onClose} title={required ? 'Bổ sung thông tin' : account ? 'Sửa thông tin tài khoản' : 'Tạo tài khoản mới'}>
      {(close) => cccdReady ? (
        <AccountForm
          key={account?.id ?? 'new'}
          account={account}
          isMine={isMine}
          fullCccd={hasCccd ? (fullCccdQuery.data?.cccd ?? '') : ''}
          onClose={close}
          onCreated={onCreated}
          required={required}
        />
      ) : fullCccdError ? (
        <>
          <LoadError message={`${fullCccdError} Đóng hộp này rồi mở lại để tải lại.`} />
          <div className={styles.actions}>
            <Button onClick={close}>Đóng</Button>
          </div>
        </>
      ) : (
        <p className={styles.muted}>Đang tải…</p>
      )}
    </FormModal>
  );
}

/**
 * Form tạo / sửa tài khoản: Email · Họ và tên, Ngày sinh · Số CCCD, Số điện thoại · Vai trò (chỉ Admin).
 * @param account    tài khoản cần sửa; null = tạo mới
 * @param isMine     tài khoản đang sửa là của người đang đăng nhập
 * @param fullCccd   số CCCD đầy đủ hiện tại; "" nếu chưa có hoặc tạo mới
 * @param onClose    gọi khi bấm Đóng
 * @param onCreated  gọi sau khi tạo xong (không bắt buộc)
 * @param required   hộp "Bổ sung thông tin" bắt buộc: không có nút Đóng, thay bằng Đăng xuất
 * @returns          form
 */
function AccountForm({
  account,
  isMine,
  fullCccd,
  onClose,
  onCreated,
  required,
}: {
  account: Account | null;
  isMine: boolean;
  fullCccd: string;
  onClose: () => void;
  onCreated?: (account: Account) => void;
  required: boolean;
}) {
  const { user, role } = useAuth();
  const toast = useToast();
  const createAccount = useCreateAccount();
  const updateAccount = useUpdateAccount();
  const updateProfile = useUpdateProfile();
  const send = useSendForm();
  const undoable = useUndoable();
  const logout = useLogoutAction();

  // Phần Vai trò: chỉ người có quyền quản lí tài khoản thấy; vai trò của chính mình bị khóa (tránh tự khóa mình khỏi trang này)
  const showRole = can(role, 'manageAccounts');
  const roleLocked = account !== null && !canChangeAccountRole({ id: user.id, role }, account.id);

  // Tạo mới kiểm tra cả email; sửa thì email chỉ để xem (không gửi lên)
  const {
    register,
    handleSubmit,
    control,
    reset,
    setFocus,
    formState: { errors, isDirty },
  } = useForm<CreateAccountRequest>({
    resolver: zodResolver(isMine ? EDIT_MINE_FORM_SCHEMA : account ? EDIT_FORM_SCHEMA : CreateAccountRequestSchema),
    defaultValues: {
      name: account?.name ?? '',
      email: account?.email ?? '',
      role: account?.role ?? 'nguoiNopDon',
      birthDate: account?.birthDate ?? '',
      cccd: fullCccd,
      phone: account?.phone ?? '',
    },
  });

  // Form hiện ra (có thể sau lúc chờ tải số CCCD) thì đưa con trỏ vào ô Họ và tên
  useEffect(() => setFocus('name'), [setFocus]);

  // Ô CCCD và SĐT chỉ nhận chữ số: bỏ ký tự khác ngay khi gõ hoặc dán
  const digitsOnly = (event: { target: { value: string } }) => {
    event.target.value = event.target.value.replace(/\D/g, '');
  };

  // Hộp đóng, chờ 10 giây rồi gửi; lỗi (vd email / CCCD đã có tài khoản) thì hộp hiện lại, ghi lí do
  const onSubmit = handleSubmit((accountInput) => {
    const { email: _email, ...changes } = accountInput;
    send(() =>
      undoable.run(
        account && isMine
          ? {
              // Tài khoản của mình: họ tên, CCCD, SĐT (vai trò không đổi)
              key: `tai-khoan:${account.id}`,
              message: 'Sửa thông tin của bạn',
              perform: async () => {
                await updateProfile.mutateAsync({ name: changes.name, birthDate: changes.birthDate, cccd: changes.cccd, phone: changes.phone });
                toast(MY_PROFILE_UPDATED_TEXT, 'success');
              },
            }
          : account
          ? {
              key: `tai-khoan:${account.id}`,
              message: `Sửa tài khoản ${account.name}`,
              perform: async () => {
                const saved = await updateAccount.mutateAsync({ userId: account.id, accountInput: changes });
                toast(ACCOUNT_MESSAGES.saved(saved.name), 'success');
              },
            }
          : {
              key: `tai-khoan:moi:${accountInput.email}`,
              message: `Tạo tài khoản ${accountInput.name}`,
              perform: async () => {
                const created = await createAccount.mutateAsync(accountInput);
                toast(ACCOUNT_MESSAGES.created(created.name, ROLES[created.role].name), 'success');
                onCreated?.(created);
              },
            },
      ),
    );
  });

  /** Bỏ thay đổi: các ô về như lúc mở hộp (bỏ cả câu báo lỗi), con trỏ về ô Họ và tên. */
  const discardChanges = () => {
    reset();
    setFocus('name');
  };

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      {required && (
        <p className={styles.muted}>Bạn cần bổ sung họ và tên, ngày sinh và số điện thoại trước khi tiếp tục dùng cổng.</p>
      )}
      {!account && (
        <p className={styles.muted}>
          Người dùng đăng nhập bằng tài khoản Google của trường với email này. Ngày sinh, CCCD và số điện thoại có thể để trống, người dùng
          tự điền khi đăng nhập lần đầu.
        </p>
      )}

      <Field
        label="Email"
        required
        hint={account ? 'Lấy từ tài khoản Google, không sửa được' : 'Dùng để đăng nhập, không đổi được sau khi tạo'}
        error={errors.email?.message}
      >
        <input
          type="email"
          autoComplete="off"
          placeholder={`VD: ten@${SCHOOL_EMAIL_DOMAINS[0]}`}
          readOnly={!!account}
          aria-required="true"
          aria-invalid={!!errors.email}
          {...register('email')}
        />
      </Field>

      <div className={styles.grid2}>
        <Field label="Họ và tên" required hint="Ghi đầy đủ, có dấu, đúng như trên CCCD" error={errors.name?.message}>
          <input autoComplete={isMine ? 'name' : 'off'} aria-required="true" aria-invalid={!!errors.name} {...register('name')} />
        </Field>
        <Field label="Ngày sinh" required={isMine} error={errors.birthDate?.message}>
          <Controller
            control={control}
            name="birthDate"
            render={({ field }) => (
              <DateInput aria-required={isMine} aria-invalid={!!errors.birthDate} value={field.value} onValueChange={field.onChange} onBlur={field.onBlur} />
            )}
          />
        </Field>
      </div>

      <div className={styles.grid2}>
        <Field label="Số CCCD" error={errors.cccd?.message}>
          <input
            inputMode="numeric"
            maxLength={12}
            autoComplete="off"
            placeholder="VD: 079206001234"
            aria-invalid={!!errors.cccd}
            {...register('cccd', { onChange: digitsOnly })}
          />
        </Field>
        <Field label="Số điện thoại" required={isMine} error={errors.phone?.message}>
          <input
            inputMode="tel"
            maxLength={10}
            autoComplete={isMine ? 'tel' : 'off'}
            placeholder="VD: 0901234567"
            aria-required={isMine}
            aria-invalid={!!errors.phone}
            {...register('phone', { onChange: digitsOnly })}
          />
        </Field>
      </div>

      {/* Vai trò (chỉ Admin): chọn một; vai trò của chính mình bị khóa */}
      {showRole && (
        <fieldset className={styles.rolePick} disabled={roleLocked}>
          <legend>
            Vai trò
            <RequiredMark />
          </legend>
          {ROLE_IDS.map((roleId) => (
            <label key={roleId}>
              <input type="radio" value={roleId} {...register('role')} />
              <span>{ROLES[roleId].name}</span>
            </label>
          ))}
          {roleLocked && <p className={styles.roleHint}>Bạn không thể tự đổi vai trò của chính mình.</p>}
        </fieldset>
      )}

      {/* Góc dưới bên phải: chưa nhập / chưa sửa thì nút Đóng; đã nhập thì thay bằng Bỏ thay đổi · Tạo tài khoản / Lưu thay đổi.
          Hộp bắt buộc: không có Đóng, chưa sửa thì Đăng xuất; luôn có nút Lưu thay đổi */}
      <div className={styles.actions}>
        {isDirty ? (
          <Button variant="ghost" onClick={discardChanges}>
            Bỏ thay đổi
          </Button>
        ) : required ? (
          <Button variant="ghost" disabled={logout.isPending} onClick={logout.logOut}>
            Đăng xuất
          </Button>
        ) : (
          <Button onClick={onClose}>Đóng</Button>
        )}
        {(isDirty || required) && (
          <Button variant="primary" type="submit">
            {account ? 'Lưu thay đổi' : 'Tạo tài khoản'}
          </Button>
        )}
      </div>
    </form>
  );
}
