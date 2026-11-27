import './npc.css';
import { NPC } from '../constants';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function makeCard(): { layer: HTMLDivElement; card: HTMLDivElement; line: HTMLParagraphElement; actions: HTMLDivElement } {
  const layer = el('div', 'ob-layer');
  const card = el('div', 'card ob-card npc-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', `${NPC.name}와 이야기`);
  const head = el('div', 'npc-head');
  head.append(el('span', 'npc-avatar', '☃️'), el('span', 'npc-name', NPC.name));
  const line = el('p', 'npc-line');
  line.setAttribute('aria-live', 'polite');
  const actions = el('div', 'npc-actions');
  card.append(head, line, actions);
  layer.append(card);
  document.body.append(layer);
  return { layer, card, line, actions };
}

/** 한 글자씩 타이핑. 누르면 바로 끝까지 */
function typeText(target: HTMLElement, text: string): () => void {
  const chars = [...text];
  let i = 0;
  target.textContent = '';
  const timer = window.setInterval(() => {
    i++;
    target.textContent = chars.slice(0, i).join('');
    if (i >= chars.length) window.clearInterval(timer);
  }, 1000 / NPC.typeSpeed);
  const finish = () => {
    window.clearInterval(timer);
    target.textContent = text;
  };
  target.addEventListener('click', finish, { once: true });
  return finish;
}

function button(label: string, primary: boolean, onClick: () => void): HTMLButtonElement {
  const b = el('button', `btn ${primary ? 'btn-primary' : 'btn-secondary'}`, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

export interface NpcMenuOptions {
  onTalk(): void;
  onPhoto(): void;
  onClose(): void;
}

/** 처음 말 걸면: 인사 + 대화하기 / 트리 앞에서 사진 찍기 / 닫기 */
export function openNpcMenu(o: NpcMenuOptions): void {
  const { layer, line, actions } = makeCard();
  typeText(line, NPC.greeting);
  const close = () => layer.remove();
  actions.append(
    button('💬 대화하기', true, () => {
      close();
      o.onTalk();
    }),
    button('📸 트리 앞에서 사진 찍기', true, () => {
      close();
      o.onPhoto();
    }),
    button('닫기', false, () => {
      close();
      o.onClose();
    }),
  );
}

export interface NpcTalkOptions {
  /** 다음 대사 (무작위) */
  nextLine(): string;
  onClose(): void;
}

/** 대화: 대사 하나를 타이핑으로 보여 주고, "또 이야기해 줘"로 다른 대사 */
export function openNpcTalk(o: NpcTalkOptions): void {
  const { layer, line, actions } = makeCard();
  let finish = typeText(line, o.nextLine());
  actions.append(
    button('💬 또 이야기해 줘', true, () => {
      finish();
      finish = typeText(line, o.nextLine());
    }),
    button('닫기', false, () => {
      finish();
      layer.remove();
      o.onClose();
    }),
  );
}
