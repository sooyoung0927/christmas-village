import './photo.css';
import { STUDIO_MAX } from '../../../shared/plaza';
import { iGa } from '../utils/korean';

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

export interface StudioBusyOptions {
  hostName: string;
  /** 지금 사진관에 선 사람 수 (찍는 사람 포함) */
  count: number;
  /** 줄 선 사람 수 */
  queued: number;
  onAsk(): void;
  onCancelAsk(): void;
  onQueue(): void;
  onClose(): void;
}

export interface StudioBusyCard {
  /** 같이 찍자고 한 뒤 대답이 왔을 때 (ok면 카드가 닫힌다) */
  answered(ok: boolean): void;
  close(): void;
}

/** 누가 사진관을 쓰는 중일 때: 같이 찍자고 하기 / 줄 서기 */
export function openStudioBusy(o: StudioBusyOptions): StudioBusyCard {
  const layer = el('div', 'ob-layer');
  const card = el('div', 'card ob-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', '사진관 사용 중');
  card.append(el('h2', 'ob-title', '📸 사진 찍는 중이에요'));
  const text = el('p', 'studio-busy-text');
  text.setAttribute('aria-live', 'polite');
  card.append(text);

  const actions = el('div', 'ob-actions');
  const close = button('닫기');
  const queue = button('🚶 줄 서기');
  const ask = button('🙋 같이 찍자고 하기', true);
  const cancel = button('그만 물어보기');
  card.append(actions);
  layer.append(card);
  document.body.append(layer);

  const full = o.count >= STUDIO_MAX;
  const idle = (msg: string) => {
    text.textContent = msg;
    actions.replaceChildren(close, queue, ...(full ? [] : [ask]));
  };
  const lineInfo = o.queued > 0 ? ` · 줄 ${o.queued}명` : '';
  idle(
    full
      ? `${iGa(`${o.hostName}님`)} 친구들과 찍는 중이에요 (${o.count}/${STUDIO_MAX}명${lineInfo}). 줄을 서면 차례가 됐을 때 알려 줄게요`
      : `${iGa(`${o.hostName}님`)} 찍는 중이에요 (${o.count}/${STUDIO_MAX}명${lineInfo}). 같이 찍자고 물어보거나 줄을 설 수 있어요`,
  );

  const remove = () => layer.remove();
  close.addEventListener('click', () => {
    remove();
    o.onClose();
  });
  queue.addEventListener('click', () => {
    remove();
    o.onQueue();
  });
  ask.addEventListener('click', () => {
    text.textContent = `${o.hostName}님에게 물어보는 중… 🙋`;
    actions.replaceChildren(cancel);
    o.onAsk();
  });
  cancel.addEventListener('click', () => {
    o.onCancelAsk();
    idle('물어보기를 그만뒀어요');
  });

  return {
    answered(ok) {
      if (ok) remove();
      else idle(`${o.hostName}님이 지금은 어렵대요. 줄을 서서 기다려 볼까요?`);
    },
    close: remove,
  };
}

/** 찍는 사람 화면 위쪽: "OO님이 같이 찍고 싶어 해요 [같이 찍기] [괜찮아요]" */
export class StudioRequests {
  private readonly root = el('div', 'studio-requests');
  private readonly items = new Map<string, HTMLElement>();

  constructor() {
    document.body.append(this.root);
  }

  add(id: string, nickname: string, onAnswer: (ok: boolean) => void): void {
    this.remove(id);
    const item = el('div', 'card studio-request');
    item.append(el('span', 'studio-request-text', `🙋 ${iGa(`${nickname}님`)} 같이 찍고 싶어 해요`));
    const no = button('괜찮아요');
    const yes = button('같이 찍기', true);
    item.append(no, yes);
    const answer = (ok: boolean) => {
      this.remove(id);
      onAnswer(ok);
    };
    no.addEventListener('click', () => answer(false));
    yes.addEventListener('click', () => answer(true));
    this.items.set(id, item);
    this.root.append(item);
  }

  remove(id: string): void {
    this.items.get(id)?.remove();
    this.items.delete(id);
  }

  /** 지금 남아 있는 요청 id */
  ids(): string[] {
    return [...this.items.keys()];
  }

  clear(): void {
    for (const id of this.ids()) this.remove(id);
  }
}

/** 줄 서서 기다리는 동안 화면 위쪽 안내 */
export class StudioQueueBanner {
  private readonly root = el('div', 'card studio-queue hidden');
  private readonly text = el('span');

  constructor(onLeave: () => void) {
    const leave = button('그만 기다리기');
    leave.addEventListener('click', onLeave);
    this.root.append(this.text, leave);
    document.body.append(this.root);
  }

  show(position: number): void {
    this.text.textContent = `📸 사진관 줄 ${position}번째 · 차례가 되면 바로 시작해요`;
    this.root.classList.remove('hidden');
  }

  hide(): void {
    this.root.classList.add('hidden');
  }
}
