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
  card.setAttribute('aria-label', '따뜻한 음료 자판기');
  card.append(el('h2', 'ob-title', '♨ 따뜻한 음료 자판기'), el('p', 'vend-sub', '마시고 싶은 걸 골라요. 몸도 마음도 따뜻해질 거예요'));

  const row = el('div', 'ob-options');
  row.style.setProperty('--cols', '2');
  for (const d of VENDING.drinks) {
    const b = el('button', 'ob-option');
    b.type = 'button';
    b.append(el('span', 'ob-option-icon', d.icon), el('span', 'ob-option-text', d.label));
    b.addEventListener('click', () => {
      layer.remove();
      o.onPick(d);
    });
    row.append(b);
  }
  card.append(row);

  const actions = el('div', 'ob-actions');
  const close = el('button', 'btn btn-secondary', '닫기');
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
