// 화면 글자 번역 (한국어 · 일본어 · 영어).
// ko.ts가 기준: 키를 거기에 더하면 ja.ts·en.ts에 빠진 키가 타입 오류로 드러난다.
// 언어를 바꾸면 페이지를 다시 불러온다 (처음 만들 때 글자를 넣는 UI가 많아서).

import { ko } from './ko';
import { ja } from './ja';
import { en } from './en';
import { I18N } from '../constants';

export const LANGS = ['ko', 'ja', 'en'] as const;
export type Lang = (typeof LANGS)[number];

/** 언어 고르기 버튼에 쓰는 이름 (각 언어로 표기, 번역하지 않는다) */
export const LANG_NAMES: Record<Lang, string> = { ko: '한국어', ja: '日本語', en: 'English' };

export type Vars = Record<string, string | number>;
export type Entry = string | ((v: Vars) => string);
export type Key = keyof typeof ko;
export type Dict = Record<Key, Entry>;

const DICTS: Record<Lang, Dict> = { ko, ja, en };

function isLang(v: unknown): v is Lang {
  return typeof v === 'string' && (LANGS as readonly string[]).includes(v);
}

/** 브라우저 언어 목록에서 처음 맞는 것. 하나도 없으면(중국어 등) 영어 */
export function detectLang(languages: readonly string[] = navigator.languages ?? [navigator.language]): Lang {
  for (const l of languages) {
    const base = l.toLowerCase().split('-')[0];
    if (isLang(base)) return base;
  }
  return I18N.fallback;
}

function storedLang(): Lang | null {
  try {
    const v = localStorage.getItem(I18N.storageKey);
    return isLang(v) ? v : null;
  } catch {
    return null;
  }
}

/** 지금 언어 (고른 적 없으면 브라우저 언어) */
export const lang: Lang = storedLang() ?? detectLang();
/** 직접 고른 적이 있는지 (없으면 온보딩에서 언어 고르기를 눈에 띄게) */
export const langChosen = storedLang() !== null;

document.documentElement.lang = lang;

/** 로딩 화면(index.html)의 문구 — index.html 안 스크립트와 같은 값 */
const LOADING_TEXT: Record<Lang, string> = { ko: '불러오는 중', ja: '読み込み中', en: 'Loading' };

/**
 * 고른 언어 저장 후 다시 불러오기.
 * 3D가 그려지는 채로 reload하면 새 페이지가 뜰 때까지 화면이 멈춘 것처럼 보여서(폰에서 특히),
 * 로딩 화면을 바로 다시 띄우고 그리기를 멈춘(cv:reloading) 다음 화면이 한 번 그려지면 다시 불러온다
 */
export function setLang(next: Lang): void {
  try {
    localStorage.setItem(I18N.storageKey, next);
  } catch {
    /* 저장 불가: 이번만 */
  }
  reloadWithLoading(next);
}

/** 로딩 화면을 바로 다시 띄우고 3D 그리기를 멈춘 뒤(cv:reloading) 다시 불러온다 */
export function reloadWithLoading(next: Lang = lang): void {
  const el = document.getElementById('loading');
  if (el) {
    el.style.transition = 'none';
    el.style.display = '';
    el.classList.remove('done');
    el.setAttribute('aria-label', LOADING_TEXT[next]);
    const text = el.querySelector('.ld-text');
    if (text) text.textContent = LOADING_TEXT[next];
  }
  window.dispatchEvent(new Event('cv:reloading'));
  requestAnimationFrame(() => requestAnimationFrame(() => location.reload()));
}

/** 캔버스 글씨 글꼴: 일본어면 가나·한자가 있는 M PLUS Rounded 1c 먼저, 한글은 Jua로 이어서 */
export const CANVAS_FONT = lang === 'ja' ? "'M PLUS Rounded 1c', 'Jua', sans-serif" : "'Jua', 'M PLUS Rounded 1c', sans-serif";

/** 글씨가 maxWidth 안에 들어오도록 size부터 줄여 가며 글꼴을 정한다 (번역하면 길이가 달라져서) */
export function fitFont(g: CanvasRenderingContext2D, text: string, maxWidth: number, size: number, minSize = 14): void {
  g.font = `${size}px ${CANVAS_FONT}`;
  while (size > minSize && g.measureText(text).width > maxWidth) {
    size -= 2;
    g.font = `${size}px ${CANVAS_FONT}`;
  }
}

/** 사전에 있는 키인지 (서버 오류 코드처럼 밖에서 온 이름을 번역할 때) */
export function hasKey(k: string): k is Key {
  return k in ko;
}

/** "12월 25일" / "12月25日" / "December 25" */
export function formatMonthDay(d: Date): string {
  return new Intl.DateTimeFormat(lang, { month: 'long', day: 'numeric' }).format(d);
}

/** 번역. 값 안의 {name}은 vars로 바꾼다 */
export function t(key: Key, vars: Vars = {}): string {
  const e = DICTS[lang][key] ?? ko[key];
  if (typeof e === 'function') return e(vars);
  return e.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}
