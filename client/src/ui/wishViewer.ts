import { formatMonthDay, t } from '../i18n';
import './wish.css';
import type { Wish } from '../../../shared/wish';
import { WISH_PAPER } from '../constants';

let current: HTMLDivElement | null = null;

function formatDate(ms: number): string {
  return formatMonthDay(new Date(ms));
}

export interface WishViewOptions {
  /** 있으면 '신고하기'를 보여 준다. 신고가 끝나면(성공) true */
  onReport?: () => Promise<boolean>;
  /** 이 기기에서 이미 신고한 소원 */
  reported?: boolean;
  /** 있으면 '고치기' 버튼 (내 소원). 누르면 보기 창은 닫힌다 */
  onEdit?: () => void;
}

/** 신고하기 → 한 번 더 확인 → 신고. 종이 아래쪽에 작게 */
function reportRow(opts: WishViewOptions, dismiss: () => void): HTMLDivElement {
  const row = document.createElement('div');
  row.className = 'wish-view-report';
  const mk = (text: string, cls = 'wish-view-report-btn') => Object.assign(document.createElement('button'), { type: 'button', className: cls, textContent: text });

  const idle = () => {
    if (opts.reported) {
      row.replaceChildren(Object.assign(document.createElement('span'), { className: 'wish-view-report-done', textContent: t('wish.reportedDone') }));
      return;
    }
    const open = mk(t('wish.report'));
    open.addEventListener('click', confirm);
    row.replaceChildren(open);
  };
  const confirm = () => {
    const q = Object.assign(document.createElement('span'), { className: 'wish-view-report-q', textContent: t('wish.reportQ') });
    const yes = mk(t('wish.reportYes'), 'wish-view-report-btn strong');
    const no = mk(t('common.cancel'));
    no.addEventListener('click', idle);
    yes.addEventListener('click', async () => {
      yes.disabled = no.disabled = true;
      if (await opts.onReport!()) dismiss();
      else idle();
    });
    row.replaceChildren(q, yes, no);
  };
  idle();
  return row;
}

/** 트리에 걸린 메모를 탭하면 크게 보여준다. 바깥을 누르거나 닫기로 닫힌다. */
export function showWish(wish: Wish, opts: WishViewOptions = {}): void {
  current?.remove();
  const layer = document.createElement('div');
  layer.className = 'wish-view-layer';
  const memo = document.createElement('div');
  memo.className = 'wish-view';
  memo.style.setProperty('--paper', WISH_PAPER[wish.color].css);
  memo.setAttribute('role', 'dialog');
  memo.setAttribute('aria-label', t('wish.ofName', { name: wish.nickname }));

  const text = document.createElement('p');
  text.className = 'wish-view-text';
  text.textContent = wish.content; // 사용자 입력은 textContent로만
  const by = document.createElement('p');
  by.className = 'wish-view-by';
  by.textContent = `- ${wish.nickname} · ${formatDate(wish.createdAt)}`;
  const close = document.createElement('button');
  close.className = 'btn btn-secondary wish-view-close';
  close.type = 'button';
  close.textContent = t('common.close');

  memo.append(text, by);
  if (wish.isPrivate) memo.append(Object.assign(document.createElement('p'), { className: 'wish-view-private', textContent: t('wish.privateNote') }));
  if (opts.onEdit) {
    const row = document.createElement('div');
    row.className = 'wish-view-actions';
    const edit = document.createElement('button');
    edit.className = 'btn wish-view-close wish-view-edit';
    edit.type = 'button';
    edit.textContent = t('wish.edit');
    edit.addEventListener('click', () => {
      dismiss();
      opts.onEdit!();
    });
    row.append(close, edit);
    memo.append(row);
  } else memo.append(close);
  if (opts.onReport) memo.append(reportRow(opts, () => dismiss()));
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
