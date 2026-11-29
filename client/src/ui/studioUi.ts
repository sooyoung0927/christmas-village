import { t } from '../i18n';
import './photo.css';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function button(text: string, primary = false): HTMLButtonElement {
  const b = el('button', `btn ${primary ? 'btn-primary' : 'btn-secondary'}`, text);
  b.type = 'button';
  return b;
}

export interface StudioChoiceOptions {
  /** 광장에 접속해 있어야 같이 찍기를 고를 수 있다 */
  canGroup: boolean;
  onSolo(): void;
  onGroup(): void;
  onClose(): void;
}

/** 사진 기기를 눌렀을 때: 혼자 찍기 / 친구랑 같이 찍기 */
export function openStudioChoice(o: StudioChoiceOptions): void {
  const layer = el('div', 'ob-layer');
  const card = el('div', 'card ob-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', t('studio.name'));
  card.append(el('h2', 'ob-title', t('studio.title')));
  card.append(el('p', 'studio-busy-text', o.canGroup ? t('studio.whoWith') : t('studio.offlineSolo')));

  const row = el('div', 'ob-options studio-choice');
  row.style.setProperty('--cols', '2');
  const option = (icon: string, label: string, onClick: () => void, disabled = false) => {
    const b = el('button', 'ob-option');
    b.type = 'button';
    b.disabled = disabled;
    b.append(el('span', 'ob-option-icon', icon), el('span', 'ob-option-text', label));
    b.addEventListener('click', () => {
      layer.remove();
      onClick();
    });
    row.append(b);
  };
  option('🙂', t('studio.solo'), o.onSolo);
  option('👫', t('studio.group'), o.onGroup, !o.canGroup);
  card.append(row);

  const actions = el('div', 'ob-actions');
  const close = button(t('common.close'));
  close.addEventListener('click', () => {
    layer.remove();
    o.onClose();
  });
  actions.append(close);
  card.append(actions);
  layer.append(card);
  document.body.append(layer);
}

export interface FriendPickerOptions {
  /** 지금 광장에서 초대할 수 있는 사람들 */
  players: { id: string; nickname: string }[];
  /** 더 고를 수 있는 사람 수 */
  max: number;
  onInvite(ids: string[]): void;
  onClose(): void;
}

/** 같은 광장 사람 중에서 같이 찍을 사람 고르기 */
export function openFriendPicker(o: FriendPickerOptions): { close(): void } {
  const layer = el('div', 'ob-layer studio-picker-layer');
  const card = el('div', 'card ob-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', t('studio.pickAria'));
  card.append(el('h2', 'ob-title', t('studio.pickTitle')));
  const hint = el('p', 'studio-busy-text');
  hint.setAttribute('aria-live', 'polite');
  card.append(hint);

  const chosen = new Set<string>();
  const list = el('div', 'studio-picker');
  const send = button(t('studio.sendInvite'), true);
  const refresh = () => {
    send.disabled = chosen.size === 0;
    hint.textContent = o.players.length === 0
      ? t('studio.nobody')
      : o.max <= 0
        ? t('studio.full')
        : t('studio.inviteGoes', { n: chosen.size, max: o.max });
  };
  for (const p of o.players) {
    const b = el('button', 'ob-option studio-picker-item');
    b.type = 'button';
    b.append(el('span', 'ob-option-text', p.nickname || t('common.noName')));
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      if (chosen.has(p.id)) chosen.delete(p.id);
      else if (chosen.size < o.max) chosen.add(p.id);
      b.setAttribute('aria-pressed', String(chosen.has(p.id)));
      refresh();
    });
    list.append(b);
  }
  if (o.players.length) card.append(list);

  const actions = el('div', 'ob-actions');
  const close = button(o.players.length ? t('common.cancel') : t('common.close'));
  close.addEventListener('click', () => {
    layer.remove();
    o.onClose();
  });
  send.addEventListener('click', () => {
    if (!chosen.size) return;
    layer.remove();
    o.onInvite([...chosen]);
  });
  actions.append(close);
  if (o.players.length) actions.append(send);
  card.append(actions);
  refresh();
  layer.append(card);
  document.body.append(layer);
  return { close: () => layer.remove() };
}

/** 초대받은 사람 화면 위쪽: "OO님이 같이 찍자고 해요 [괜찮아요] [같이 찍기]" */
export class StudioInviteCard {
  private readonly root = el('div', 'studio-requests');
  private item: HTMLElement | null = null;

  constructor() {
    document.body.append(this.root);
  }

  show(nickname: string, onAnswer: (ok: boolean) => void): void {
    this.hide();
    const item = el('div', 'card studio-request');
    item.setAttribute('role', 'alertdialog');
    item.append(el('span', 'studio-request-text', t('studio.request', { name: nickname })));
    const no = button(t('studio.decline'));
    const yes = button(t('studio.accept'), true);
    item.append(no, yes);
    const answer = (ok: boolean) => {
      this.hide();
      onAnswer(ok);
    };
    no.addEventListener('click', () => answer(false));
    yes.addEventListener('click', () => answer(true));
    this.item = item;
    this.root.append(item);
  }

  get isOpen(): boolean {
    return !!this.item;
  }

  hide(): void {
    this.item?.remove();
    this.item = null;
  }
}
