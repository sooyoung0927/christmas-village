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
  const d = new Date(ms);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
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
  card.setAttribute('aria-label', '미래의 나에게 편지 쓰기');
  card.append(el('h2', 'ob-title', '✉️ 미래의 나에게'));
  const d = dDay(o.openAt);
  card.append(el('p', 'letter-hint', d > 0 ? `크리스마스(${formatDate(o.openAt)})에 열려요 · D-${d}` : '오늘은 크리스마스! 바로 열어 볼 수 있어요'));

  const paper = el('div', 'letter-paper');
  const text = el('textarea', 'letter-text');
  text.rows = 6;
  text.placeholder = '크리스마스의 나에게 하고 싶은 말을 적어 보세요';
  const counter = el('div', 'letter-counter');
  paper.append(text, counter);
  card.append(paper);

  const error = el('p', 'ob-error');
  error.setAttribute('aria-live', 'polite');
  const actions = el('div', 'ob-actions');
  const cancel = el('button', 'btn btn-secondary', '취소');
  const send = el('button', 'btn btn-primary', '📮 우체통에 넣기');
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
    if (n === 0) return void (error.textContent = '편지를 적어 주세요');
    if (n > LETTER_MAX) return void (error.textContent = `${LETTER_MAX}자까지 쓸 수 있어요`);
    send.disabled = cancel.disabled = true;
    send.textContent = '넣는 중…';
    try {
      await o.submit(text.value.trim());
      layer.remove();
    } catch (e) {
      error.textContent = e instanceof Error ? e.message : String(e);
      send.disabled = cancel.disabled = false;
      send.textContent = '📮 우체통에 넣기';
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
  card.setAttribute('aria-label', '내 편지함');
  card.append(el('h2', 'ob-title', '📬 내 편지함'));
  const grid = el('div', 'letter-grid');
  grid.append(el('p', 'letter-empty', '불러오는 중…'));
  const reader = el('div', 'letter-reader hidden');
  const actions = el('div', 'ob-actions');
  const write = el('button', 'btn btn-primary', '✉️ 새 편지 쓰기');
  const close = el('button', 'btn btn-secondary', '닫기');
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
    reader.replaceChildren(el('p', 'letter-reader-date', `${formatDate(l.createdAt)}의 내가 보낸 편지`), el('p', 'letter-reader-text', l.content ?? ''));
    const back = el('button', 'letter-reader-back', '← 편지함으로');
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
        grid.append(el('p', 'letter-empty', '아직 쓴 편지가 없어요. 크리스마스의 나에게 한 통 써 볼까요?'));
        return;
      }
      for (const [i, l] of letters.entries()) {
        const sealed = l.content === null;
        const env = el('button', `letter-env${sealed ? ' sealed' : ' opened'}`);
        env.type = 'button';
        env.style.setProperty('--tilt', `${((i * 37) % 7) - 3}deg`);
        env.append(el('span', 'letter-seal', sealed ? '🔒' : '💌'), el('span', 'letter-env-date', `${formatDate(l.createdAt)}에 씀`), el('span', 'letter-env-state', sealed ? `D-${dDay(l.openAt)}` : '열렸어요!'));
        if (sealed) env.disabled = true;
        else env.addEventListener('click', () => read(l));
        grid.append(env);
      }
    },
    () => grid.replaceChildren(el('p', 'letter-empty', '편지함을 불러오지 못했어요')),
  );
}
