/* Ba số đo của app (độ tự tin, từ đúng cấu tạo, độ phủ chữ) cho chữ VietOCR đọc, bằng đúng hàm measurePage của app.
   Chạy trong container api dev: npx tsx measure_pages.mts <kết quả read_pages.json> <thư mục ảnh sạch> <tệp ra.json>
   Mỗi ô thành các từ: chia bề ngang ô theo số kí tự từng từ; độ tự tin của từ = xác suất VietOCR của ô × 100. */
import { readFileSync, writeFileSync } from 'node:fs';

const { measurePage } = await import('/app/api/src/ocr/measure-page.ts');

interface ReadCell { row: number; box: [number, number, number, number]; text: string; prob: number }

/**
 * Đổi các ô thành từ kiểu Tesseract để đưa vào measurePage.
 * @param cells  các ô đã đọc
 * @returns      các từ kèm khung, độ tự tin
 */
function cellsToWords(cells: ReadCell[]) {
  return cells.flatMap(({ row, box: [x0, y0, x1, y1], text, prob }) => {
    const parts = text.split(/\s+/).filter(Boolean);
    const total = parts.reduce((sum, part) => sum + [...part].length + 1, 0);
    let left = x0;
    return parts.map((part) => {
      const width = ((x1 - x0) * ([...part].length + 1)) / total;
      const word = { text: part, confidence: prob * 100, left: Math.round(left), top: y0, width: Math.max(1, Math.round(width)), height: y1 - y0, line: String(row) };
      left += width;
      return word;
    });
  });
}

const [resultFile, cleanDir, outFile] = process.argv.slice(2) as [string, string, string];
// Các cách tách: rows, mask (read_pages.py), cut, cut_ink, cut_loop, cut_sparse (read_cut.py); trang chưa có cách nào thì bỏ cách đó
const METHODS = ['rows', 'mask', 'cut', 'cut_ink', 'cut_loop', 'cut_sparse'] as const;
const pages = JSON.parse(readFileSync(resultFile, 'utf8')) as Record<string, Partial<Record<(typeof METHODS)[number], ReadCell[]>>>;
const measured: Record<string, Record<string, unknown>> = {};
for (const [name, page] of Object.entries(pages)) {
  const image = readFileSync(`${cleanDir}/${name}.png`);
  measured[name] = {};
  for (const method of METHODS) {
    const cells = page[method];
    if (cells) measured[name][method] = await measurePage(cellsToWords(cells), image);
  }
}
writeFileSync(outFile, JSON.stringify(measured));
console.log('xong', Object.keys(measured).length, 'trang');
