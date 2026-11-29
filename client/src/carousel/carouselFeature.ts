import { t } from '../i18n';
import { track } from '../net/metrics';
import * as THREE from 'three';
import type { ThirdPersonCamera } from '../camera/thirdPersonCamera';
import type { PlayerController } from '../character/playerController';
import { CAROUSEL } from '../constants';
import { actionBar } from '../ui/actionBar';
import { showToast } from '../ui/toast';
import type { UiLock } from '../ui/uiLock';
import type { Carousel } from '../world/carousel/carousel';

export interface CarouselFeatureDeps {
  carousel: Carousel;
  player: PlayerController;
  cam: ThirdPersonCamera;
  ui: UiLock;
  canStart(): boolean;
  /** 다른 사람들이 올라타는 중이거나 타고 있는 자리 */
  claims(): { id: string; s: number }[];
  /** 광장에서의 내 id (오프라인이면 '') — 같은 자리를 동시에 고르면 id가 작은 쪽이 갖는다 */
  myId(): string;
}

const FULL_MESSAGE = '회전목마 자리가 모두 찼어요. 잠시 뒤에 다시 타 주세요';

type Phase = 'idle' | 'board' | 'ride' | 'exit';

/**
 * 회전목마: 타는 곳에서 버튼 → 빈 말·썰매 자리로 폴짝 → 원하는 만큼 빙글빙글 → "내리기"로 타는 곳에 폴짝.
 * 회전목마는 멈추지 않으므로 타고 내릴 때는 움직이는 자리를 따라 붙는다.
 * 카메라는 회전목마와 같이 돌아서 탄 사람 기준 시점이 그대로 유지된다.
 */
export class CarouselFeature {
  private readonly button: HTMLButtonElement;
  private readonly exitButton: HTMLButtonElement;
  private readonly viewButton: HTMLButtonElement;
  private firstPerson = localStorage.getItem(CAROUSEL.viewStorageKey) === 'first';
  private phase: Phase = 'idle';
  private t = 0;
  private seat = 0;
  private lastAngle = 0;
  private readonly from = new THREE.Vector3();
  private readonly pos = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();

