import { t } from '../i18n';
import './campfire.css';
import { BURN } from '../constants';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export interface BurnCardOptions {
  onBurn(text: string): void;
  onCancel(): void;
}

/** 걱정 쪽지 쓰기 카드. 쓴 내용은 저장하지 않고 바로 태운다 */
export function openBurnCard(o: BurnCardOptions): void {
  const layer = el('div', 'ob-layer');
  const card = el('div', 'card ob-card burn-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', t('burn.aria'));
  card.append(el('h2', 'ob-title', t('burn.title')));
  card.append(el('p', 'burn-hint', t('burn.hint')));

  const paper = el('div', 'burn-paper');
  const text = el('textarea', 'burn-text');
  text.rows = 3;
  text.placeholder = t('burn.placeholder');
  const counter = el('div', 'burn-counter');
  paper.append(text, counter);
  card.append(paper);

  const error = el('p', 'ob-error');
  const actions = el('div', 'ob-actions');
  const cancel = el('button', 'btn btn-secondary', t('common.cancel'));
  const burn = el('button', 'btn btn-primary', t('burn.burn'));
  cancel.type = burn.type = 'button';
  actions.append(cancel, burn);
  card.append(error, actions);
  layer.append(card);
  document.body.append(layer);

  const len = () => [...text.value.trim()].length;
  const refresh = () => {
    counter.textContent = `${len()}/${BURN.maxChars}`;
    counter.classList.toggle('over', len() > BURN.maxChars);
    error.textContent = '';
  };
  text.addEventListener('input', refresh);
  refresh();
  if (matchMedia('(pointer: fine)').matches) text.focus();

  cancel.addEventListener('click', () => {
    layer.remove();
    o.onCancel();
  });
  burn.addEventListener('click', () => {
    const n = len();
    if (n === 0) {
      error.textContent = t('burn.empty');
      return;
    }
    if (n > BURN.maxChars) {
      error.textContent = t('burn.tooLong', { max: BURN.maxChars });
      return;
    }
    layer.remove();
    o.onBurn(text.value.trim());
  });
}

/** 멍 때리는 동안 화면 아래 작은 안내 + 일어나기. 닫는 함수를 돌려준다 */
export function openRestOverlay(caption: string, onStand: () => void): () => void {
  const bar = el('div', 'rest-bar');
  bar.append(el('span', 'rest-caption', caption));
  const stand = el('button', 'btn btn-secondary rest-stand', t('rest.stand'));
  stand.type = 'button';
  stand.addEventListener('click', onStand);
  bar.append(stand);
  document.body.append(bar);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') onStand();
  };
  window.addEventListener('keydown', onKey);
  return () => {
    bar.remove();
    window.removeEventListener('keydown', onKey);
  };
}
