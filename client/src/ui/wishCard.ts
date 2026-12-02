import { t } from '../i18n';
import './wish.css';
import { charLength, cleanText, WISH_COLORS, WISH_MAX, type WishColor } from '../../../shared/wish';
import { WISH_PAPER } from '../constants';

export interface WishDraft {
  content: string;
  color: WishColor;
  /** 나만 보기 */
  isPrivate: boolean;
}

export interface WishCardOptions {
  nickname: string;
  /** "뒤로"로 돌아왔을 때 이어 쓰기 */
  initial?: WishDraft;
  /** 내용 검사를 통과하면 카드를 닫고 걸 곳 고르기로 (edit면 저장이 끝난 뒤) */
  onNext(draft: WishDraft): void;
  onCancel(): void;
  /** 내 소원 고치기: 제목·버튼이 바뀌고, 확인하면 save가 끝날 때까지 기다린다(실패하면 오류를 보여 주고 카드 유지) */
  edit?: { save(draft: WishDraft): Promise<void> };
}

const VISIBILITY = ['public', 'private'] as const;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** 소원 쓰기 카드 (내용 60자, 메모지 4색). 걸 곳은 다음 단계에서 트리를 보며 고른다. */
export function openWishCard(opts: WishCardOptions): void {
  const draft: WishDraft = opts.initial ? { ...opts.initial } : { content: '', color: WISH_COLORS[0], isPrivate: false };

  const layer = el('div', 'ob-layer');
  const card = el('div', 'card ob-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', t('wish.writeAria'));
  layer.append(card);
  card.append(el('h2', 'ob-title', opts.edit ? t('wish.editTitle') : t('wish.writeTitle')));

  // ── 내용
  const memoWrap = el('div', 'wish-memo');
  const textarea = el('textarea', 'wish-text');
  textarea.rows = 3;
  textarea.placeholder = t('wish.placeholder');
  textarea.maxLength = WISH_MAX * 2; // 이모지는 2칸이라 넉넉히, 실제 제한은 글자 수로
  textarea.value = draft.content;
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
    t('wish.paper'),
    WISH_COLORS,
    (c, b) => {
      b.classList.add('wish-color');
      b.style.setProperty('--paper', WISH_PAPER[c].css);
      b.append(el('span', 'wish-swatch'), el('span', 'ob-option-text', t(`wishColor.${c}`)));
    },
    () => draft.color,
    (c) => {
      draft.color = c;
      applyColor();
    },
  );

  makeRow(
    t('wish.whoSees'),
    VISIBILITY,
    (v, b) => b.append(el('span', 'ob-option-icon', v === 'public' ? '👥' : '🔒'), el('span', 'ob-option-text', v === 'public' ? t('wish.public') : t('wish.private'))),
    () => (draft.isPrivate ? 'private' : 'public'),
    (v) => (draft.isPrivate = v === 'private'),
  );

  const error = el('p', 'ob-error');
  error.setAttribute('aria-live', 'polite');
  card.append(error);

  // ── 버튼
  const actions = el('div', 'ob-actions');
  const cancel = el('button', 'btn btn-secondary', t('common.cancel'));
  cancel.type = 'button';
  const confirm = el('button', 'btn btn-primary', opts.edit ? t('wish.editSave') : t('wish.pickSpot'));
  confirm.type = 'button';
  actions.append(cancel, confirm);
  card.append(actions);

  const close = () => layer.remove();
  cancel.addEventListener('click', () => {
    close();
    opts.onCancel();
  });

  let saving = false;
  confirm.addEventListener('click', async () => {
    if (saving) return;
    const content = cleanText(textarea.value);
    const n = charLength(content);
    if (n === 0) {
      error.textContent = t('wish.empty');
      textarea.focus();
      return;
    }
    if (n > WISH_MAX) {
      error.textContent = t('wish.tooLong', { max: WISH_MAX });
      return;
    }
    if (opts.edit) {
      saving = true;
      confirm.disabled = cancel.disabled = true;
      try {
        await opts.edit.save({ ...draft, content });
      } catch (e) {
        error.textContent = e instanceof Error ? e.message : String(e);
        return;
      } finally {
        saving = false;
        confirm.disabled = cancel.disabled = false;
      }
    }
    close();
    opts.onNext({ ...draft, content });
  });

  applyColor();
  updateCounter();
  document.body.append(layer);
  if (matchMedia('(pointer: fine)').matches) textarea.focus();
}
