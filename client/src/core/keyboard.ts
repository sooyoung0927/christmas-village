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
  private _enabled = true;

  /** false면 이동/점프 입력을 무시한다 (온보딩 등 UI가 열렸을 때) */
  get enabled(): boolean {
    return this._enabled;
  }
  set enabled(v: boolean) {
    this._enabled = v;
    this.down.clear();
    this.jumpQueued = false;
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

  /** x = 오른쪽(+)/왼쪽(-), z = 앞(+)/뒤(-) */
  getMoveAxes(): { x: number; z: number } {
    return {
      x: (this.any(RIGHT) ? 1 : 0) - (this.any(LEFT) ? 1 : 0),
      z: (this.any(FORWARD) ? 1 : 0) - (this.any(BACK) ? 1 : 0),
    };
  }

  consumeJump(): boolean {
    const j = this.jumpQueued;
    this.jumpQueued = false;
    return j;
  }
}
