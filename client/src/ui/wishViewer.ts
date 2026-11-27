import './wish.css';
import type { Wish } from '../../../shared/wish';
import { WISH_PAPER } from '../constants';

let current: HTMLDivElement | null = null;

function formatDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/** 트리에 걸린 메모를 탭하면 크게 보여준다. 바깥을 누르거나 닫기로 닫힌다. */
export function showWish(wish: Wish): void {
  current?.remove();
  const layer = document.createElement('div');
  layer.className = 'wish-view-layer';
  const memo = document.createElement('div');
  memo.className = 'wish-view';
  memo.style.setProperty('--paper', WISH_PAPER[wish.color].css);
  memo.setAttribute('role', 'dialog');
  memo.setAttribute('aria-label', `${wish.nickname}님의 소원`);

  const text = document.createElement('p');
  text.className = 'wish-view-text';
  text.textContent = wish.content; // 사용자 입력은 textContent로만
  const by = document.createElement('p');
  by.className = 'wish-view-by';
  by.textContent = `- ${wish.nickname} · ${formatDate(wish.createdAt)}`;
  const close = document.createElement('button');
  close.className = 'btn btn-secondary wish-view-close';
  close.type = 'button';
  close.textContent = '닫기';

  memo.append(text, by);
  if (wish.isPrivate) memo.append(Object.assign(document.createElement('p'), { className: 'wish-view-private', textContent: '🔒 나만 볼 수 있는 소원이에요' }));
  memo.append(close);
  layer.append(memo);
  document.body.append(layer);
  current = layer;

  const dismiss = () => {
    layer.remove();
    if (current === layer) current = null;
    window.removeEventListener('keydown', onKey);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') dismiss();
  };
  close.addEventListener('click', dismiss);
  layer.addEventListener('pointerdown', (e) => {
    if (e.target === layer) dismiss();
  });
  window.addEventListener('keydown', onKey);
  close.focus();
}
