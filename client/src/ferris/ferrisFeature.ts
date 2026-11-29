import { t } from '../i18n';
import { track } from '../net/metrics';
import * as THREE from 'three';
import type { ThirdPersonCamera } from '../camera/thirdPersonCamera';
import type { PlayerController } from '../character/playerController';
import { FERRIS, FERRIS_RIDE } from '../constants';
import { actionBar } from '../ui/actionBar';
import { showToast } from '../ui/toast';
import type { UiLock } from '../ui/uiLock';
import type { FerrisWheel } from '../world/ferrisWheel/ferrisWheel';

export interface FerrisFeatureDeps {
  wheel: FerrisWheel;
  player: PlayerController;
  cam: ThirdPersonCamera;
  ui: UiLock;
  canStart(): boolean;
  /** 다른 사람들이 예약했거나 타고 있는 곤돌라 */
  claims(): { id: string; g: number }[];
  /** 광장에서의 내 id (오프라인이면 '') — 같은 곤돌라를 동시에 고르면 id가 작은 쪽이 갖는다 */
  myId(): string;
}

const FULL_MESSAGE = '곤돌라가 모두 찼어요. 잠시 기다렸다가 다시 타 주세요';

type Phase = 'idle' | 'walk' | 'wait' | 'board' | 'ride' | 'exit';

/**
 * 대관람차: 승강장 버튼 → 기다리는 곳까지 걷기 → 곤돌라가 내려오면 뛰어 타기 → 한 바퀴 → 맨 아래에서 내리기.
 * 곤돌라는 멈추지 않고 천천히 돌기 때문에 타고 내릴 때는 움직이는 바닥을 따라 붙는다.
 */
export class FerrisFeature {
  private readonly button: HTMLButtonElement;
  /** 타는 동안 1인칭 ↔ 3인칭 */
  private readonly viewButton: HTMLButtonElement;
  private firstPerson = localStorage.getItem(FERRIS_RIDE.viewStorageKey) !== 'third';
  private phase: Phase = 'idle';
  private t = 0;
  private duration = 0;
  private gondola = 0;
  private boardedAt = 0;
  private readonly from = new THREE.Vector3();
  private readonly seat = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();

  constructor(private readonly d: FerrisFeatureDeps) {
    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'action-btn hidden';
    this.button.textContent = t('btn.ferris');
    this.button.addEventListener('click', () => this.begin());
    this.viewButton = document.createElement('button');
    this.viewButton.type = 'button';
    this.viewButton.className = 'action-btn hidden';
    this.viewButton.addEventListener('click', () => {
      this.firstPerson = !this.firstPerson;
      localStorage.setItem(FERRIS_RIDE.viewStorageKey, this.firstPerson ? 'first' : 'third');
      this.applyView();
    });
    actionBar().append(this.button, this.viewButton);
  }

  /** 지금 고른 시점으로 카메라·내 눈사람 보이기를 맞춘다 (타는 중일 때만) */
  private applyView(): void {
    const R = FERRIS_RIDE;
    const w = this.d.wheel;
    const fp = this.phase === 'ride' && this.firstPerson;
    this.d.cam.setFirstPerson(fp ? R.eyeHeight : null);
    w.setRiderView(fp ? this.gondola : null);
    if (this.phase === 'ride') this.d.cam.setView({ yaw: w.facingPlaza + Math.PI, ...R.camera, ...(fp ? { pitch: R.firstPersonPitch } : {}) });
    this.viewButton.textContent = this.firstPerson ? t('btn.view3rd') : t('btn.view1st');
    this.viewButton.classList.toggle('hidden', this.phase !== 'ride');
  }

  private near(): boolean {
    const p = this.d.player.position;
    const w = this.d.wheel.waitSpot;
    return Math.hypot(p.x - w.x, p.z - w.z) < FERRIS.interactRadius;
  }

  /** 걸어가서 탈 수 있는 곤돌라 중 가장 먼저 내려오는, 아무도 예약하지 않은 곤돌라 (다 찼으면 -1) */
  private pickGondola(walkTime: number): number {
    const R = FERRIS_RIDE;
    const w = this.d.wheel;
    const taken = new Set(this.d.claims().map((c) => c.g));
    let best = -1;
    let bestWait = Infinity;
    for (let i = 0; i < w.gondolaCount; i++) {
      if (taken.has(i)) continue;
      let s = w.secondsToBottom(i);
      if (s < walkTime + R.hopDuration + R.boardMargin) s += FERRIS.period;
      if (s < bestWait) {
        bestWait = s;
        best = i;
      }
    }
    return best;
  }

  /** 기다리는 동안 다른 사람이 같은 곤돌라를 먼저(작은 id) 골랐으면 다른 곤돌라로. 빈 곤돌라가 없어 그만뒀으면 true */
  private resolveConflict(walkTimeLeft: number): boolean {
    const me = this.d.myId();
    if (!me || !this.d.claims().some((c) => c.g === this.gondola && c.id < me)) return false;
    // 새 곤돌라는 기다리는 자리도 달라서 다시 걸어간다 (승강장 안이라 1초 안쪽)
    const next = this.pickGondola(walkTimeLeft + FERRIS_RIDE.slotWalkTime);
    if (next >= 0) {
      this.gondola = next;
      const p = this.d.player.position;
      this.from.copy(p);
      this.duration = Math.max(0.15, p.distanceTo(this.d.wheel.waitSlot(next)) / FERRIS_RIDE.walkSpeed);
      this.go('walk');
      return false;
    }
    this.cancelFull(); // 기다리는 사이 다른 사람들이 다 채웠다
    return true;
  }