  constructor(private readonly d: CarouselFeatureDeps) {
    const mk = (text: string, onClick: () => void) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'action-btn hidden';
      b.textContent = text;
      b.addEventListener('click', onClick);
      return b;
    };
    this.button = mk(t('btn.carouselRide'), () => this.begin());
    this.exitButton = mk(t('btn.carouselExit'), () => this.getOff());
    this.viewButton = mk('', () => {
      this.firstPerson = !this.firstPerson;
      localStorage.setItem(CAROUSEL.viewStorageKey, this.firstPerson ? 'first' : 'third');
      this.applyView();
    });
    actionBar().append(this.button, this.viewButton, this.exitButton);
  }

  /** 광장에 보내는 내 회전목마 상태 */
  get merryState(): { s: number; on: boolean } | undefined {
    if (this.phase === 'board') return { s: this.seat, on: false };
    if (this.phase === 'ride') return { s: this.seat, on: true };
    return undefined;
  }

  /** 오르골 소리 크기용: 타는 중이면 1, 판 가장자리에서 멀어질수록 0으로 */
  get closeness(): number {
    if (this.phase === 'board' || this.phase === 'ride') return 1;
    const p = this.d.player.position;
    const c = this.d.carousel.center;
    const dist = Math.max(0, Math.hypot(p.x - c.x, p.z - c.z) - CAROUSEL.platform.radius);
    return Math.max(0, 1 - dist / CAROUSEL.music.range);
  }

  private near(): boolean {
    const p = this.d.player.position;
    const e = this.d.carousel.entrance;
    return Math.hypot(p.x - e.x, p.z - e.z) < CAROUSEL.interactRadius;
  }

  /** 아무도 안 쓰는 자리 중 지금 내 위치에서 가장 가까운 자리 (다 찼으면 -1) */
  private pickSeat(): number {
    const taken = new Set(this.d.claims().map((c) => c.s));
    const me = this.d.player.position;
    let best = -1;
    let bestD = Infinity;
    for (let s = 0; s < this.d.carousel.seatCount; s++) {
      if (taken.has(s)) continue;
      this.d.carousel.seat(s, this.tmp);
      const dd = this.tmp.distanceToSquared(me);
      if (dd < bestD) {
        bestD = dd;
        best = s;
      }
    }
    return best;
  }

  /** 다른 사람이 같은 자리를 먼저(작은 id) 골랐으면 다른 자리로. 빈 자리가 없어 내려야 하면 true */
  private resolveConflict(): boolean {
    const me = this.d.myId();
    if (!me || !this.d.claims().some((c) => c.s === this.seat && c.id < me)) return false;
    const next = this.pickSeat();
    if (next >= 0) {
      this.seat = next;
      return false;
    }
    showToast(FULL_MESSAGE);
    return true;
  }

  private begin(): void {
    if (this.phase !== 'idle' || !this.d.ui.lock()) return;
    this.seat = this.pickSeat();
    if (this.seat < 0) {
      showToast(FULL_MESSAGE);
      this.d.ui.unlock();
      return;
    }
    this.button.classList.add('hidden');
    this.d.player.setScripted(true);
    this.from.copy(this.d.player.position);
    this.go('board');
  }

  private getOff(): void {
    if (this.phase !== 'ride') return;
    this.from.copy(this.d.player.position);
    this.go('exit');
    this.applyView(); // 내리기 전에 3인칭으로
  }

  private go(phase: Phase): void {
    this.phase = phase;
    this.t = 0;
  }

  /** 지금 시점(1인칭/3인칭)으로 카메라를 맞춘다 (타는 중일 때만) */
  private applyView(): void {
    const R = CAROUSEL;
    const riding = this.phase === 'ride';
    const fp = riding && this.firstPerson;
    this.d.cam.setFirstPerson(fp ? R.eyeHeight : null);
    this.d.carousel.setRiderSeat(fp ? this.seat : null);
    if (riding) {
      const facing = this.d.carousel.seat(this.seat, this.pos);
      const c = this.d.carousel.center;
      // 3인칭: 회전목마 바깥에서 나를 보는 자리 / 1인칭: 돌아가는 방향(앞)을 본다
      const yaw = fp ? facing + Math.PI : Math.atan2(this.pos.x - c.x, this.pos.z - c.z);
      this.d.cam.setView({ yaw, ...R.camera, ...(fp ? { pitch: R.firstPersonPitch } : {}) });
    }
    this.viewButton.textContent = this.firstPerson ? t('btn.view3rd') : t('btn.view1st');
    this.viewButton.classList.toggle('hidden', !riding);
    this.exitButton.classList.toggle('hidden', !riding);
  }

  /** from → to 로 폴짝 (to는 움직여도 된다) */
  private hop(to: THREE.Vector3, k: number, facing: number): void {
    this.tmp.lerpVectors(this.from, to, k);
    this.tmp.y += Math.sin(k * Math.PI) * CAROUSEL.hopHeight;
    this.d.player.setPose(this.tmp, facing, 0);
  }

  update(dt: number): void {
    const car = this.d.carousel;
    switch (this.phase) {
      case 'board': {
        this.t += dt;
        if (this.resolveConflict()) {
          this.finish();
          break;
        }
        const k = Math.min(1, this.t / CAROUSEL.hopDuration);
        const facing = car.seat(this.seat, this.pos);
        this.hop(this.pos, k, facing);
        if (k >= 1) {
          this.lastAngle = car.angle;
          this.go('ride');
          track('carousel');
          this.applyView();
          showToast('빙글빙글~ 내리고 싶을 때 "내리기"를 눌러요 · 드래그로 둘러보기');
        }
        break;
      }
      case 'ride': {
        // 동시에 같은 자리를 골랐다면 작은 id가 갖고, 나는 빈 자리로 옮긴다 (없으면 내린다)
        if (this.resolveConflict()) {
          this.getOff();
          break;
        }
        const facing = car.seat(this.seat, this.pos);
        this.d.player.setPose(this.pos, facing, 0);
        const a = car.angle;
        this.d.cam.turn(Math.atan2(Math.sin(a - this.lastAngle), Math.cos(a - this.lastAngle)));
        this.lastAngle = a;
        break;
      }
      case 'exit': {
        this.t += dt;
        const k = Math.min(1, this.t / CAROUSEL.hopDuration);
        const away = car.facingCarousel + Math.PI;
        this.hop(car.entrance, k, away);
        if (k >= 1) this.finish();
        break;
      }
    }
    const show = this.phase === 'idle' && !this.d.ui.isBusy && this.d.canStart() && this.near();
    this.button.classList.toggle('hidden', !show);
  }

  private finish(): void {
    this.phase = 'idle';
    this.applyView();
    this.d.player.setScripted(false);
    // 내린 뒤엔 광장 쪽에서 회전목마를 바라보는 시점 (눈사람 뒤로 가면 회전목마 지붕 아래에 박힌다)
    this.d.cam.resetView(this.d.carousel.facingCarousel + Math.PI);
    this.d.ui.unlock();
  }
}
