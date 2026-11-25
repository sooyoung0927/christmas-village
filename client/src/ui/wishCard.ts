import './wish.css';
import { charLength, cleanText, WISH_COLORS, WISH_HEIGHTS, WISH_MAX, type WishColor, type WishHeight } from '../../../shared/wish';
import { WISH_PAPER, WISH_TREE } from '../constants';

export interface WishDraft {
  content: string;
  color: WishColor;
  height: WishHeight;
}

export interface WishCardOptions {
  nickname: string;
  /** 성공하면 resolve, 실패하면 사용자에게 보여줄 메시지로 reject */
  submit(draft: WishDraft): Promise<void>;
  onCancel(): void;
}

const HEIGHT_ICONS: Record<WishHeight, string> = { low: '🌲', mid: '🪜', high: '⭐' };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** 소원 쓰기 카드 (내용 60자, 메모지 4색, 걸 높이). 성공하면 스스로 닫힌다. */
export function openWishCard(opts: WishCardOptions): void {
  const draft: WishDraft = { content: '', color: WISH_COLORS[0], height: 'mid' };

  const layer = el('div', 'ob-layer');
  const card = el('div', 'card ob-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', '소원 쓰기');
  layer.append(card);
  card.append(el('h2', 'ob-title', '트리에 소원을 걸어요 🎄'));

  // ── 내용
  const memoWrap = el('div', 'wish-memo');
  const textarea = el('textarea', 'wish-text');
  textarea.rows = 3;
  textarea.placeholder = '어떤 소원을 빌까요?';
  textarea.maxLength = WISH_MAX * 2; // 이모지는 2칸이라 넉넉히, 실제 제한은 글자 수로
  const meta = el('div', 'wish-meta');
  const by = el('span', 'wish-by', `- ${opts.nickname}`);
  const counter = el('span', 'wish-counter');
  meta.append(by, counter);
  memoWrap.append(textarea, meta);
  card.append(memoWrap);

  const applyColor = () => memoWrap.style.setProperty('--paper', WISH_PAPER[draft.color].css);
  const updateCounter = () => {
    const n = charLength(cleanText(textarea.value));
    counter.textContent = `${n}/${WISH_MAX}`;
    counter.classList.toggle('over', n > WISH_MAX);
  };
  textarea.addEventListener('input', () => {
    draft.content = textarea.value;
    error.textContent = '';
    updateCounter();
  });

  // ── 선택지 (색 / 높이)
  const makeRow = <T extends string>(title: string, values: readonly T[], render: (v: T, b: HTMLButtonElement) => void, get: () => T, set: (v: T) => void) => {
    const section = el('section', 'ob-section');
    section.append(el('h3', 'ob-label', title));
    const row = el('div', 'ob-options');
    row.style.setProperty('--cols', String(values.length));
    const buttons = values.map((v) => {
      const b = el('button', 'ob-option');
      b.type = 'button';
      render(v, b);
      b.addEventListener('click', () => {
        set(v);
        refresh();
      });
      row.append(b);
      return b;
    });
    const refresh = () => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(values[i] === get())));
    refresh();
    section.append(row);
    card.append(section);
  };

  makeRow(
    '메모지',
    WISH_COLORS,
    (c, b) => {
      b.classList.add('wish-color');
      b.style.setProperty('--paper', WISH_PAPER[c].css);
      b.append(el('span', 'wish-swatch'), el('span', 'ob-option-text', WISH_PAPER[c].label));
    },
    () => draft.color,
    (c) => {
      draft.color = c;
      applyColor();
    },
  );

  makeRow(
    '어디에 걸까요?',
    WISH_HEIGHTS,
    (h, b) => b.append(el('span', 'ob-option-icon', HEIGHT_ICONS[h]), el('span', 'ob-option-text', WISH_TREE.heightLabels[h])),
    () => draft.height,
    (h) => (draft.height = h),
  );

  const error = el('p', 'ob-error');
  error.setAttribute('aria-live', 'polite');
  card.append(error);

  // ── 버튼
  const actions = el('div', 'ob-actions');
  const cancel = el('button', 'btn btn-secondary', '취소');
  cancel.type = 'button';
  const confirm = el('button', 'btn btn-primary', '소원 걸기');
  confirm.type = 'button';
  actions.append(cancel, confirm);
  card.append(actions);

  const close = () => layer.remove();
  cancel.addEventListener('click', () => {
    close();
    opts.onCancel();
  });

  confirm.addEventListener('click', async () => {
    const content = cleanText(textarea.value);
    const n = charLength(content);
    if (n === 0) {
      error.textContent = '소원을 적어 주세요';
      textarea.focus();
      return;
    }
    if (n > WISH_MAX) {
      error.textContent = `${WISH_MAX}자까지 쓸 수 있어요`;
      return;
    }
    confirm.disabled = cancel.disabled = true;
    confirm.textContent = '거는 중…';
    try {
      await opts.submit({ ...draft, content });
      close();
    } catch (e) {
      error.textContent = e instanceof Error ? e.message : String(e);
      confirm.disabled = cancel.disabled = false;
      confirm.textContent = '소원 걸기';
    }
  });

  applyColor();
  updateCounter();
  document.body.append(layer);
  if (matchMedia('(pointer: fine)').matches) textarea.focus();
}