  private cancelFull(): void {
    showToast(FULL_MESSAGE);
    this.finish();
  }

  /** 광장에 보내는 내 대관람차 상태 */
  get rideState(): { g: number; on: boolean } | undefined {
    if (this.phase === 'idle' || this.phase === 'exit') return undefined;
    return { g: this.gondola, on: this.phase === 'ride' };
  }

  private begin(): void {
    if (this.phase !== 'idle' || !this.d.ui.lock()) return;
    this.button.classList.add('hidden');
    const p = this.d.player.position;
    this.from.copy(p);
    // 자리는 곤돌라마다 다르지만 모두 승강장 안이라 걷는 시간은 가운데까지로 어림한다 (+1m 여유)
    this.duration = Math.max(0.15, (p.distanceTo(this.d.wheel.waitSpot) + 1) / FERRIS_RIDE.walkSpeed);
    this.gondola = this.pickGondola(this.duration);
    if (this.gondola < 0) {
      showToast(FULL_MESSAGE);
      this.d.ui.unlock();
      return;
    }
    this.d.player.setScripted(true);
    this.go('walk');
  }

  private go(phase: Phase): void {
    this.phase = phase;
    this.t = 0;
  }

  private seatPoint(out: THREE.Vector3): THREE.Vector3 {
    this.d.wheel.floorPoint(this.gondola, out);
    out.y += FERRIS_RIDE.seatHeight;
    return out;
  }

  /** from → to 로 폴짝 (to는 움직여도 된다) */
  private hop(to: THREE.Vector3, k: number, facing: number): void {
    this.tmp.lerpVectors(this.from, to, k);
    this.tmp.y += Math.sin(k * Math.PI) * FERRIS_RIDE.hopHeight;
    this.d.player.setPose(this.tmp, facing, 0);
  }

  update(dt: number): void {
    const R = FERRIS_RIDE;
    const w = this.d.wheel;
    switch (this.phase) {
      case 'walk': {
        this.t += dt;
        if (this.resolveConflict(Math.max(0, this.duration - this.t))) break;
        const k = Math.min(1, this.t / this.duration);
        // 곤돌라마다 기다리는 자리가 달라서 여럿이 기다려도 겹치지 않는다 (도중에 곤돌라가 바뀌면 자리도 따라 바뀜)
        const to = w.waitSlot(this.gondola);
        this.tmp.lerpVectors(this.from, to, k);
        const facing = k < 1 ? Math.atan2(to.x - this.from.x, to.z - this.from.z) : w.facingWheel;
        this.d.player.setPose(this.tmp, facing, k < 1 ? 1 : 0);
        this.d.cam.setView({ yaw: w.facingWheel + Math.PI, ...R.camera, pitch: 0.3, distance: 10 });
        if (k >= 1) {
          this.d.player.setPose(to, w.facingWheel, 0);
          if (w.secondsToBottom(this.gondola) > R.hopDuration + 1) showToast('곤돌라가 내려오고 있어요');
          this.go('wait');
        }
        break;
      }
      case 'wait': {
        if (this.resolveConflict(0)) break;
        const s = w.secondsToBottom(this.gondola);
        if (s <= R.hopDuration || s > FERRIS.period - 0.2) {
          this.from.copy(this.d.player.position);
          this.go('board');
        }
        break;
      }
      case 'board': {
        this.t += dt;
        const k = Math.min(1, this.t / R.hopDuration);
        this.hop(this.seatPoint(this.seat), k, w.facingWheel);
        if (k >= 1) {
          showToast('한 바퀴 도는 동안 마을을 구경해요 · 드래그로 둘러보기');
          this.boardedAt = Date.now();
          this.go('ride');
          track('ferris');
          this.applyView();
        }
        break;
      }
      case 'ride': {
        this.t += dt;
        this.d.player.setPose(this.seatPoint(this.seat), w.facingPlaza, 0);
        // 반 바퀴 넘게 지나고 곤돌라가 다시 맨 아래에 오면 내린다.
        // (바퀴는 실제 시계로 돌기 때문에 프레임이 느려도, 탭을 숨겼다 와도 맨 아래에서만 내린다)
        if (Date.now() - this.boardedAt > (FERRIS.period / 2) * 1000 && w.secondsToBottom(this.gondola) <= R.hopDuration) {
          this.from.copy(this.seat);
          this.go('exit');
          this.applyView(); // 내리기 전에 3인칭으로 돌아온다
        }
        break;
      }
      case 'exit': {
        this.t += dt;
        const k = Math.min(1, this.t / R.hopDuration);
        // 기다리는 줄(왼쪽) 반대편으로 내린다
        this.hop(w.exitSlot(this.gondola), k, w.facingPlaza);
        if (k >= 1) this.finish();
        break;
      }
    }

    const show = this.phase === 'idle' && !this.d.ui.isBusy && this.d.canStart() && this.near();
    this.button.classList.toggle('hidden', !show);
  }

  private finish(): void {
    this.phase = 'idle';
    this.d.wheel.setRiderView(null);
    this.d.player.setScripted(false);
    this.d.cam.resetView(this.d.player.facingAngle + Math.PI);
    this.d.ui.unlock();
  }
}
