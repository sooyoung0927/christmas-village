import { t, type Key } from '../i18n';
import './vending.css';
import { VENDING } from '../constants';

export type Drink = (typeof VENDING.drinks)[number];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** 자판기 카드: 음료 4개 중 하나를 누르면 바로 뽑는다 */
export function openVendingCard(o: { onPick(d: Drink): void; onClose(): void }): void {
  const layer = el('div', 'ob-layer');
  const card = el('div', 'card ob-card vend-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', t('vend.aria'));
  card.append(el('h2', 'ob-title', t('vend.title')), el('p', 'vend-sub', t('vend.sub')));

  const row = el('div', 'ob-options');
  row.style.setProperty('--cols', '2');
  for (const d of VENDING.drinks) {
    const b = el('button', 'ob-option');
    b.type = 'button';
    b.append(el('span', 'ob-option-icon', d.icon), el('span', 'ob-option-text', t(`drink.${d.id}` as Key)));
    b.addEventListener('click', () => {
      layer.remove();
      o.onPick(d);
    });
    row.append(b);
  }
  card.append(row);

  const actions = el('div', 'ob-actions');
  const close = el('button', 'btn btn-secondary', t('common.close'));
  close.type = 'button';
  close.addEventListener('click', () => {
    layer.remove();
    o.onClose();
  });
  actions.append(close);
  card.append(actions);
  layer.append(card);
  document.body.append(layer);
}
