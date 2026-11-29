import { t } from '../i18n';
import './map.css';

export interface MapZone {
  icon: string;
  label: string;
  /** 순간이동 위치 (월드) */
  x: number;
  z: number;
  /** 도착해서 바라볼 방향 */
  facing: number;
}

export interface MapModalOptions {
  /** 항공샷 캔버스 (가운데 = 월드 원점, 한 변 = 2·radius). 이미지로 인코딩하지 않고 그대로 붙인다 */
  image: HTMLCanvasElement;
  zones: MapZone[];
  me: { x: number; z: number };
  radius: number;
  onPick(zone: MapZone): void;
  onClose(): void;
}

/** 지도 모달: 항공샷 위에 구역 아이콘과 내 위치 */
export function openMapModal(o: MapModalOptions): void {
  const layer = document.createElement('div');
  layer.className = 'map-layer';
  const card = document.createElement('div');
  card.className = 'card map-card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', t('map.aria'));

  const title = document.createElement('h2');
  title.className = 'ob-title';
  title.textContent = t('map.title');
  const hint = document.createElement('p');
  hint.className = 'map-hint';
  hint.textContent = t('map.hint');

  const view = document.createElement('div');
  view.className = 'map-view';
  const img = o.image;
  img.className = 'map-shot';
  img.setAttribute('role', 'img');
  img.setAttribute('aria-label', t('map.imgAria'));
  view.append(img);

  // 월드 (x, z) → 지도 위 % (위쪽 = -Z)
  const place = (el: HTMLElement, x: number, z: number) => {
    el.style.left = `${((x + o.radius) / (2 * o.radius)) * 100}%`;
    el.style.top = `${((z + o.radius) / (2 * o.radius)) * 100}%`;
  };

  const close = () => {
    layer.remove();
    window.removeEventListener('keydown', onKey);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      close();
      o.onClose();
    }
  };

  for (const zone of o.zones) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'map-zone';
    b.setAttribute('aria-label', t('map.goTo', { place: zone.label }));
    const icon = document.createElement('span');
    icon.className = 'map-zone-icon';
    icon.textContent = zone.icon;
    const label = document.createElement('span');
    label.className = 'map-zone-label';
    label.textContent = zone.label;
    b.append(icon, label);
    place(b, zone.x, zone.z);
    b.addEventListener('click', () => {
      close();
      o.onPick(zone);
    });
    view.append(b);
  }

  const me = document.createElement('div');
  me.className = 'map-me';
  me.textContent = t('map.me');
  place(me, o.me.x, o.me.z);
  view.append(me);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn btn-secondary map-close';
  closeBtn.textContent = t('common.close');
  closeBtn.addEventListener('click', () => {
    close();
    o.onClose();
  });

  card.append(title, hint, view, closeBtn);
  layer.append(card);
  layer.addEventListener('click', (e) => {
    if (e.target === layer) {
      close();
      o.onClose();
    }
  });
  window.addEventListener('keydown', onKey);
  document.body.append(layer);
}
