import { beforeEach, describe, expect, test, vi } from 'vitest';

const cancelUploads = vi.fn();
const checkFileText = vi.fn();

vi.mock('../../api/ocr', () => ({ checkFileText }));
vi.mock('../uploads/tempUploads', () => ({
  cancelUploads,
  withUploads: (_files: File[], task: (uploadIds: string[]) => Promise<unknown>) => task(['id-1']),
}));

const { checkFile, isCheckingFiles } = await import('./fileChecking');

const file = new File(['x'], 'bang-diem.jpg');
/** Không dừng giữa chừng. */
const going = new AbortController().signal;

describe('fileChecking', () => {
  beforeEach(() => {
    cancelUploads.mockReset();
    checkFileText.mockReset();
  });

  test('gỡ tệp trong lúc đo: dừng ngay không đợi máy chủ, bỏ tệp tạm, gửi đơn được', async () => {
    checkFileText.mockReturnValue(new Promise(() => undefined));
    const stop = new AbortController();
    const checking = checkFile(file, stop.signal);
    expect(isCheckingFiles()).toBe(true);
    stop.abort();
    await expect(checking).rejects.toMatchObject({ name: 'AbortError' });
    expect(cancelUploads).toHaveBeenCalledWith([file]);
    expect(isCheckingFiles()).toBe(false);
  });

  test('không nhận thì bỏ tệp tạm; chỉ cảnh báo thì giữ', async () => {
    const page = { page: 1, kind: 'image', issues: [], warnings: [] };
    checkFileText.mockResolvedValue({ pages: [{ ...page, warnings: ['blurry'] }] });
    expect(await checkFile(file, going)).toMatchObject({ tone: 'warning' });
    expect(cancelUploads).not.toHaveBeenCalled();
    checkFileText.mockResolvedValue({ pages: [{ ...page, issues: ['tilted'] }] });
    expect(await checkFile(file, going)).toMatchObject({ tone: 'rejected' });
    expect(cancelUploads).toHaveBeenCalledWith([file]);
  });

  test('đo lỗi: bỏ tệp tạm, ném lỗi của máy chủ', async () => {
    checkFileText.mockRejectedValue(new Error('máy chủ lỗi'));
    await expect(checkFile(file, going)).rejects.toThrow('máy chủ lỗi');
    expect(cancelUploads).toHaveBeenCalledWith([file]);
    expect(isCheckingFiles()).toBe(false);
  });

  test('tệp câu khác đang dùng: không đạt, bị dừng cũng không bỏ tệp tạm', async () => {
    checkFileText.mockResolvedValue({ pages: [{ page: 1, kind: 'image', issues: ['tilted'], warnings: [] }] });
    expect(await checkFile(file, going, true)).toMatchObject({ tone: 'rejected' });
    await expect(checkFile(file, AbortSignal.abort(), true)).rejects.toMatchObject({ name: 'AbortError' });
    expect(cancelUploads).not.toHaveBeenCalled();
    expect(isCheckingFiles()).toBe(false);
  });
});
