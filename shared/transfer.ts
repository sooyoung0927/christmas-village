// 기기 옮기기: 원래 기기에서 10분짜리 일회용 코드를 받아, 새 기기(또는 다른 브라우저)에서 넣으면 같은 캐릭터로 이어 간다.
// 로그인이 없어서 캐릭터(playerId)는 기기 + 브라우저의 localStorage에만 있다.
import type { SnowmanAppearance, WireAppearance } from './appearance';

/** 헷갈리는 글자(0 O 1 I L)를 뺀 대문자 + 숫자 */
export const TRANSFER_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const TRANSFER_CODE_LENGTH = 6;
/** 코드를 쓸 수 있는 시간 */
export const TRANSFER_TTL_MS = 10 * 60_000;
/** 같은 사람이 새 코드를 다시 받기까지 기다리는 시간 */
export const TRANSFER_ISSUE_INTERVAL_MS = 10_000;
/** 코드 대입 막기: IP 하나가 이 시간 동안 이만큼 틀리면 잠깐 막는다 */
export const TRANSFER_FAIL_MAX = 10;
export const TRANSFER_FAIL_WINDOW_MS = 15 * 60_000;
/** 숨은 선물 id 개수·길이 상한 (서버는 id 목록을 모르니 모양만 본다) */
export const TRANSFER_GIFTS_MAX = 20;
export const TRANSFER_GIFT_ID_RE = /^[a-z0-9_-]{1,24}$/;

/** 원래 기기 → 서버: 옮길 내용 */
export interface IssueTransferRequest {
  playerId: string;
  nickname: string;
  appearance: SnowmanAppearance;
  /** 찾은 숨은 선물 id */
  gifts: string[];
}

export interface IssueTransferResponse {
  code: string;
  expiresAt: number;
}

/** 새 기기 ← 서버: 코드를 넣으면 받는 내용 */
export interface TransferData {
  playerId: string;
  nickname: string;
  appearance: WireAppearance;
  gifts: string[];
}

/** 입력 정리: 대문자로, 글자·숫자만 (하이픈·띄어쓰기 무시) */
export function normalizeTransferCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isTransferCode(code: string): boolean {
  return code.length === TRANSFER_CODE_LENGTH && [...code].every((c) => TRANSFER_ALPHABET.includes(c));
}

/** 보여 줄 때: ABC-DEF */
export function formatTransferCode(code: string): string {
  return `${code.slice(0, 3)}-${code.slice(3)}`;
}
