/* Chạy một chương trình đọc chữ cài trong image (tesseract, pdftotext, pdftoppm; xem api/Dockerfile), đưa dữ liệu qua stdin, lấy kết quả ở stdout. */
import { spawn } from 'node:child_process';
import { Logger } from '@nestjs/common';
import { OCR_MESSAGES } from '@ulaw/shared';
import { ApiException } from '../common/api-exception';

/** Một lệnh chạy quá chừng này (mili giây) thì dừng. */
const COMMAND_TIMEOUT_MS = 30_000;

const logger = new Logger('OcrCommand');

/**
 * Chạy một chương trình, mỗi lần một nhân CPU (OMP_THREAD_LIMIT) để các việc khác của cổng không bị chậm.
 * @param program  tên chương trình
 * @param args     tham số
 * @param input    dữ liệu đưa qua stdin; không có: bỏ trống
 * @returns        những gì chương trình in ra stdout
 * @throws         ApiException 503 chưa cài chương trình, chạy quá lâu · 422 chương trình báo lỗi (tệp hỏng, không đọc được)
 */
export function runCommand(program: string, args: readonly string[], input?: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, { env: { ...process.env, OMP_THREAD_LIMIT: '1' }, timeout: COMMAND_TIMEOUT_MS });
    const output: Buffer[] = [];
    let errorText = '';
    child.stdout.on('data', (chunk: Buffer) => output.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => (errorText += chunk.toString()));

    // Chương trình thoát trước khi nhận hết dữ liệu: lỗi thật báo ở close / error
    child.stdin.on('error', () => undefined);
    child.on('error', (error) => {
      logger.error(`Không chạy được ${program}: ${error.message}`);
      reject(new ApiException(503, OCR_MESSAGES[503]));
    });
    child.on('close', (code) => {
      if (code === 0) return resolve(Buffer.concat(output));
      logger.warn(`${program} dừng (mã ${code}): ${errorText.trim()}`);
      // code null: bị dừng vì quá COMMAND_TIMEOUT_MS
      reject(code === null ? new ApiException(503, OCR_MESSAGES[503]) : new ApiException(422, OCR_MESSAGES[422]));
    });
    child.stdin.end(input);
  });
}
