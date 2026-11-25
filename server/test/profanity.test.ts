import { describe, expect, it } from 'vitest';
import { hasProfanity } from '../src/filter/profanity';
import { normalizeVariants, syllabify } from '../src/filter/normalize';

describe('정규화', () => {
  it('자모를 음절로 다시 묶는다', () => {
    expect(syllabify([...'ㅅㅣㅂㅏㄹ'])).toEqual(['ㅅㅣ', 'ㅂㅏㄹ']);
    expect(syllabify([...'ㄷㅏㄹㄱㅂㅏㄹ'])).toEqual(['ㄷㅏㄹㄱ', 'ㅂㅏㄹ']);
    expect(syllabify([...'ㅅㅂㅇㅏ'])).toEqual(['ㅅ', 'ㅂ', 'ㅇㅏ']);
  });

  it('공백·특수문자·숫자·반복을 없앤다', () => {
    const base = normalizeVariants('시발').ko;
    for (const v of ['시 발', '시!@#발', '시1발', '시이이발', '시ㅣㅣ발', 'ㅅㅣㅂㅏㄹ', '씨발', '씨빨', 'ㅅ ㅣ ㅂ ㅏ ㄹ']) {
      expect(normalizeVariants(v).ko, v).toBe(base);
    }
  });
});

describe('금칙어 검출', () => {
  const bad = [
    '시발',
    '씨 발 놈아',
    '시1발',
    '시~~~이이이발!!!',
    'ㅅㅣㅂㅏㄹ',
    'ㅆ ㅣ ㅂ ㅏ ㄹ',
    '씨8',
    'ㅅㅂ',
    'ㅅ.ㅂ',
    'ㅅ1ㅂ',
    'ㅄ',
    'ㅂ ㅅ 같네',
    '병1신',
    '병 신',
    'ㅂㅕㅇㅅㅣㄴ',
    '개 새 끼',
    '개쌔끼',
    '이 새끼야',
    '존나 짜증',
    '좆같다',
    '미친놈',
    '느금마',
    '시발점 말고 시발',
    'fuck',
    'f u c k',
    'fuuuuck',
    'FUCK',
    'ｆｕｃｋ',
    'sh1t',
    'b!tch',
  ];
  it.each(bad)('잡아낸다: %s', (text) => {
    expect(hasProfanity(text)).toBe(true);
  });

  const good = [
    '메리 크리스마스!',
    '가족 모두 건강하게 해주세요',
    '시발점에서 다시 출발',
    '시바견 키우고 싶어요',
    '수능 대박 나게 해주세요',
    '조절을 잘 하자',
    '마음에 새기다',
    '하루 세끼 잘 챙겨먹기',
    '새끼손가락 걸고 약속',
    '새끼 고양이 입양하기',
    '갓바위 가기',
    '2018년보다 행복하게',
    '18살 생일 축하해',
    '보지 않아도 알아',
    '십년 뒤에도 친구',
    'ㅋㅋㅋㅋ 행복해',
    'ㅠㅠ 보고싶어',
    '샹들리에 달린 집',
    '등신대 사진 찍기',
    'class president',
    '닥쳐올 미래',
    '눈사람 만들기',
  ];
  it.each(good)('통과시킨다: %s', (text) => {
    expect(hasProfanity(text)).toBe(false);
  });
});
