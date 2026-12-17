import { describe, expect, test } from 'vitest';
import { VALIDATION_MESSAGES } from '../validators';
import { UpdateProfileRequestSchema, profileCccdPath, profileFormsPath, profileMainStudentPath, profilePath } from './profile';

/** Lấy câu báo lỗi của ô nhập `field` sau khi kiểm tra `input`; không lỗi thì undefined. */
function errorOf(input: unknown, field: string): string | undefined {
  const result = UpdateProfileRequestSchema.safeParse(input);
  if (result.success) return undefined;
  return result.error.issues.find((issue) => issue.path[0] === field)?.message;
}

describe('UpdateProfileRequestSchema', () => {
  test('chấp nhận hồ sơ đầy đủ, hợp lệ', () => {
    const result = UpdateProfileRequestSchema.safeParse({
      name: 'Nguyễn Minh Anh',
      birthDate: '2004-05-20',
      cccd: '079206001234',
      phone: '0901234567',
    });
    expect(result.success).toBe(true);
  });

  test('chấp nhận CCCD để trống', () => {
    const result = UpdateProfileRequestSchema.safeParse({ name: 'Nguyễn Minh Anh', birthDate: '2004-05-20', cccd: '', phone: '0901234567' });
    expect(result.success).toBe(true);
  });

  test('báo lỗi khi ngày sinh để trống, không có thật hoặc sau hôm nay', () => {
    const valid = { name: 'Nguyễn Minh Anh', cccd: '', phone: '0901234567' };
    expect(errorOf({ ...valid, birthDate: '' }, 'birthDate')).toBe(VALIDATION_MESSAGES.birthDateRequired);
    expect(errorOf({ ...valid, birthDate: '2004-02-30' }, 'birthDate')).toBe(VALIDATION_MESSAGES.birthDate);
    expect(errorOf({ ...valid, birthDate: '2999-01-01' }, 'birthDate')).toBe(VALIDATION_MESSAGES.birthDate);
  });

  test('báo lỗi khi số điện thoại để trống', () => {
    expect(errorOf({ name: 'Nguyễn Minh Anh', birthDate: '2004-05-20', cccd: '', phone: '  ' }, 'phone')).toBe(VALIDATION_MESSAGES.phoneRequired);
  });

  test('cắt khoảng trắng đầu và cuối của mọi ô', () => {
    const result = UpdateProfileRequestSchema.parse({
      name: '  Nguyễn Minh Anh ',
      birthDate: ' 2004-05-20 ',
      cccd: ' 079206001234 ',
      phone: ' 0901234567 ',
    });
    expect(result).toEqual({ name: 'Nguyễn Minh Anh', birthDate: '2004-05-20', cccd: '079206001234', phone: '0901234567' });
  });

  test('báo lỗi khi họ tên chỉ có một chữ', () => {
    expect(errorOf({ name: 'Anh', birthDate: '2004-05-20', cccd: '', phone: '0901234567' }, 'name')).toBe(VALIDATION_MESSAGES.fullName);
  });

  test('báo lỗi khi CCCD nhập sai định dạng', () => {
    expect(errorOf({ name: 'Nguyễn Minh Anh', birthDate: '2004-05-20', cccd: '12345', phone: '0901234567' }, 'cccd')).toBe(VALIDATION_MESSAGES.cccd);
  });

  test('báo lỗi khi số điện thoại nhập sai định dạng', () => {
    expect(errorOf({ name: 'Nguyễn Minh Anh', birthDate: '2004-05-20', cccd: '', phone: '0201234567' }, 'phone')).toBe(VALIDATION_MESSAGES.phone);
  });

  test('báo lỗi khi thiếu ô', () => {
    expect(UpdateProfileRequestSchema.safeParse({ name: 'Nguyễn Minh Anh' }).success).toBe(false);
  });
});

describe('đường dẫn hồ sơ của người khác', () => {
  test('ghép id người dùng vào đường dẫn hồ sơ, CCCD đầy đủ, đơn đã nộp, MSSV chính', () => {
    expect(profilePath('sv-2')).toBe('/profile/sv-2');
    expect(profileCccdPath('sv-2')).toBe('/profile/sv-2/cccd');
    expect(profileFormsPath('sv-2')).toBe('/profile/sv-2/forms');
    expect(profileMainStudentPath('sv-2')).toBe('/profile/sv-2/main-student');
  });
});
