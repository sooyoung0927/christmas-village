import { formatMonthDay, t } from '../i18n';
import './wish.css';
import './wishBoard.css';
import { WISH_PAGE_SIZE, type Wish } from '../../../shared/wish';
import { WISH_PAPER } from '../constants';

export type WishBoardTab = 'all' | 'mine';

export interface WishBoardOptions {
  tab: WishBoardTab;
  /** before보다 오래된 한 쪽 (없으면 최신부터) */
  load(tab: WishBoardTab, before?: number): Promise<Wish[]>;
  /** 내 소원을 눌렀을 때. 목록은 닫히고, 고치기가 끝나면 부르는 쪽이 다시 연다 */
  onEdit(wish: Wish, tab: WishBoardTab): void;
  onClose(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** 메모지 한 장. 내 소원은 버튼(누르면 고치기), 남의 소원은 그냥 종이 */
function noteEl(w: Wish, i: number, onEdit: () => void): HTMLElement {
  const note = el(w.mine ? 'button' : 'div', `wb-note${w.mine ? ' mine' : ''}`);
  if (note instanceof HTMLButtonElement) {
    note.type = 'button';
    note.addEventListener('click', onEdit);
  }
  note.style.setProperty('--paper', WISH_PAPER[w.color].css);
  note.style.setProperty('--tilt', `${((i * 37) % 5) - 2}deg`);
  note.append(el('p', 'wb-note-text', w.content)); // 사용자 입력은 textContent로만
  const meta = el('p', 'wb-note-by', `- ${w.nickname} · ${formatMonthDay(new Date(w.createdAt))}`);
  if (w.edited) meta.append(el('span', 'wb-tag', t('wb.edited')));
  if (w.isPrivate) meta.append(el('span', 'wb-tag', `🔒 ${t('wish.private')}`));
  note.append(meta);
  if (w.mine) note.append(el('span', 'wb-note-edit', t('wb.tapToEdit')));
  return note;
}

/** 소원 게시판: 모두의 소원 / 내 소원 탭, 최신순, 더 보기. 내 소원을 누르면 고치기 */
export function openWishBoard(o: WishBoardOptions): void {
  let tab = o.tab;
  const layer = el('div', 'wb-layer');
  const card = el('div', 'card wb-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', t('wb.title'));
  card.append(el('h2', 'ob-title', t('wb.title')));

  const tabs = el('div', 'wb-tabs');
  tabs.setAttribute('role', 'tablist');
  const tabBtns = (['all', 'mine'] as const).map((k) => {
    const b = el('button', 'wb-tab', k === 'all' ? t('wb.all') : t('wb.mine'));
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.addEventListener('click', () => {
      if (tab === k) return;
      tab = k;
      void reload();
    });
    tabs.append(b);
    return { k, b };
  });
  const list = el('div', 'wb-list');
  const actions = el('div', 'ob-actions');
  const close = el('button', 'btn btn-secondary', t('common.close'));
  close.type = 'button';
  actions.append(close);
  card.append(tabs, list, actions);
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
  layer.addEventListener('pointerdown', (e) => {
    if (e.target === layer) {
      done();
      o.onClose();
    }
  });

  let count = 0;
  /** 탭을 빨리 바꿨을 때 늦게 온 예전 응답은 버린다 */
  let token = 0;
  const more = el('button', 'wb-more', t('wb.more'));
  more.type = 'button';

  const append = (wishes: Wish[]) => {
    for (const w of wishes)
      list.insertBefore(
        noteEl(w, count++, () => {
          done();
          o.onEdit(w, tab);
        }),
        more,
      );
    more.classList.toggle('hidden', wishes.length < WISH_PAGE_SIZE);
    more.disabled = false;
    more.dataset.before = String(wishes.at(-1)?.id ?? '');
  };

  const reload = async () => {
    const my = ++token;
    for (const { k, b } of tabBtns) b.setAttribute('aria-selected', String(k === tab));
    count = 0;
    more.classList.add('hidden');
    list.replaceChildren(el('p', 'wb-empty', t('common.loading')), more);
    try {
      const wishes = await o.load(tab);
      if (my !== token) return;
      list.replaceChildren(more);
      if (!wishes.length) list.prepend(el('p', 'wb-empty', tab === 'all' ? t('wb.emptyAll') : t('wb.emptyMine')));
      append(wishes);
      list.scrollTop = 0;
    } catch {
      if (my === token) list.replaceChildren(el('p', 'wb-empty', t('wb.loadFail')));
    }
  };

  more.addEventListener('click', async () => {
    const my = token;
    more.disabled = true;
    try {
      const wishes = await o.load(tab, Number(more.dataset.before));
      if (my === token) append(wishes);
    } catch {
      more.disabled = false;
    }
  });

  void reload();
  close.focus();
}
