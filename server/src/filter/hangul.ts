// 한글 음절/자모를 "호환 자모" 문자열로 풀어낸다. 예) "닭" → "ㄷㅏㄹㄱ"

const CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const JUNG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
const JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

const SYLLABLE_BASE = 0xac00;
const SYLLABLE_END = 0xd7a3;
const CHOSEONG_BASE = 0x1100; // 조합형 초성 (NFKC가 호환 자모를 여기로 바꾼다)
const JUNGSEONG_BASE = 0x1161;
const JONGSEONG_BASE = 0x11a8;
const COMPAT_JAMO_START = 0x3131;
const COMPAT_JAMO_END = 0x318e;

/** 겹받침/겹자음 분리 */
const SPLIT: Record<string, string> = {
  ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ',
};

/**
 * 우회용으로 자주 바꿔 쓰는 된소리 통일 ("씨발"→"시발", "씨빨"→"시발").
 * ㄲ→ㄱ과 모음 통일(ㅔ→ㅐ)은 "새기다/세끼"가 "새끼"로 걸리는 오탐 때문에 하지 않는다.
 */
const SIMILAR: Record<string, string> = {
  ㄸ: 'ㄷ', ㅃ: 'ㅂ', ㅆ: 'ㅅ', ㅉ: 'ㅈ',
};

const CONSONANTS = new Set(CHO.concat(JONG.filter(Boolean)));

export function isConsonant(ch: string): boolean {
  return CONSONANTS.has(ch);
}

export function isJamo(ch: string): boolean {
  const cp = ch.codePointAt(0)!;
  return cp >= COMPAT_JAMO_START && cp <= COMPAT_JAMO_END;
}

/** 자모 하나를 분리·통일한 문자열로 */
function canonicalJamo(j: string): string {
  const split = SPLIT[j] ?? j;
  return [...split].map((c) => SIMILAR[c] ?? c).join('');
}

/**
 * 문자 하나를 호환 자모 문자열로. 한글이 아니면 그대로 돌려준다.
 * standalone = 음절에 속하지 않은 낱자(초성체 "ㅅㅂ" 등)인지
 */
export function decomposeChar(ch: string): { jamo: string; standalone: boolean } {
  const cp = ch.codePointAt(0)!;
  if (cp >= SYLLABLE_BASE && cp <= SYLLABLE_END) {
    const idx = cp - SYLLABLE_BASE;
    const cho = Math.floor(idx / 588);
    const jung = Math.floor((idx % 588) / 28);
    const jong = idx % 28;
    return { jamo: canonicalJamo(CHO[cho]) + canonicalJamo(JUNG[jung]) + canonicalJamo(JONG[jong]), standalone: false };
  }
  if (cp >= CHOSEONG_BASE && cp < CHOSEONG_BASE + CHO.length) return { jamo: canonicalJamo(CHO[cp - CHOSEONG_BASE]), standalone: true };
  if (cp >= JUNGSEONG_BASE && cp < JUNGSEONG_BASE + JUNG.length) return { jamo: canonicalJamo(JUNG[cp - JUNGSEONG_BASE]), standalone: true };
  if (cp >= JONGSEONG_BASE && cp < JONGSEONG_BASE + JONG.length - 1) return { jamo: canonicalJamo(JONG[cp - JONGSEONG_BASE + 1]), standalone: true };
  if (cp >= COMPAT_JAMO_START && cp <= COMPAT_JAMO_END) return { jamo: canonicalJamo(ch), standalone: true };
  return { jamo: ch, standalone: false };
}
