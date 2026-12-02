import { formatMonthDay, t } from '../i18n';
import './letter.css';
import { LETTER_MAX, type Letter } from '../../../shared/letter';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

const DAY = 24 * 60 * 60_000;

/** 열리는 날까지 남은 날 (한국 시간 날짜 기준) */
export function dDay(openAt: number, now = Date.now()): number {
  return Math.max(0, Math.ceil((openAt - now) / DAY));
}

function formatDate(ms: number): string {
  return formatMonthDay(new Date(ms));
}

export interface LetterWriteOptions {
  openAt: number;
  /** 성공하면 resolve, 실패하면 보여줄 메시지로 reject */
  submit(content: string): Promise<void>;
  onCancel(): void;
}

/** 편지 쓰기: 줄 쳐진 편지지 + 열리는 날 안내 */
export function openLetterWrite(o: LetterWriteOptions): void {
  const layer = el('div', 'ob-layer');
  const card = el('div', 'card ob-card letter-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', t('letter.writeAria'));
  card.append(el('h2', 'ob-title', t('letter.writeTitle')));
  const d = dDay(o.openAt);
  card.append(el('p', 'letter-hint', d > 0 ? t('letter.opensOn', { date: formatDate(o.openAt), d }) : t('letter.openToday')));
  // 편지함은 이 기기·브라우저의 캐릭터에 묶여 있다: 다른 기기로 열려면 옮기기
  card.append(el('p', 'letter-hint letter-device', t('letter.deviceNote')));

  const paper = el('div', 'letter-paper');
  const text = el('textarea', 'letter-text');
  text.rows = 6;
  text.placeholder = t('letter.placeholder');
  const counter = el('div', 'letter-counter');
  paper.append(text, counter);
  card.append(paper);

  const error = el('p', 'ob-error');
  error.setAttribute('aria-live', 'polite');
  const actions = el('div', 'ob-actions');
  const cancel = el('button', 'btn btn-secondary', t('common.cancel'));
  const send = el('button', 'btn btn-primary', t('letter.send'));
  cancel.type = send.type = 'button';
  actions.append(cancel, send);
  card.append(error, actions);
  layer.append(card);
  document.body.append(layer);

  const len = () => [...text.value.trim()].length;
  const refresh = () => {
    counter.textContent = `${len()}/${LETTER_MAX}`;
    counter.classList.toggle('over', len() > LETTER_MAX);
    error.textContent = '';
  };
  text.addEventListener('input', refresh);
  refresh();
  if (matchMedia('(pointer: fine)').matches) text.focus();

  cancel.addEventListener('click', () => {
    layer.remove();
    o.onCancel();
  });
  send.addEventListener('click', async () => {
    const n = len();
    if (n === 0) return void (error.textContent = t('letter.empty'));
    if (n > LETTER_MAX) return void (error.textContent = t('letter.tooLong', { max: LETTER_MAX }));
    send.disabled = cancel.disabled = true;
    send.textContent = t('letter.sending');
    try {
      await o.submit(text.value.trim());
      layer.remove();
    } catch (e) {
      error.textContent = e instanceof Error ? e.message : String(e);
      send.disabled = cancel.disabled = false;
      send.textContent = t('letter.send');
    }
  });
}

export interface MailboxOptions {
  /** 편지 목록 (불러오는 중엔 Promise) */
  letters: Promise<Letter[]>;
  onWrite(): void;
  onClose(): void;
}

/** 내 편지함: 게시판처럼 봉투가 꽂혀 있고, 열린 편지는 눌러서 읽는다 */
export function openMailbox(o: MailboxOptions): void {
  const layer = el('div', 'letter-layer');
  const card = el('div', 'card letter-board');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', t('letter.boxAria'));
  card.append(el('h2', 'ob-title', t('letter.boxTitle')));
  const grid = el('div', 'letter-grid');
  grid.append(el('p', 'letter-empty', t('common.loading')));
  const reader = el('div', 'letter-reader hidden');
  const actions = el('div', 'ob-actions');
  const write = el('button', 'btn btn-primary', t('letter.writeNew'));
  const close = el('button', 'btn btn-secondary', t('common.close'));
  write.type = close.type = 'button';
  actions.append(close, write);
  card.append(grid, reader, actions);
  layer.append(card);
  document.body.append(layer);

  const done = () => {
    layer.remove();
    window.removeEventListener('keydown', onKey);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      done();
      o.onClose();
    }
  };
  window.addEventListener('keydown', onKey);
  close.addEventListener('click', () => {
    done();
    o.onClose();
  });
  write.addEventListener('click', () => {
    done();
    o.onWrite();
  });

  const read = (l: Letter) => {
    reader.replaceChildren(el('p', 'letter-reader-date', t('letter.fromDate', { date: formatDate(l.createdAt) })), el('p', 'letter-reader-text', l.content ?? ''));
    const back = el('button', 'letter-reader-back', t('letter.back'));
    back.type = 'button';
    back.addEventListener('click', () => {
      reader.classList.add('hidden');
      grid.classList.remove('hidden');
    });
    reader.append(back);
    grid.classList.add('hidden');
    reader.classList.remove('hidden');
  };

  o.letters.then(
    (letters) => {
      grid.replaceChildren();
      if (!letters.length) {
        grid.append(el('p', 'letter-empty', t('letter.none')));
        return;
      }
      for (const [i, l] of letters.entries()) {
        const sealed = l.content === null;
        const env = el('button', `letter-env${sealed ? ' sealed' : ' opened'}`);
        env.type = 'button';
        env.style.setProperty('--tilt', `${((i * 37) % 7) - 3}deg`);
        env.append(el('span', 'letter-seal', sealed ? '🔒' : '💌'), el('span', 'letter-env-date', t('letter.writtenOn', { date: formatDate(l.createdAt) })), el('span', 'letter-env-state', sealed ? `D-${dDay(l.openAt)}` : t('letter.opened')));
        if (sealed) env.disabled = true;
        else env.addEventListener('click', () => read(l));
        grid.append(env);
      }
    },
    () => grid.replaceChildren(el('p', 'letter-empty', t('letter.boxFail'))),
  );
}
