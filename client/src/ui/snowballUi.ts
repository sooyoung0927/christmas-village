import { t } from '../i18n';
import './snowball.css';
import { SNOWBALL_DURATION_MS, SNOWBALL_RING_SCORES, type FinishSessionResponse, type MyRank, type Rankings } from '../../../shared/snowball';
import { SNOWBALL_GAME } from '../constants';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

const MEDALS = ['🥇', '🥈', '🥉'];

function rankingColumn(title: string, entries: Rankings['daily'] | null): HTMLElement {
  const col = el('div', 'sb-rank-col');
  col.append(el('h3', 'sb-rank-title', title));
  const list = el('ol', 'sb-rank-list');
  if (!entries) list.append(el('li', 'sb-rank-empty', t('common.loading')));
  else if (entries.length === 0) list.append(el('li', 'sb-rank-empty', t('sb.noRecords')));
  else
    entries.forEach((e, i) => {
      const li = el('li', 'sb-rank-item' + (e.mine ? ' mine' : ''));
      li.append(el('span', 'sb-rank-medal', MEDALS[i] ?? `${i + 1}`), el('span', 'sb-rank-name', e.nickname), el('span', 'sb-rank-score', t('sb.points', { n: e.score })));
      list.append(li);
    });
  col.append(list);
  return col;
}

function rankingsBlock(r: Rankings | null, error?: string): HTMLElement {
  const wrap = el('div', 'sb-rankings');
  if (error) {
    wrap.append(el('p', 'sb-rank-empty', error));
    return wrap;
  }
  wrap.append(rankingColumn(t('sb.today'), r?.daily ?? null), rankingColumn(t('sb.allTime'), r?.allTime ?? null));
  // 내 순위 (TOP3 밖이어도 몇 등인지)
  if (r && (r.me.daily || r.me.allTime)) {
    const mine = el('p', 'sb-my-rank');
    const part = (label: string, m: MyRank | null) => (m ? t('sb.myRankPart', { label, rank: m.rank, total: m.total, score: m.score }) : t('sb.myRankNone', { label }));
    mine.textContent = t('sb.myRank', { daily: part(t('sb.todayShort'), r.me.daily), all: part(t('sb.allShort'), r.me.allTime) });
    wrap.append(mine);
  }
  return wrap;
}

function makeCard(title: string, label: string) {
  const layer = el('div', 'ob-layer');
  const card = el('div', 'card ob-card sb-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', label);
  card.append(el('h2', 'ob-title', title));
  layer.append(card);
  document.body.append(layer);
  return { layer, card };
}

export interface IntroOptions {
  rankings: Promise<Rankings>;
  /** 성공하면 카드가 닫힌다. 실패하면 메시지로 reject */
  onStart(): Promise<void>;
  onClose(): void;
}

/** 시작 전 안내 + 랭킹 */
export function openSnowballIntro(opts: IntroOptions): void {
  const { layer, card } = makeCard(t('sb.title'), t('sb.aria'));
  const [s3, s2, s1] = SNOWBALL_RING_SCORES;
  card.append(
    el('p', 'sb-rules', t('sb.rules', { sec: SNOWBALL_DURATION_MS / 1000 })),
    el('p', 'sb-rules sb-rules-points', t('sb.rulesPoints', { s3, s2, s1 })),
  );
  let rank = rankingsBlock(null);
  card.append(rank);
  opts.rankings.then(
    (r) => {
      const next = rankingsBlock(r);
      rank.replaceWith(next);
      rank = next;
    },
    () => {
      const next = rankingsBlock(null, t('sb.rankFail'));
      rank.replaceWith(next);
      rank = next;
    },
  );

  const error = el('p', 'ob-error');
  const actions = el('div', 'ob-actions');
  const close = el('button', 'btn btn-secondary', t('common.close'));
  const start = el('button', 'btn btn-primary', t('common.start'));
  close.type = start.type = 'button';
  actions.append(close, start);
  card.append(error, actions);
  start.focus();

  close.addEventListener('click', () => {
    layer.remove();
    opts.onClose();
  });
  start.addEventListener('click', async () => {
    start.disabled = close.disabled = true;
    start.textContent = t('sb.preparing');
    error.textContent = '';
    try {
      await opts.onStart();
      layer.remove();
    } catch (e) {
      error.textContent = e instanceof Error ? e.message : String(e);
      start.disabled = close.disabled = false;
      start.textContent = t('common.start');
    }
  });
}

