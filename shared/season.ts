// 시즌 운영: 크리스마스가 지나면 문을 닫고, 다음 해 12월에 저절로 다시 연다.
// 닫혀 있는 동안 화면은 안내만 보이고 서버는 주인장 관리 주소만 받는다. 저장된 소원·편지·랭킹은 그대로 둔다.
// 해마다 다시 열기 전에 아래 두 날짜를 다음 시즌으로 바꾸고 배포한다.

const KST_OFFSET_MS = 9 * 60 * 60_000;
const kstMidnight = (year: number, month: number, day: number) => Date.UTC(year, month - 1, day) - KST_OFFSET_MS;

/** 문 닫는 시각 (한국 시간 2026-12-27 0시) */
export const SEASON_CLOSE_AT = kstMidnight(2026, 12, 27);
/** 다시 여는 시각 (한국 시간 2027-12-01 0시) */
export const SEASON_OPEN_AT = kstMidnight(2027, 12, 1);

/** 닫혀 있을 때 서버가 보내는 오류 코드 (HTTP 503) */
export const SEASON_CLOSED = 'SEASON_CLOSED';

export function isSeasonClosed(now: number): boolean {
  return now >= SEASON_CLOSE_AT && now < SEASON_OPEN_AT;
}
