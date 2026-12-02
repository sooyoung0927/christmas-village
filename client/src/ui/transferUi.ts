import { t } from '../i18n';
import './transfer.css';
import { formatTransferCode, isTransferCode, normalizeTransferCode, TRANSFER_CODE_LENGTH, type IssueTransferResponse } from '../../../shared/transfer';
import { showToast } from './toast';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** 꾸미기 카드 위에 겹쳐 뜨는 작은 카드. 닫으면 아래 카드로 돌아간다 */
function overlay(title: string): { layer: HTMLDivElement; card: HTMLDivElement; close(): void; onClose(fn: () => void): void } {
  const layer = el('div', 'tr-layer');
  const card = el('div', 'card tr-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', title);
  card.append(el('h2', 'ob-title', title));
  layer.append(card);
  document.body.append(layer);
  const handlers: (() => void)[] = [];
  const close = () => {
    layer.remove();
    window.removeEventListener('keydown', onKey, true);
    for (const fn of handlers) fn();
  };
  // 아래 카드(꾸미기)가 Esc를 받지 않게 먼저 가로챈다
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    close();
  };
  window.addEventListener('keydown', onKey, true);
  layer.addEventListener('pointerdown', (e) => {
    if (e.target === layer) close();
  });
  return { layer, card, close, onClose: (fn) => handlers.push(fn) };
}

const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** 원래 기기: 코드 받기 → 큰 글씨 코드 + 남은 시간 + 복사. 시간이 지나면 새 코드 받기 */
export function openTransferIssue(o: { issue(): Promise<IssueTransferResponse> }): void {
  const { card, close, onClose } = overlay(t('tr.issueTitle'));
  card.append(el('p', 'tr-text', t('tr.issueHow')));
  const codeBox = el('div', 'tr-code', t('tr.issuing'));
  const timer = el('p', 'tr-timer');
  const copy = el('button', 'tr-copy', t('tr.copy'));
  copy.type = 'button';
  copy.hidden = true;
  const again = el('button', 'btn btn-primary tr-again', t('tr.newCode'));
  again.type = 'button';
  again.hidden = true;
  card.append(codeBox, timer, copy, again, el('p', 'tr-note', t('tr.issueWhat')), el('p', 'tr-note', t('tr.bothDevices')));
  const actions = el('div', 'ob-actions');
  const closeBtn = el('button', 'btn btn-secondary', t('common.close'));
  closeBtn.type = 'button';
  closeBtn.addEventListener('click', close);
  actions.append(closeBtn);
  card.append(actions);

  let code = '';
  let tick = 0;
  onClose(() => clearInterval(tick));

  const load = async () => {
    clearInterval(tick);
    again.hidden = copy.hidden = true;
    codeBox.classList.remove('expired');
    codeBox.textContent = t('tr.issuing');
    timer.textContent = '';
    try {
      const r = await o.issue();
      code = r.code;
      codeBox.textContent = formatTransferCode(code);
      copy.hidden = false;
      const update = () => {
        const left = r.expiresAt - Date.now();
        if (left > 0) {
          timer.textContent = t('tr.validFor', { time: mmss(left) });
          return;
        }
        clearInterval(tick);
        codeBox.classList.add('expired');
        timer.textContent = t('tr.expired');
        copy.hidden = true;
        again.hidden = false;
      };
      update();
      tick = window.setInterval(update, 1000);
    } catch (e) {
      codeBox.textContent = '—';
      timer.textContent = e instanceof Error ? e.message : t('tr.issueFail');
      again.hidden = false;
    }
  };
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(code);
      showToast(t('tr.copied'));
    } catch {
      /* 복사가 안 되는 환경: 화면의 코드를 보고 입력하면 된다 */
    }
  });
  again.addEventListener('click', () => void load());
  void load();
  closeBtn.focus();
}

/** 새 기기: 코드 넣기 → 맞으면 redeem이 저장하고 다시 불러온다 (실패하면 오류를 보여 주고 그대로) */
export function openTransferRedeem(o: { redeem(code: string): Promise<void> }): void {
  const { card, close } = overlay(t('tr.redeemTitle'));
  card.append(el('p', 'tr-text', t('tr.redeemHow')));
  // 원래 캐릭터가 어디 있는지 모르는 사람이 많다: 기기·브라우저마다 따로라 카톡 인앱 등에 그대로 있다
  card.append(el('p', 'tr-where', t('tr.whereSaved')));
  const input = el('input', 'ob-input tr-input');
  input.type = 'text';
  input.placeholder = t('tr.codePlaceholder');
  input.maxLength = TRANSFER_CODE_LENGTH + 3;
  input.autocomplete = 'off';
  input.autocapitalize = 'characters';
  input.spellcheck = false;
  input.enterKeyHint = 'done';
  input.setAttribute('aria-label', t('tr.redeemTitle'));
  const error = el('p', 'ob-error');
  error.setAttribute('aria-live', 'polite');
  const actions = el('div', 'ob-actions');
  const cancel = el('button', 'btn btn-secondary', t('common.cancel'));
  const go = el('button', 'btn btn-primary', t('tr.redeem'));
  cancel.type = go.type = 'button';
  actions.append(cancel, go);
  card.append(input, error, actions);
  cancel.addEventListener('click', close);

  // 입력하는 대로 대문자 + 세 글자 뒤 하이픈
  input.addEventListener('input', () => {
    const c = normalizeTransferCode(input.value).slice(0, TRANSFER_CODE_LENGTH);
    input.value = c.length > 3 ? formatTransferCode(c) : c;
    error.textContent = '';
  });
  let busy = false;
  const submit = async () => {
    if (busy) return;
    const code = normalizeTransferCode(input.value);
    if (!isTransferCode(code)) {
      error.textContent = t('tr.badFormat');
      input.focus();
      return;
    }
    busy = true;
    go.disabled = cancel.disabled = true;
    go.textContent = t('tr.redeeming');
    try {
      await o.redeem(code);
    } catch (e) {
      error.textContent = e instanceof Error ? e.message : t('tr.redeemFail');
      busy = false;
      go.disabled = cancel.disabled = false;
      go.textContent = t('tr.redeem');
    }
  };
  go.addEventListener('click', () => void submit());
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) void submit();
  });
  input.focus();
}