export interface ResultOptions {
  score: number;
  /** 서버 기록 결과. 실패하면 메시지로 reject */
  result: Promise<FinishSessionResponse>;
  onRetry(): void;
  onClose(): void;
}

/** 끝난 뒤 점수 + 최고 기록 + 랭킹 */
export function openSnowballResult(opts: ResultOptions): void {
  const { layer, card } = makeCard(t('sb.over'), t('sb.resultAria'));
  card.append(el('p', 'sb-final', t('sb.points', { n: opts.score })));
  const sub = el('p', 'sb-best', t('sb.saving'));
  card.append(sub);
  let rank = rankingsBlock(null);
  card.append(rank);

  opts.result.then(
    (r) => {
      const isBest = r.score > 0 && r.score >= r.best;
      sub.textContent = isBest ? t('sb.newBest') : t('sb.best', { n: r.best });
      const next = rankingsBlock(r.rankings);
      rank.replaceWith(next);
      rank = next;
    },
    (e) => {
      sub.textContent = e instanceof Error ? e.message : t('sb.saveFail');
      sub.classList.add('error');
      const next = rankingsBlock(null, '');
      rank.replaceWith(next);
      rank = next;
    },
  );

  const actions = el('div', 'ob-actions');
  const close = el('button', 'btn btn-secondary', t('common.close'));
  const retry = el('button', 'btn btn-primary', t('sb.retry'));
  close.type = retry.type = 'button';
  actions.append(close, retry);
  card.append(actions);
  close.addEventListener('click', () => {
    layer.remove();
    opts.onClose();
  });
  retry.addEventListener('click', () => {
    layer.remove();
    opts.onRetry();
  });
}

/** 게임 중 화면: 남은 시간, 점수, 카운트다운, 맞힌 점수 팝업, 그만하기 */
export class SnowballHud {
  private readonly root = el('div', 'sb-hud hidden');
  private readonly time = el('span', 'sb-hud-time');
  private readonly score = el('span', 'sb-hud-score');
  private readonly countdown = el('div', 'sb-countdown hidden');
  private readonly quit = el('button', 'hud-btn sb-quit hidden', t('sb.quit'));
  private lastTime = -1;
  private lastCount = '';

  constructor(onQuit: () => void) {
    const bar = el('div', 'sb-hud-bar');
    bar.append(this.time, this.score);
    this.root.append(bar);
    this.quit.type = 'button';
    this.quit.addEventListener('click', onQuit);
    document.body.append(this.root, this.countdown, this.quit);
  }

  show(): void {
    this.root.classList.remove('hidden');
    this.quit.classList.remove('hidden');
    this.lastTime = -1;
  }

  hide(): void {
    this.root.classList.add('hidden');
    this.quit.classList.add('hidden');
    this.setCountdown(null);
  }

  setTime(secondsLeft: number): void {
    const s = Math.max(0, Math.ceil(secondsLeft));
    if (s === this.lastTime) return;
    this.lastTime = s;
    this.time.textContent = `⏱ ${s}`;
    this.time.classList.toggle('hurry', s <= 10);
  }

  setScore(n: number): void {
    this.score.textContent = `⭐ ${n}`;
  }

  /** null이면 숨김 */
  setCountdown(text: string | null): void {
    if (text === this.lastCount) return;
    this.lastCount = text ?? '';
    this.countdown.classList.toggle('hidden', text === null);
    if (text === null) return;
    this.countdown.textContent = text;
    // 숫자가 바뀔 때마다 튀어오르는 애니메이션 다시 재생
    this.countdown.classList.remove('pop');
    void this.countdown.offsetWidth;
    this.countdown.classList.add('pop');
  }

  /** 화면 좌표에 "+3" 같은 글자를 잠깐 띄운다 */
  popup(x: number, y: number, points: number): void {
    const p = el('div', `sb-popup p${points}`, `+${points}`);
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    document.body.append(p);
    window.setTimeout(() => p.remove(), SNOWBALL_GAME.popupDuration);
  }
}
