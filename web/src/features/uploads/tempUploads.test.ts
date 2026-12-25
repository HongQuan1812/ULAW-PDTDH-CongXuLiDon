import { beforeEach, describe, expect, test, vi } from 'vitest';
import { UPLOAD_MESSAGES } from '@ulaw/shared';
import { ApiError } from '../../api/client';

/** Các lần tải giả: tệp, hàm báo xong / lỗi, đã hủy chưa. */
const requests: { file: File; finish: (id: string) => void; fail: (error: unknown) => void; aborted: boolean }[] = [];
const removed: string[] = [];

vi.mock('../../api/uploads', () => ({
  uploadTempFile: (file: File) => {
    let finish!: (id: string) => void;
    let fail!: (error: unknown) => void;
    const done = new Promise((resolve, reject) => {
      finish = (id) => resolve({ id, name: file.name, size: file.size });
      fail = reject;
    });
    const request = { file, finish, fail, aborted: false };
    requests.push(request);
    return {
      done,
      abort: () => {
        request.aborted = true;
        fail(new DOMException('Đã hủy tải lên', 'AbortError'));
      },
    };
  },
  removeTempUpload: (uploadId: string) => removed.push(uploadId),
}));

const { cancelUploads, sendWithUploads, startUploads, withUploads } = await import('./tempUploads');

/** Đợi các promise đang chạy xong một lượt. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const fileOf = (name: string) => new File(['x'], name);

describe('tempUploads', () => {
  beforeEach(() => {
    requests.length = 0;
    removed.length = 0;
  });

  test('tải tối đa 2 tệp cùng lúc; xong một tệp thì tải tệp đang chờ; gửi đợi đủ mã theo thứ tự', async () => {
    const files = [fileOf('a.pdf'), fileOf('b.pdf'), fileOf('c.pdf')];
    startUploads(files);
    expect(requests.map((request) => request.file.name)).toEqual(['a.pdf', 'b.pdf']);

    const send = vi.fn(async (uploadIds: string[]) => uploadIds.join(','));
    const sent = sendWithUploads(files, send);
    requests[0]!.finish('id-a');
    await settle();
    expect(requests.map((request) => request.file.name)).toEqual(['a.pdf', 'b.pdf', 'c.pdf']);
    requests[2]!.finish('id-c');
    requests[1]!.finish('id-b');
    expect(await sent).toBe('id-a,id-b,id-c');
    expect(send).toHaveBeenCalledTimes(1);
  });

  test('gửi lỗi rồi gửi lại: tệp đã tải không tải lại', async () => {
    const file = fileOf('a.pdf');
    startUploads([file]);
    requests[0]!.finish('id-1');
    await expect(sendWithUploads([file], () => Promise.reject(new ApiError(0, 'mất mạng')))).rejects.toThrow('mất mạng');
    expect(await sendWithUploads([file], async (uploadIds) => uploadIds)).toEqual(['id-1']);
    expect(requests).toHaveLength(1);
  });

  test('máy chủ báo tệp tạm hết hạn: tự tải lại rồi làm lại đúng một lần', async () => {
    const file = fileOf('b.pdf');
    startUploads([file]);
    requests[0]!.finish('id-cu');
    const task = vi.fn(async ([uploadId]: string[]) => {
      if (uploadId === 'id-cu') throw new ApiError(422, UPLOAD_MESSAGES.gone);
      return uploadId;
    });
    const done = withUploads([file], task);
    await settle();
    expect(requests).toHaveLength(2);
    requests[1]!.finish('id-moi');
    expect(await done).toBe('id-moi');
  });

  test('bỏ tệp: hủy tệp đang tải, máy chủ xóa tệp đã tải', async () => {
    const files = [fileOf('a.pdf'), fileOf('b.pdf')];
    startUploads(files);
    requests[0]!.finish('id-a');
    await settle();
    cancelUploads(files);
    expect(requests[1]!.aborted).toBe(true);
    expect(removed).toEqual(['id-a']);
  });

  test('bỏ tệp chưa tới lượt tải: việc đang đợi tệp đó dừng, không treo', async () => {
    const files = [fileOf('a.pdf'), fileOf('b.pdf'), fileOf('c.pdf')];
    startUploads(files);
    const task = vi.fn();
    const waiting = withUploads([files[2]!], task);
    cancelUploads([files[2]!]);
    await expect(waiting).rejects.toMatchObject({ name: 'AbortError' });
    expect(task).not.toHaveBeenCalled();
    cancelUploads(files);
  });

  test('bỏ tệp trong lúc máy chủ đang làm: máy chủ báo hết hạn thì không tải lại', async () => {
    const file = fileOf('a.pdf');
    startUploads([file]);
    requests[0]!.finish('id-a');
    await settle();
    const working = withUploads([file], async () => {
      cancelUploads([file]);
      throw new ApiError(422, UPLOAD_MESSAGES.gone);
    });
    await expect(working).rejects.toMatchObject({ name: 'AbortError' });
    expect(requests).toHaveLength(1);
  });
});
