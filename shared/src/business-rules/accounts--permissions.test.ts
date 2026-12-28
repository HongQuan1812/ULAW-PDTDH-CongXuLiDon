import { describe, expect, it } from 'vitest';
import { ROLE_IDS, SETTINGS_PAGES } from '../aux-schema/accounts--roles';
import { ROLES, can, canChangeAccountRole, canDeleteForm, canSeePage, canEditForm, canEditFormNote, canReceiveForm, canTransferForm } from './accounts--permissions';

describe('trang Cấu hình', () => {
  it('vai trò thấy một trang trong Cấu hình thì thấy cả trang Cấu hình', () => {
    for (const role of ROLE_IDS) {
      const pages: readonly string[] = ROLES[role].pages;
      if (SETTINGS_PAGES.some((page) => pages.includes(page))) expect(pages, role).toContain('settings');
    }
  });

  it('mọi vai trò đều vào được trang Giao diện', () => {
    for (const role of ROLE_IDS) expect(canSeePage(role, 'appearance'), role).toBe(true);
  });
});

describe('Người quản lí', () => {
  it('có mọi quyền, mọi trang của Người xử lí đơn', () => {
    for (const permission of ROLES.nguoiXuLiDon.permissions) expect(can('nguoiQuanLi', permission), permission).toBe(true);
    for (const page of ROLES.nguoiXuLiDon.pages) expect(canSeePage('nguoiQuanLi', page), page).toBe(true);
  });

  it('chỉ Người quản lí và Admin xem được Thống kê', () => {
    expect(can('nguoiQuanLi', 'viewStats')).toBe(true);
    expect(can('admin', 'viewStats')).toBe(true);
    expect(can('nguoiXuLiDon', 'viewStats')).toBe(false);
    expect(can('nguoiNopDon', 'viewStats')).toBe(false);
  });
});

describe('canTransferForm', () => {
  const handler = { email: 'thuha.pham.pdt@hcmulaw.edu.vn' };

  it('cán bộ có quyền transfer chuyển giao được đơn đã tiếp nhận chưa có kết quả, kể cả đơn người khác phụ trách', () => {
    (['xet', 'bs', 'bsg'] as const).forEach((status) => {
      expect(canTransferForm('nguoiXuLiDon', { status, handler })).toBe(true);
      expect(canTransferForm('admin', { status, handler })).toBe(true);
    });
  });

  it('không chuyển giao được đơn chưa tiếp nhận hoặc đã có kết quả', () => {
    (['nop', 'duyet', 'tc'] as const).forEach((status) => expect(canTransferForm('admin', { status, handler })).toBe(false));
  });

  it('không chuyển giao được đơn chưa có người xử lí', () => {
    expect(canTransferForm('admin', { status: 'xet', handler: null })).toBe(false);
  });

  it('người nộp đơn hoặc chưa đăng nhập thì không chuyển giao được', () => {
    expect(canTransferForm('nguoiNopDon', { status: 'xet', handler })).toBe(false);
    expect(canTransferForm(null, { status: 'xet', handler })).toBe(false);
  });
});

describe('canDeleteForm', () => {
  const student = { id: 'sv-1', email: 'sv1@hcmulaw.edu.vn', role: 'nguoiNopDon' as const };
  const staff = { id: 'cb-1', email: 'cb1@hcmulaw.edu.vn', role: 'nguoiXuLiDon' as const };
  const admin = { id: 'ad-1', email: 'ad1@hcmulaw.edu.vn', role: 'admin' as const };
  const applicant = { id: 'sv-1' };

  it('người nộp chỉ xóa được đơn của mình khi chưa được tiếp nhận', () => {
    expect(canDeleteForm(student, { status: 'nop', handler: null, applicant })).toBe(true);
    expect(canDeleteForm(student, { status: 'nop', handler: null, applicant: { id: 'sv-2' } })).toBe(false);
    expect(canDeleteForm(student, { status: 'nop' })).toBe(false);
    (['xet', 'bs', 'bsg', 'duyet', 'tc'] as const).forEach((status) => expect(canDeleteForm(student, { status, handler: staff, applicant })).toBe(false));
  });

  it('đơn chưa tiếp nhận của người khác: Admin xóa được, cán bộ khác thì không', () => {
    expect(canDeleteForm(staff, { status: 'nop', handler: null, applicant })).toBe(false);
    expect(canDeleteForm(admin, { status: 'nop', handler: null, applicant })).toBe(true);
    (['xet', 'bs', 'bsg'] as const).forEach((status) => expect(canDeleteForm(admin, { status, handler: staff, applicant })).toBe(false));
  });

  it('đơn đã có kết quả: người xử lí hoặc Admin xóa được', () => {
    (['duyet', 'tc'] as const).forEach((status) => {
      expect(canDeleteForm(staff, { status, handler: staff, applicant })).toBe(true);
      expect(canDeleteForm(staff, { status, handler: admin, applicant })).toBe(false);
      expect(canDeleteForm(admin, { status, handler: staff, applicant })).toBe(true);
    });
    expect(canDeleteForm(null, { status: 'duyet', handler: staff, applicant })).toBe(false);
  });
});

