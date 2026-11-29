import './plazaAdmin.css';
import { PLAZA_CAPACITY } from '../../../shared/plaza';
import { request } from '../core/http';
import { showToast } from './toast';

interface PlazaInfo {
  room: number;
  count: number;
  nicknames: string[];
}

export interface PlazaAdminDeps {
  currentRoom(): number;
  /** 지금 하던 걸(대관람차·사진관 등) 하는 중이면 옮기지 않는다 */
  isBusy(): boolean;
  switchTo(room: number): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/**
 * 주인장 전용 광장 관리 카드: 광장마다 몇 명·누가 있는지 보고, 눌러서 그 광장으로 옮긴다.
 * 사람이 있는 광장과 내가 있는 광장만 보여 주고, 나머지는 빈 광장 수로만.
 */
export function createPlazaAdmin(anchor: HTMLElement, d: PlazaAdminDeps) {
  const panel = el('div', 'card plaza-admin hidden');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', '광장 관리');
  const head = el('div', 'pa-head');
  head.append(el('span', 'pa-title', '🔑 광장 관리'));
  const reload = el('button', 'pa-reload', '↻');
  reload.type = 'button';
  reload.setAttribute('aria-label', '새로고침');
  head.append(reload);
  const list = el('div', 'pa-list');
  const foot = el('div', 'pa-foot');
  panel.append(head, list, foot);
  document.body.append(panel);

  let loading = false;
  const load = async () => {
    if (loading) return;
    loading = true;
    list.replaceChildren(el('div', 'pa-empty', '불러오는 중'));
    foot.textContent = '';
    try {
      const { plazas } = await request<{ plazas: PlazaInfo[] }>('/api/admin/plazas');
      render(plazas);
    } catch (e) {
      list.replaceChildren(el('div', 'pa-empty', e instanceof Error ? e.message : '불러오지 못했어요'));
    } finally {
      loading = false;
    }
  };

  const render = (plazas: PlazaInfo[]) => {
    const here = d.currentRoom();
    const shown = plazas.filter((p) => p.count > 0 || p.room === here);
    const total = plazas.reduce((s, p) => s + p.count, 0);
    list.replaceChildren(
      ...shown.map((p) => {
        const row = el('div', 'pa-row');
        if (p.room === here) row.classList.add('here');
        const info = el('div', 'pa-info');
        info.append(el('div', 'pa-name', `광장 ${p.room} · ${p.count}/${PLAZA_CAPACITY}명`), el('div', 'pa-people', p.nicknames.join(', ') || '아무도 없어요'));
        row.append(info);
        if (p.room === here) row.append(el('span', 'pa-here', '여기'));
        else {
          const go = el('button', 'pa-go', '이동');
          go.type = 'button';
          go.disabled = p.count >= PLAZA_CAPACITY;
          go.addEventListener('click', () => moveTo(p.room));
          row.append(go);
        }
        return row;
      }),
    );
    const empties = plazas.filter((p) => !shown.includes(p));
    foot.replaceChildren(el('span', undefined, `모두 ${total}명${empties.length > 0 ? ` · 빈 광장 ${empties.length}곳` : ''}`));
    if (empties.length > 0) {
      const go = el('button', 'pa-go', `빈 광장 ${empties[0].room}(으)로`);
      go.type = 'button';
      go.addEventListener('click', () => moveTo(empties[0].room));
      foot.append(go);
    }
  };

  const moveTo = (room: number) => {
    if (d.isBusy()) {
      showToast('지금 하던 걸 마친 뒤에 옮겨 주세요');
      return;
    }
    d.switchTo(room);
    showToast(`광장 ${room}(으)로 옮겨요`);
    close();
  };

  const close = () => panel.classList.add('hidden');
  reload.addEventListener('click', () => void load());
  window.addEventListener('pointerdown', (e) => {
    if (!panel.classList.contains('hidden') && !panel.contains(e.target as Node) && e.target !== anchor) close();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });

  return {
    toggle(): void {
      if (panel.classList.contains('hidden')) {
        panel.classList.remove('hidden');
        void load();
      } else close();
    },
  };
}
