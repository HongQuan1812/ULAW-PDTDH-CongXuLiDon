import { describe, expect, it } from 'vitest';
import { ocrFileKind } from './ocr.service';

describe('ocrFileKind', () => {
  it('nhận loại tệp theo nội dung, không theo đuôi', () => {
    expect(ocrFileKind(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image');
    expect(ocrFileKind(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d]))).toBe('image');
    expect(ocrFileKind(Buffer.from('%PDF-1.7\n'))).toBe('pdf');
    expect(ocrFileKind(Buffer.from('PK\u0003\u0004'))).toBeNull();
    expect(ocrFileKind(undefined)).toBeNull();
  });
});
