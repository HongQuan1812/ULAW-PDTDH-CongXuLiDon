/* API giả: tệp tạm (tải lên ngay lúc bấm gửi, song song 10 giây Hoàn tác; form gửi kèm mã tệp tạm). */
import { delay, http, HttpResponse } from 'msw';
import { COMMON_MESSAGES, ENDPOINTS, UPLOAD_FILE_MAX_MB, UPLOAD_FORM_PARTS, UPLOAD_MESSAGES, type TempUpload } from '@ulaw/shared';
import { readSession, removeTempUpload, saveTempUpload } from '../db';
import { MOCK_DELAY_MS, api, apiError } from '../http';

export const uploadHandlers = [
  // Tải một tệp lên chỗ tạm: thiếu tệp 422, quá cỡ 413 (như máy chủ)
  http.post(api(ENDPOINTS.uploads.uploads), async ({ request }) => {
    await delay(MOCK_DELAY_MS);
    const session = await readSession();
    if (!session) return apiError(401, UPLOAD_MESSAGES[401]);
    const file = (await request.formData().catch(() => null))?.get(UPLOAD_FORM_PARTS.file);
    if (!(file instanceof File)) return apiError(422, UPLOAD_MESSAGES.fileRequired);
    if (file.size > UPLOAD_FILE_MAX_MB * 1024 * 1024) return apiError(413, COMMON_MESSAGES[413]);
    return HttpResponse.json<TempUpload>(saveTempUpload(session.user.id, file));
  }),

  // Bỏ một tệp tạm của mình: luôn 204
  http.delete(api(ENDPOINTS.uploads.upload), async ({ params }) => {
    await delay(MOCK_DELAY_MS);
    const session = await readSession();
    if (!session) return apiError(401, UPLOAD_MESSAGES[401]);
    removeTempUpload(session.user.id, String(params.uploadId));
    return new HttpResponse(null, { status: 204 });
  }),
];
