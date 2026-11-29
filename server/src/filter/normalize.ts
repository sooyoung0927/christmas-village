import { decomposeChar, isConsonant, isJamo } from './hangul';

/**
 * 금칙어 비교용 정규화.
 *
 * 한글은 자모로 완전히 푼 뒤 다시 음절로 묶어 "{ㅅㅣ}{ㅂㅏㄹ}" 같은 토큰열로 만든다.
 * - 공백·특수문자·숫자·영문 섞기:   한글 외 문자를 버리고 이어 붙인다 ("시 1 발" → 시발)
 * - 자모 분리:                     "ㅅㅣㅂㅏㄹ"도 다시 묶으면 "시발"
 * - 반복/늘여 쓰기:                 "시이이발" → "시발", 낱모음 "시ㅣㅣ발" → 제거
 * - 된소리 우회:                    ㅆ→ㅅ, ㅃ→ㅂ 등 (hangul.ts)
 * 음절 단위로 비교하므로 "조절"이 "좆"에, "새기다"가 "새끼"에 걸리는 오탐이 없다.
 */

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i', '|': 'i' };

/** 받침으로 쓸 수 있는 겹자음 (분리된 형태) */
const CLUSTERS = new Set(['ㄱㅅ', 'ㄴㅈ', 'ㄴㅎ', 'ㄹㄱ', 'ㄹㅁ', 'ㄹㅂ', 'ㄹㅅ', 'ㄹㅌ', 'ㄹㅍ', 'ㄹㅎ', 'ㅂㅅ']);

export interface Variants {
  /** 한글만 남긴 음절 토큰열 */
  ko: string;
  /** 한글 + 숫자 ("씨8" 같은 표현용) */
  koDigits: string;
  /** 영문만 (leet 치환, 반복 축약) */
  en: string;
  /** 음절에 붙지 않은 낱자음만 ("ㅅ.ㅂ" → "ㅅㅂ") */
  initials: string;
  /** 일본어: 가타카나→히라가나, 가나·한자만 남기고 장음·반복 축약 ("シ ネ", "しーーね" → "しね") */
  ja: string;
}

function isVowelJamo(ch: string): boolean {
  return isJamo(ch) && !isConsonant(ch);
}

/**
 * "시이발"처럼 같은 모음을 ㅇ으로 늘여 쓴 음절 제거 (음절 단위).
 * 받침 없는 음절 뒤에 받침 없는 "ㅇ+같은 모음" 음절이 오면 뺀다. ("고양이입양"의 "입"처럼 받침 있는 건 유지)
 */
function removeElongation(tokens: string[]): string[] {
  const out: string[] = [];
  for (const t of tokens) {
    const prev = out[out.length - 1];
    const isFiller = t.length === 2 && t[0] === 'ㅇ' && isVowelJamo(t[1]);
    if (isFiller && prev && isVowelJamo(prev[prev.length - 1]) && prev[prev.length - 1] === t[1]) continue;
    out.push(t);
  }
  return out;
}

function takeCoda(after: string[], max: number): number {
  if (max >= 2 && CLUSTERS.has(after[0] + after[1])) return 2;
  return max >= 1 ? 1 : 0;
}

/** 자모 배열 → 음절 토큰 배열. 모음마다 앞 자음 하나가 초성, 다음 모음 전까지 남는 자음이 받침. */
export function syllabify(j: string[]): string[] {
  const tokens: string[] = [];
  const vowels: number[] = [];
  j.forEach((c, i) => {
    if (!isConsonant(c)) vowels.push(i);
  });

  let pos = 0;
  for (let k = 0; k < vowels.length; k++) {
    const v = vowels[k];
    const before = j.slice(pos, v);
    const onset = before.pop() ?? '';
    tokens.push(...before); // 초성에 못 들어간 자음은 낱자로

    const isLast = k === vowels.length - 1;
    const after = j.slice(v + 1, isLast ? j.length : vowels[k + 1]);
    // 다음 모음이 있으면 자음 하나는 다음 초성으로 남긴다
    const coda = takeCoda(after, isLast ? after.length : after.length - 1);
    tokens.push(onset + j[v] + after.slice(0, coda).join(''));
    pos = v + 1 + coda;
  }
  tokens.push(...j.slice(pos));
  return tokens;
}

/** 한글(+선택적으로 숫자) 스트림을 "{..}{..}" 문자열로 */
function hangulTokens(chars: { jamo: string; standalone: boolean }[], keepDigits: boolean): string {
  let out = '';
  let run: string[] = [];
  const flush = () => {
    if (run.length) out += removeElongation(syllabify(run)).map((t) => `{${t}}`).join('');
    run = [];
  };
  for (const c of chars) {
    const first = c.jamo[0];
    if (first && isJamo(first)) {
      // 바로 앞과 같은 낱모음 반복("시ㅣㅣ발")은 버린다
      if (c.standalone && isVowelJamo(first) && run[run.length - 1] === first) continue;
      run.push(...c.jamo);
    } else if (keepDigits && /[0-9]/.test(c.jamo)) {
      flush();
      out += c.jamo;
    }
    // 그 밖의 문자는 무시 (이어 붙이기)
  }
  flush();
  return out;
}

const isHiragana = (c: number) => c >= 0x3041 && c <= 0x3096;
const isKatakana = (c: number) => c >= 0x30a1 && c <= 0x30f6;
const isKanji = (c: number) => (c >= 0x4e00 && c <= 0x9fff) || (c >= 0x3400 && c <= 0x4dbf);

/** 일본어 비교용: NFKC(반각 가타카나 → 전각) 뒤 가타카나를 히라가나로, 가나·한자 외(공백·기호·장음 ー·숫자)는 버리고 같은 글자 반복을 하나로 */
function japaneseText(nfkc: string): string {
  let out = '';
  for (const ch of nfkc) {
    const c = ch.codePointAt(0)!;
    if (isKatakana(c)) out += String.fromCodePoint(c - 0x60);
    else if (isHiragana(c) || isKanji(c)) out += ch;
  }
  return out.replace(/(.)\1+/gu, '$1');
}

/** 호환 자모(ㄱ~ㅣ)는 NFKC를 거치면 옛한글 조합형 등으로 바뀌므로 그대로 두고, 나머지만 NFKC */
function nfkcExceptJamo(text: string): string {
  return [...text].map((ch) => (isJamo(ch) ? ch : ch.normalize('NFKC'))).join('');
}

export function normalizeVariants(text: string): Variants {
  const s = nfkcExceptJamo(text).toLowerCase();
  const chars = [...s].map(decomposeChar);

  // 초성체: 바로 뒤에 모음이 붙지 않은 낱자음만 모은다 ("ㅅㅣㅂㅏㄹ"의 ㅅ·ㅂ은 제외)
  let initials = '';
  chars.forEach((c, i) => {
    if (!c.standalone || ![...c.jamo].every(isConsonant)) return;
    const next = chars[i + 1];
    if (next?.standalone && isVowelJamo(next.jamo[0])) return;
    initials += c.jamo;
  });

  const en = [...s]
    .map((ch) => LEET[ch] ?? ch)
    .filter((ch) => ch >= 'a' && ch <= 'z')
    .join('')
    .replace(/(.)\1+/g, '$1');

  return {
    ko: hangulTokens(chars, false),
    koDigits: hangulTokens(chars, true),
    en,
    initials: initials.replace(/(.)\1+/gu, '$1'),
    ja: japaneseText(s),
  };
}
