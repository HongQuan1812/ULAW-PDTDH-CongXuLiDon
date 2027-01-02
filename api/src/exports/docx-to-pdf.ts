/* Đổi file Word đã điền dữ liệu sang PDF bằng LibreOffice (cài trong image, xem api/Dockerfile).
   Mỗi lần đổi dùng một thư mục tạm riêng (file vào, file ra, hồ sơ người dùng của LibreOffice: hai tiến trình chung hồ sơ thì tiến trình sau không chạy), xong thì xóa. */
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Logger } from '@nestjs/common';
import { EXPORT_MESSAGES } from '@ulaw/shared';
import { ApiException } from '../common/api-exception';

/** Một lần đổi quá chừng này (mili giây) thì dừng. Bình thường khoảng 1 giây. */
const CONVERT_TIMEOUT_MS = 60_000;

/** Số file đổi cùng lúc: mỗi tiến trình LibreOffice tốn khoảng 210 MB RAM. */
const MAX_RUNNING = 2;

const logger = new Logger('DocxToPdf');

/** Số lần đổi đang chạy, và các lần đang chờ tới lượt. */
let running = 0;
const waiting: (() => void)[] = [];

/**
 * Chờ tới lượt (tối đa MAX_RUNNING lần cùng lúc) rồi chạy.
 * @param convert  việc cần chạy
 * @returns        kết quả của việc đó
 */
async function inTurn<T>(convert: () => Promise<T>): Promise<T> {
  // Lần vừa xong nhường thẳng chỗ của nó cho lần đang chờ, nên running giữ nguyên
  if (running >= MAX_RUNNING) await new Promise<void>((resolve) => waiting.push(resolve));
  else running++;
  try {
    return await convert();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}

/**
 * Chạy LibreOffice đổi một file. Chạy thành nhóm tiến trình riêng, vì soffice mở thêm tiến trình con: quá giờ thì dừng cả nhóm.
 * @param workDir   thư mục tạm của lần đổi này
 * @param docxPath  file Word trong thư mục đó
 * @returns         chạy xong; có ra file hay không thì nơi gọi tự đọc
 * @throws          Error chưa cài LibreOffice, chạy quá lâu, LibreOffice báo lỗi
 */
function runLibreOffice(workDir: string, docxPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const profileUrl = pathToFileURL(path.join(workDir, 'profile')).href;
    const child = spawn('soffice', [`-env:UserInstallation=${profileUrl}`, '--headless', '--convert-to', 'pdf', '--outdir', workDir, docxPath], { detached: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let errorText = '';
    child.stderr.on('data', (chunk: Buffer) => (errorText += chunk.toString()));

    const timer = setTimeout(() => {
      try {
        if (child.pid) process.kill(-child.pid, 'SIGKILL');
      } catch {
        // tiến trình vừa tự tắt
      }
    }, CONVERT_TIMEOUT_MS);
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      // code null: bị dừng vì quá CONVERT_TIMEOUT_MS
      if (code === 0) resolve();
      else reject(new Error(code === null ? 'chạy quá lâu' : `mã ${code}: ${errorText.trim()}`));
    });
  });
}

/**
 * Đổi file Word sang PDF.
 * @param docx  nội dung file .docx
 * @returns     nội dung file PDF
 * @throws      ApiException 503 chưa cài LibreOffice, chạy quá lâu, không ra file
 */
export function docxToPdf(docx: Uint8Array): Promise<Buffer> {
  return inTurn(async () => {
    const workDir = await mkdtemp(path.join(tmpdir(), 'don-pdf-'));
    try {
      const docxPath = path.join(workDir, 'don.docx');
      await writeFile(docxPath, docx);
      await runLibreOffice(workDir, docxPath);
      return await readFile(path.join(workDir, 'don.pdf'));
    } catch (error) {
      logger.error(`Không đổi được Word sang PDF: ${String(error)}`);
      throw new ApiException(503, EXPORT_MESSAGES.pdfUnavailable);
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  });
}