describe('canEditForm', () => {
  const student = { id: 'sv-1', role: 'nguoiNopDon' } as const;
  const staff = { id: 'cb-1', role: 'nguoiXuLiDon' } as const;
  const admin = { id: 'cb-3', role: 'admin' } as const;

  it('người nộp sửa được đơn của mình khi Đã nộp / Cần bổ sung / Đã bổ sung', () => {
    expect(canEditForm(student, { status: 'nop', applicantId: 'sv-1' })).toBe(true);
    expect(canEditForm(student, { status: 'bs', applicantId: 'sv-1' })).toBe(true);
    expect(canEditForm(student, { status: 'bsg', applicantId: 'sv-1' })).toBe(true);
  });

  it('đơn đã tiếp nhận hoặc có kết quả thì không ai sửa được', () => {
    expect(canEditForm(student, { status: 'xet', applicantId: 'sv-1' })).toBe(false);
    expect(canEditForm(admin, { status: 'duyet', applicantId: 'sv-1' })).toBe(false);
  });

  it('đơn người khác: chỉ Admin (editAnyForm) sửa được; chưa đăng nhập thì không', () => {
    expect(canEditForm(staff, { status: 'nop', applicantId: 'sv-1' })).toBe(false);
    expect(canEditForm(admin, { status: 'nop', applicantId: 'sv-1' })).toBe(true);
    expect(canEditForm(null, { status: 'nop', applicantId: 'sv-1' })).toBe(false);
  });
});

describe('canReceiveForm', () => {
  it('cán bộ có quyền receive tiếp nhận được đơn Đã nộp / Đã bổ sung', () => {
    expect(canReceiveForm('nguoiXuLiDon', 'nop')).toBe(true);
    expect(canReceiveForm('admin', 'bsg')).toBe(true);
  });

  it('đơn đã tiếp nhận, Cần bổ sung hoặc đã có kết quả thì không tiếp nhận được', () => {
    (['xet', 'bs', 'duyet', 'tc'] as const).forEach((status) => expect(canReceiveForm('admin', status)).toBe(false));
  });

  it('người nộp đơn và người chưa đăng nhập không tiếp nhận được', () => {
    expect(canReceiveForm('nguoiNopDon', 'nop')).toBe(false);
    expect(canReceiveForm(null, 'nop')).toBe(false);
  });
});

describe('canChangeAccountRole', () => {
  const admin = { id: 'cb-3', role: 'admin' } as const;

  it('Admin đổi được vai trò tài khoản khác, không đổi được vai trò của chính mình', () => {
    expect(canChangeAccountRole(admin, 'cb-1')).toBe(true);
    expect(canChangeAccountRole(admin, 'cb-3')).toBe(false);
  });

  it('vai trò không có quyền manageAccounts hoặc chưa đăng nhập thì không đổi được', () => {
    expect(canChangeAccountRole({ id: 'cb-1', role: 'nguoiXuLiDon' }, 'sv-1')).toBe(false);
    expect(canChangeAccountRole(null, 'sv-1')).toBe(false);
  });
});

describe('ghi chú nội bộ', () => {
  const note = { author: { id: 'cb-1' } };

  it('chỉ cán bộ (Người xử lí đơn, Admin) xem, viết được; người nộp đơn không', () => {
    expect(can('nguoiXuLiDon', 'internalNotes')).toBe(true);
    expect(can('admin', 'internalNotes')).toBe(true);
    expect(can('nguoiNopDon', 'internalNotes')).toBe(false);
  });

  it('chỉ người viết sửa, xóa được ghi chú của mình; Admin cũng không sửa ghi chú người khác', () => {
    expect(canEditFormNote({ id: 'cb-1', role: 'nguoiXuLiDon' }, note)).toBe(true);
    expect(canEditFormNote({ id: 'ad-1', role: 'admin' }, note)).toBe(false);
    expect(canEditFormNote({ id: 'cb-1', role: 'nguoiNopDon' }, note)).toBe(false);
    expect(canEditFormNote(null, note)).toBe(false);
  });
});
