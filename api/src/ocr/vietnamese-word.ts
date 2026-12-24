/* Một từ Tesseract đọc ra có phải từ thật không, không cần từ điển: âm tiết tiếng Việt chỉ ghép được từ một số ít âm đầu, vần và thanh.
   Dùng để biết chữ đọc ra có nát không (vd "GLÂY", "siÊ" không phải âm tiết nào). Từ có thật mà sai chỗ thì không biết được. */

/** Âm đầu, dài trước để khớp đúng ("ngh" trước "ng"); '' = không có âm đầu. */
const INITIALS = ['ngh', 'ch', 'gh', 'gi', 'kh', 'ng', 'nh', 'ph', 'qu', 'th', 'tr', 'b', 'c', 'd', 'đ', 'g', 'h', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'x', ''];

/** Mọi vần, không dấu thanh. */
const RIMES = new Set(
  (
    'a ac ach ai am an ang anh ao ap at au ay ă ăc ăk ăm ăn ăng ăp ăt â âc âm ân âng âp ât âu ây ' +
    'e ec em en eng eo ep et ê êch êm ên ênh êp êt êu i ia ich iêc iêm iên iêng iêp iêt iêu im in inh ip it iu ' +
    'o oa oac oach oai oam oan oang oanh oao oap oat oay oăc oăm oăn oăng oăt oc oe oen oeo oet oi om on ong ooc oong op ot ' +
    'ô ôc ôi ôm ôn ông ôp ôt ơ ơi ơm ơn ơp ơt u ua uân uâng uât uây uc uê uêch uênh ui um un ung uôc uôi uôm uôn uông uôt up ut uy uya uych uyên uyêt uynh uyt uyu uơ ' +
    'ư ưa ưc ưi ưm ưn ưng ươc ươi ươm ươn ương ươp ươt ươu ưt ưu y yêm yên yêng yêt yêu ynh'
  ).split(' '),
);

/** Dấu thanh sau khi tách khỏi chữ: huyền, sắc, ngã, hỏi, nặng. */
const TONE_MARKS = /[\u0300\u0301\u0303\u0309\u0323]/g;
/** Vần kết thúc bằng p, t, c, k, ch chỉ đi với thanh sắc hoặc nặng. */
const STOP_ENDING = /(?:p|t|c|k|ch)$/;
const SHARP_OR_HEAVY = /[\u0301\u0323]/;

/** Từ tiếng Anh ngắn hay gặp ở chứng chỉ (từ dài thì xét theo looksForeign). */
const SHORT_ENGLISH_WORDS = new Set('all and are as at be by for from has have her his is it its no not of on or our she the was with you'.split(' '));

/**
 * Từ viết thường có phải âm tiết tiếng Việt không.
 * @param word  từ viết thường, chỉ có chữ cái
 * @returns     true nếu ghép được từ âm đầu + vần + thanh
 */
export function isVietnameseSyllable(word: string): boolean {
  const decomposed = word.normalize('NFD');
  const tones = decomposed.match(TONE_MARKS) ?? [];
  if (tones.length > 1) return false;
  const base = decomposed.replace(TONE_MARKS, '').normalize('NFC');

  return INITIALS.some((initial) => {
    if (!base.startsWith(initial)) return false;
    // "gì", "gìn", "giếng": chữ i vừa thuộc âm đầu vừa thuộc vần
    const rest = base.slice(initial.length);
    const rimes = initial === 'gi' ? [rest, `i${rest}`] : [rest];
    return rimes.some((rime) => RIMES.has(rime) && (!STOP_ENDING.test(rime) || SHARP_OR_HEAVY.test(tones[0] ?? '')));
  });
}

/**
 * Từ không dấu trông như từ nước ngoài (vd chữ trên chứng chỉ tiếng Anh): đủ dài, có nguyên âm, và Tesseract đọc chắc.
 * @param word        từ viết thường
 * @param confidence  độ tự tin của từ (0–100)
 * @returns           true nếu coi như từ thật
 */
const looksForeign = (word: string, confidence: number) =>
  SHORT_ENGLISH_WORDS.has(word) || (/^[a-z]{4,}$/.test(word) && /[aeiouy]/.test(word) && confidence >= 80);

/**
 * Xét một từ Tesseract đọc ra.
 * @param text        từ, có thể kèm dấu câu
 * @param confidence  độ tự tin của từ (0–100)
 * @returns           true: từ thật · false: chữ nát · null: không xét (số, mã, chữ viết tắt, dấu câu)
 */
export function isRealWord(text: string, confidence: number): boolean | null {
  const words = text.normalize('NFC').match(/[\p{L}\p{N}]+/gu);
  // Chỉ có kí hiệu: một dấu câu thì bỏ qua, cả chuỗi kí hiệu là chữ nát
  if (!words) return [...text].length > 2 ? false : null;
  // Có số: ngày, mã môn, điểm
  if (/\p{N}/u.test(text)) return null;
  // Viết tắt: toàn chữ hoa không có nguyên âm (TP, HCM, MSSV)
  const letters = words.filter((word) => !/^[B-DF-HJ-NP-TV-XZĐ]+$/.test(word));
  if (!letters.length) return null;

  return letters.every((word) => {
    // Hoa thường lẫn lộn giữa từ ("siÊ") là chữ nát
    const [first = '', ...others] = word;
    const tail = others.join('');
    if (tail !== tail.toLowerCase() && word !== word.toUpperCase()) return false;
    const lower = (first + tail).toLowerCase();
    return isVietnameseSyllable(lower) || looksForeign(lower, confidence);
  });
}
