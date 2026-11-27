import './wish.css';

export interface PlacePanelHandlers {
  onLeft(): void;
  onRight(): void;
  onBack(): void;
  onConfirm(): void;
}

function button(cls: string, text: string, label?: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = text;
  if (label) b.setAttribute('aria-label', label);
  return b;
}

const HINT = '트리를 누르거나 끌어서 걸 곳을 골라요';

/** 소원 위치 고르기 화면 아래쪽 패널: 안내 + ◀ 뒤로 / 여기에 걸기 ▶ */
export class WishPlacePanel {
  private readonly layer = document.createElement('div');
  private readonly status = document.createElement('p');
  private readonly confirm = button('btn btn-primary', '여기에 걸기');
  private readonly back = button('btn btn-secondary', '뒤로');
  private readonly left = button('btn btn-secondary wp-turn', '◀', '트리 왼쪽으로 돌리기');
  private readonly right = button('btn btn-secondary wp-turn', '▶', '트리 오른쪽으로 돌리기');
  private blocked = false;
  private busy = false;

  constructor(h: PlacePanelHandlers) {
    this.layer.className = 'ob-layer';
    const card = document.createElement('div');
    card.className = 'card ob-card wp-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', '소원 걸 곳 고르기');
    this.status.className = 'wp-status';
    this.status.setAttribute('aria-live', 'polite');

    const actions = document.createElement('div');
    actions.className = 'ob-actions';
    actions.append(this.left, this.back, this.confirm, this.right);
    card.append(this.status, actions);
    this.layer.append(card);
    document.body.append(this.layer);

    this.left.addEventListener('click', h.onLeft);
    this.right.addEventListener('click', h.onRight);
    this.back.addEventListener('click', h.onBack);
    this.confirm.addEventListener('click', h.onConfirm);
    this.setBlocked(false);
  }

  /** 다른 메모와 너무 가까우면 걸기 버튼을 막는다 */
  setBlocked(blocked: boolean): void {
    this.blocked = blocked;
    this.showStatus(blocked ? '다른 소원과 너무 가까워요. 다른 곳을 골라 주세요' : HINT, blocked);
    this.refresh();
  }

  setBusy(busy: boolean): void {
    this.busy = busy;
    this.confirm.textContent = busy ? '거는 중…' : '여기에 걸기';
    this.refresh();
  }

  /** 서버 오류 등 */
  showError(message: string): void {
    this.showStatus(message, true);
  }

  private showStatus(text: string, error: boolean): void {
    this.status.textContent = text;
    this.status.classList.toggle('error', error);
  }

  private refresh(): void {
    this.confirm.disabled = this.blocked || this.busy;
    this.back.disabled = this.left.disabled = this.right.disabled = this.busy;
  }

  remove(): void {
    this.layer.remove();
  }
}
