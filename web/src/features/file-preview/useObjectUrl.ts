/* Đường dẫn tạm (blob:) cho nội dung tệp trong trình duyệt: ảnh, ghi âm, video. */
import { useEffect, useState } from 'react';

/**
 * Đường dẫn tạm của một nội dung, thu hồi khi đổi nội dung hoặc đóng.
 * @param blob  nội dung tệp; chưa có: undefined
 * @returns     đường dẫn blob:; lần vẽ đầu, chưa có nội dung: null
 */
export function useObjectUrl(blob: Blob | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return setUrl(null);
    const created = URL.createObjectURL(blob);
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [blob]);
  return url;
}
