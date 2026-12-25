import { beforeEach, describe, expect, test, vi } from 'vitest';

const cancelUploads = vi.fn();
const checkFileText = vi.fn();

vi.mock('../../api/ocr', () => ({ checkFileText }));
vi.mock('../uploads/tempUploads', () => ({
  cancelUploads,
  withUploads: (_files: File[], task: (uploadIds: string[]) => Promise<unknown>) => task(['id-1']),
}));

const { cancelCheck, checkFile, isCheckingFiles } = await import('./fileChecking');

const file = new File(['x'], 'bang-diem.jpg');

describe('fileChecking', () => {
  beforeEach(() => {
    cancelUploads.mockReset();
    checkFileText.mockReset();
  });

  test('gỡ tệp trong lúc đo: dừng ngay không đợi máy chủ, bỏ tệp tạm, gửi đơn được', async () => {
    checkFileText.mockReturnValue(new Promise(() => undefined));
    const checking = checkFile(file);
    expect(isCheckingFiles()).toBe(true);
    cancelCheck(file);
    await expect(checking).rejects.toMatchObject({ name: 'AbortError' });
    expect(cancelUploads).toHaveBeenCalledWith([file]);
    expect(isCheckingFiles()).toBe(false);
  });

  test('đo lỗi: bỏ tệp tạm, ném lỗi của máy chủ', async () => {
    checkFileText.mockRejectedValue(new Error('máy chủ lỗi'));
    await expect(checkFile(file)).rejects.toThrow('máy chủ lỗi');
    expect(cancelUploads).toHaveBeenCalledWith([file]);
    expect(isCheckingFiles()).toBe(false);
  });
});
