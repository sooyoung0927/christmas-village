/**
 * 화면을 차지하는 UI(온보딩, 소원 카드, 연출 등)는 한 번에 하나만.
 * 잠긴 동안 main에서 이동 입력·HUD 버튼을 끈다.
 */
export class UiLock {
  private busy = false;

  constructor(private readonly onChange: (busy: boolean) => void) {}

  get isBusy(): boolean {
    return this.busy;
  }

  /** 이미 잠겨 있으면 false */
  lock(): boolean {
    if (this.busy) return false;
    this.busy = true;
    this.onChange(true);
    return true;
  }

  unlock(): void {
    if (!this.busy) return;
    this.busy = false;
    this.onChange(false);
  }
}
