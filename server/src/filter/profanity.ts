import { normalizeVariants } from './normalize';
import { ALLOW_WORDS, EN_ALLOW_WORDS, EN_WORDS, INITIAL_WORDS, JA_ALLOW_WORDS, JA_WORDS, KO_DIGIT_WORDS, KO_WORDS } from './wordlist';

// 목록도 입력과 같은 정규화를 거쳐 둔다 (모듈 로드 시 1회)
const uniq = (arr: string[]) => [...new Set(arr.filter(Boolean))];
const KO = uniq(KO_WORDS.map((w) => normalizeVariants(w).ko));
const KO_DIGITS = uniq(KO_DIGIT_WORDS.map((w) => normalizeVariants(w).koDigits));
const ALLOW = uniq(ALLOW_WORDS.map((w) => normalizeVariants(w).ko));
const INITIALS = uniq(INITIAL_WORDS.map((w) => normalizeVariants(w).initials));
const EN = uniq(EN_WORDS.map((w) => normalizeVariants(w).en));
const EN_ALLOW = uniq(EN_ALLOW_WORDS.map((w) => normalizeVariants(w).en));
const JA = uniq(JA_WORDS.map((w) => normalizeVariants(w).ja));
const JA_ALLOW = uniq(JA_ALLOW_WORDS.map((w) => normalizeVariants(w).ja));

/** 정상 표현을 # 로 가린다 */
const mask = (s: string, allow: string[]) => allow.reduce((acc, a) => acc.split(a).join('#'), s);

/** 정상 표현을 먼저 가려서 그 안의 금칙어가 걸리지 않게 한다 */
function maskAllowed(s: string): string {
  for (const a of ALLOW) s = s.split(a).join('#');
  return s;
}

/** 금칙어가 있으면 (정규화된) 그 단어를, 없으면 null */
export function findProfanity(text: string): string | null {
  const v = normalizeVariants(text);
  const ko = maskAllowed(v.ko);
  const koDigits = maskAllowed(v.koDigits);

  for (const w of KO) if (ko.includes(w)) return w;
  for (const w of KO_DIGITS) if (koDigits.includes(w)) return w;
  for (const w of INITIALS) if (v.initials.includes(w)) return w;
  const en = mask(v.en, EN_ALLOW);
  for (const w of EN) if (en.includes(w)) return w;
  const ja = mask(v.ja, JA_ALLOW);
  for (const w of JA) if (ja.includes(w)) return w;
  return null;
}

export function hasProfanity(text: string): boolean {
  return findProfanity(text) !== null;
}
