// 시즌이 끝났는지 확인하고, 끝났으면 로딩 화면을 "내년에 다시 만나요" 안내로 바꾼다 (shared/season.ts).
import { isSeasonClosed, SEASON_OPEN_AT } from '../../shared/season';

/** 서버가 닫혔다고 알려 줘서 다시 불러온 탭 표시 (기기 시계가 틀려도 안내가 뜨게) */
const CLOSED_FLAG = 'cv.seasonClosed';

const TEXT: Record<string, { title: string; date: (d: string) => string; note: string }> = {
  ko: { title: '올해 마을은 문을 닫았어요', date: (d) => `${d}에 다시 만나요`, note: '걸어 주신 소원은 트리에 그대로 남아 있어요' },
  ja: { title: '今年の村はおしまいです', date: (d) => `${d}にまた会いましょう`, note: 'みなさんの願いごとはツリーに残っています' },
  en: { title: 'The village is closed for this year', date: (d) => `See you again on ${d}`, note: 'Your wishes are still hanging on the tree' },
};

function readFlag(): boolean {
  try {
    return sessionStorage.getItem(CLOSED_FLAG) === '1';
  } catch {
    return false;
  }
}

/** 지금 닫혀 있는지. 평소에는 서버에 묻지 않고, 닫힌 것 같을 때만 서버 시각으로 확인한다 */
export async function checkSeasonClosed(): Promise<boolean> {
  const byClock = isSeasonClosed(Date.now());
  if (!byClock && !readFlag()) return false;
  try {
    const closed = (await fetch('/api/health', { cache: 'no-store' })).status === 503;
    if (!closed) sessionStorage.removeItem(CLOSED_FLAG);
    return closed;
  } catch {
    return byClock;
  }
}

let leaving = false;
/** 마을에 있는 동안 문을 닫았다: 다시 불러와서 음악·접속까지 모두 끝내고 안내를 띄운다 */
export function leaveClosedVillage(): void {
  if (leaving) return;
  try {
    sessionStorage.setItem(CLOSED_FLAG, '1');
  } catch {
    return; // 표시를 못 남기면 다시 불러오기가 되풀이될 수 있어 그대로 둔다
  }
  leaving = true;
  location.reload();
}

/** 로딩 화면(index.html)을 문 닫은 안내로 바꾼다 */
export function showSeasonClosed(): void {
  const lang = document.documentElement.lang;
  const text = TEXT[lang] ?? TEXT.en;
  const date = new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'Asia/Seoul' }).format(SEASON_OPEN_AT);
  const el = document.getElementById('loading')!;
  el.classList.add('closed');
  el.setAttribute('aria-label', text.title);
  el.querySelector('.ld-text')!.textContent = text.title;
  for (const line of [text.date(date), text.note]) {
    const p = document.createElement('div');
    p.className = 'ld-note';
    p.textContent = line;
    el.append(p);
  }
}
