import './guide.css';
import { t } from '../i18n';
import type { MapZone } from './mapModal';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** 둘러보기 카드 한 칸. zone이 없으면 누를 수 없는 안내 줄 (숨은 선물처럼 한곳이 아닌 것) */
export interface ExploreItem {
  zone?: MapZone;
  desc: string;
}

/** 아래쪽 안내 띠: [화살표] 문구 [✕]. 화살표 각도는 라디안(0 = 화면 위쪽, 시계 방향), null이면 화살표 없음 */
export function createGuideBanner(onClose: () => void): { show(text: string, angle: number | null): void; hide(): void } {
  const root = el('div', 'guide-banner hidden');
  root.setAttribute('role', 'status');
  const arrow = el('span', 'guide-arrow', '➤');
  arrow.setAttribute('aria-hidden', 'true');
  const text = el('span', 'guide-text');
  const x = el('button', 'guide-close', '✕');
  x.type = 'button';
  x.setAttribute('aria-label', t('guide.close'));
  x.addEventListener('click', onClose);
  root.append(arrow, text, x);
  document.body.append(root);

  let lastText = '';
  return {
    show(msg, angle) {
      root.classList.remove('hidden');
      if (msg !== lastText) {
        lastText = msg;
        text.textContent = msg;
      }
      arrow.classList.toggle('hidden', angle === null);
      // ➤ 글자는 오른쪽을 가리키므로 -90도 돌려 위쪽을 0으로
      if (angle !== null) arrow.style.transform = `rotate(${(angle - Math.PI / 2).toFixed(3)}rad)`;
    },
    hide() {
      root.classList.add('hidden');
    },
  };
}

/** 소원을 건 뒤 "이제 이런 것도 해 봐요" 카드. 칸을 누르면 onDone(zone), 닫으면 onDone(null) */
export function openExploreCard(items: ExploreItem[], onDone: (zone: MapZone | null) => void): void {
  const layer = el('div', 'ob-layer guide-layer');
  const card = el('div', 'card ob-card guide-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', t('guide.exploreTitle'));
  card.append(el('h2', 'ob-title', t('guide.exploreTitle')), el('p', 'guide-sub', t('guide.exploreSub')));

  const close = (zone: MapZone | null) => {
    layer.remove();
    onDone(zone);
  };

  const grid = el('div', 'guide-grid');
  for (const item of items) {
    if (!item.zone) {
      grid.append(el('p', 'guide-note', item.desc));
      continue;
    }
    const zone = item.zone;
    const b = el('button', 'guide-item');
    b.type = 'button';
    const body = el('span', 'guide-item-body');
    body.append(el('span', 'guide-item-name', zone.label), el('span', 'guide-item-desc', item.desc));
    b.append(el('span', 'guide-item-icon', zone.icon), body);
    b.addEventListener('click', () => close(zone));
    grid.append(b);
  }
  card.append(grid, el('p', 'guide-tip', t('guide.exploreTip')));

  const later = el('button', 'btn btn-primary guide-later', t('guide.exploreLater'));
  later.type = 'button';
  later.addEventListener('click', () => close(null));
  card.append(later);

  layer.append(card);
  document.body.append(layer);
}
