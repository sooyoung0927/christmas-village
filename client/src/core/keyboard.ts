const FORWARD = ['KeyW', 'ArrowUp'];
const BACK = ['KeyS', 'ArrowDown'];
const LEFT = ['KeyA', 'ArrowLeft'];
const RIGHT = ['KeyD', 'ArrowRight'];

function isTypingTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  return t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT';
}

export class KeyboardInput {
  private readonly down = new Set<string>();
  private jumpQueued = false;
  /** 모바일 가상 조이스틱 (x = 오른쪽, z = 앞, 길이 0~1) */
  private stick = { x: 0, z: 0 };
  private _enabled = true;

  /** false면 이동/점프 입력을 무시한다 (온보딩 등 UI가 열렸을 때) */
  get enabled(): boolean {
    return this._enabled;
  }
  set enabled(v: boolean) {
    this._enabled = v;
    this.down.clear();
    this.jumpQueued = false;
    this.stick = { x: 0, z: 0 };
  }

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => {
      if (!this._enabled || isTypingTarget(e.target)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) this.jumpQueued = true;
      }
      if (e.code.startsWith('Arrow')) e.preventDefault();
      this.down.add(e.code);
    });
    target.addEventListener('keyup', (e) => this.down.delete(e.code));
    target.addEventListener('blur', () => this.down.clear());
  }

  private any(codes: string[]): boolean {
    return codes.some((c) => this.down.has(c));
  }

  /** x = 오른쪽(+)/왼쪽(-), z = 앞(+)/뒤(-). 키보드가 눌려 있으면 키보드, 아니면 조이스틱 */
  getMoveAxes(): { x: number; z: number } {
    const kx = (this.any(RIGHT) ? 1 : 0) - (this.any(LEFT) ? 1 : 0);
    const kz = (this.any(FORWARD) ? 1 : 0) - (this.any(BACK) ? 1 : 0);
    if (kx !== 0 || kz !== 0) return { x: kx, z: kz };
    return { ...this.stick };
  }

  /** 가상 조이스틱 입력 (길이 1을 넘지 않게) */
  setStick(x: number, z: number): void {
    if (!this._enabled) return;
    const len = Math.hypot(x, z);
    this.stick = len > 1 ? { x: x / len, z: z / len } : { x, z };
  }

  /** 화면 점프 버튼 */
  queueJump(): void {
    if (this._enabled) this.jumpQueued = true;
  }

  consumeJump(): boolean {
    const j = this.jumpQueued;
    this.jumpQueued = false;
    return j;
  }
}
