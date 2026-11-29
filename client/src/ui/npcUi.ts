import { t } from '../i18n';
import './npc.css';
import { NPC } from '../constants';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** 카드 틀: 머리(얼굴·이름·✕) + 말풍선 + 버튼 줄. ✕를 누르면 onClose */
function makeCard(onClose: () => void): { layer: HTMLDivElement; line: HTMLParagraphElement; actions: HTMLDivElement; remove(): void } {
  const layer = el('div', 'ob-layer');
  const card = el('div', 'card ob-card npc-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', t('npc.talkAria', { name: t('npc.name') }));
  const head = el('div', 'npc-head');
  const x = el('button', 'npc-close', '✕');
  x.type = 'button';
  x.setAttribute('aria-label', t('common.close'));
  head.append(el('span', 'npc-avatar', '☃️'), el('span', 'npc-name', t('npc.name')), x);
  const line = el('p', 'npc-line');
  line.setAttribute('aria-live', 'polite');
  const actions = el('div', 'npc-actions');
  card.append(head, line, actions);
  layer.append(card);
  document.body.append(layer);
  const remove = () => layer.remove();
  x.addEventListener('click', () => {
    remove();
    onClose();
  });
  return { layer, line, actions, remove };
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

/** 아이콘 위·글자 아래인 큼직한 선택 칸 */
function choice(icon: string, label: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', 'npc-choice');
  b.type = 'button';
  b.append(el('span', 'npc-choice-icon', icon), el('span', 'npc-choice-text', label));
  b.addEventListener('click', onClick);
  return b;
}

export interface NpcMenuOptions {
  onTalk(): void;
  onPhoto(): void;
  onClose(): void;
}

/** 처음 말 걸면: 인사 + [대화하기] [트리 앞에서 사진] (닫기는 ✕) */
export function openNpcMenu(o: NpcMenuOptions): void {
  let finish = () => {};
  const { line, actions, remove } = makeCard(() => {
    finish();
    o.onClose();
  });
  finish = typeText(line, t('npc.greeting'));
  actions.classList.add('npc-actions-grid');
  actions.append(
    choice('💬', t('npc.chat'), () => {
      finish();
      remove();
      o.onTalk();
    }),
    choice('📸', t('npc.photo'), () => {
      finish();
      remove();
      o.onPhoto();
    }),
  );
}

export interface NpcTalkOptions {
  /** 다음 대사 (무작위) */
  nextLine(): string;
  onClose(): void;
}

/** 대화: 대사 하나를 타이핑으로 보여 주고, "또 이야기해 줘"로 다른 대사 (닫기는 ✕) */
export function openNpcTalk(o: NpcTalkOptions): void {
  let finish = () => {};
  const { line, actions } = makeCard(() => {
    finish();
    o.onClose();
  });
  finish = typeText(line, o.nextLine());
  const more = el('button', 'btn btn-primary npc-more', t('npc.more'));
  more.type = 'button';
  more.addEventListener('click', () => {
    finish();
    finish = typeText(line, o.nextLine());
  });
  actions.append(more);
}
