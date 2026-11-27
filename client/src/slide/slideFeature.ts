import * as THREE from 'three';
import type { ThirdPersonCamera } from '../camera/thirdPersonCamera';
import type { PlayerController } from '../character/playerController';
import { SLIDE, SLIDE_RIDE } from '../constants';
import type { UiLock } from '../ui/uiLock';
import type { Slide } from '../world/slide/slide';
import { actionBar } from '../ui/actionBar';

export interface SlideFeatureDeps {
  slide: Slide;
  player: PlayerController;
  cam: ThirdPersonCamera;
  ui: UiLock;
  canStart(): boolean;
}

type Phase = 'idle' | 'walk' | 'climb' | 'toSeat' | 'sit' | 'slide' | 'exit';

/** 한 구간을 일정 속도로 걷는 연출 */
interface Leg {
  from: THREE.Vector3;
  to: THREE.Vector3;
  duration: number;
}

const leg = (from: THREE.Vector3, to: THREE.Vector3, speed: number): Leg => ({ from: from.clone(), to: to.clone(), duration: Math.max(0.15, from.distanceTo(to) / speed) });

/**
 * 미끄럼틀: 계단 앞 버튼 → 계단 앞까지 걷기 → 계단 오르기 → 출발점에 앉기 → 곡선을 따라 미끄러지기 → 끝에서 톡 튀어나와 착지.
 * 모든 이동은 연출(scripted) 모드로 하고, 미끄러지는 속도는 기울기에 따라 붙는다.
 */
export class SlideFeature {
  private readonly button: HTMLButtonElement;
  private phase: Phase = 'idle';
  private t = 0;
  private current: Leg | null = null;
  private u = 0;
  private speed = 0;
  private readonly length: number;
  private readonly start: THREE.Vector3;
  private readonly exitFrom = new THREE.Vector3();
  private readonly exitTo = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly tangent = new THREE.Vector3();

  constructor(private readonly d: SlideFeatureDeps) {
    this.length = d.slide.curve.getLength();
    this.start = d.slide.curve.getPointAt(0);

    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'action-btn hidden';
    this.button.textContent = '🛝 미끄럼틀 타기';
    this.button.addEventListener('click', () => this.begin());
    actionBar().append(this.button);
  }

  private near(): boolean {
    const p = this.d.player.position;
    const b = this.d.slide.stairBottom;
    return Math.hypot(p.x - b.x, p.z - b.z) < SLIDE.interactRadius;
  }

  private begin(): void {
    if (this.phase !== 'idle' || !this.d.ui.lock()) return;
    this.button.classList.add('hidden');
    this.d.player.setScripted(true);
    this.go('walk', leg(this.d.player.position, this.d.slide.stairBottom, SLIDE_RIDE.walkSpeed));
  }

  private go(phase: Phase, l: Leg | null = null): void {
    this.phase = phase;
    this.t = 0;
    this.current = l;
  }

  private follow(facing: number): void {
    this.d.cam.setView({ yaw: facing + Math.PI, ...SLIDE_RIDE.camera });
  }

  /** 걷기/오르기 구간 진행. 끝나면 true */
  private stepLeg(dt: number, moving: number): boolean {
    const l = this.current!;
    this.t += dt;
    const k = Math.min(1, this.t / l.duration);
    this.tmp.lerpVectors(l.from, l.to, k);
    const facing = Math.atan2(l.to.x - l.from.x, l.to.z - l.from.z);
    this.d.player.setPose(this.tmp, facing, moving);
    this.follow(facing);
    return k >= 1;
  }

  update(dt: number): void {
    const R = SLIDE_RIDE;
    const s = this.d.slide;
    switch (this.phase) {
      case 'walk':
        if (this.stepLeg(dt, 1)) this.go('climb', leg(s.stairBottom, s.stairTop, R.climbSpeed));
        break;
      case 'climb':
        if (this.stepLeg(dt, 1)) this.go('toSeat', leg(s.stairTop, this.start, R.walkSpeed));
        break;
      case 'toSeat':
        if (this.stepLeg(dt, 1)) {
          this.go('sit');
          this.u = 0;
          this.speed = R.startSpeed;
        }
        break;
      case 'sit':
        this.t += dt;
        this.place();
        if (this.t >= R.sitPause) this.go('slide');
        break;
      case 'slide': {
        // 내려가는 기울기만큼 빨라지고, 마찰로 조금씩 줄어든다
        s.curve.getTangentAt(this.u, this.tangent);
        this.speed = THREE.MathUtils.clamp(this.speed + (-this.tangent.y * R.gravity - R.friction) * dt, R.startSpeed, R.maxSpeed);
        this.u += (this.speed * dt) / this.length;
        if (this.u >= 1) {
          this.u = 1;
          const end = s.curve.getPointAt(1);
          s.curve.getTangentAt(1, this.tangent);
          this.tangent.y = 0;
          this.tangent.normalize();
          this.exitFrom.copy(end);
          this.exitTo.copy(end).addScaledVector(this.tangent, R.exitDistance).setY(0);
          this.go('exit');
        } else {
          this.place();
        }
        break;
      }
      case 'exit': {
        this.t += dt;
        const k = Math.min(1, this.t / R.exitDuration);
        this.tmp.lerpVectors(this.exitFrom, this.exitTo, k);
        this.tmp.y = THREE.MathUtils.lerp(this.exitFrom.y, 0, k) + Math.sin(k * Math.PI) * R.exitHop;
        const facing = Math.atan2(this.tangent.x, this.tangent.z);
        this.d.player.setPose(this.tmp, facing, 0);
        if (k >= 1) this.finish();
        break;
      }
    }

    const show = this.phase === 'idle' && !this.d.ui.isBusy && this.d.canStart() && this.near();
    this.button.classList.toggle('hidden', !show);
  }

  /** 미끄럼판 위 현재 위치에 앉힌다 */
  private place(): void {
    const s = this.d.slide;
    s.curve.getPointAt(this.u, this.tmp);
    s.curve.getTangentAt(this.u, this.tangent);
    this.tmp.y += SLIDE_RIDE.seatHeight;
    const facing = Math.atan2(this.tangent.x, this.tangent.z);
    this.d.player.setPose(this.tmp, facing, 0);
    this.follow(facing);
  }

  private finish(): void {
    this.phase = 'idle';
    this.current = null;
    this.d.player.setScripted(false);
    this.d.cam.resetView(this.d.player.facingAngle + Math.PI);
    this.d.ui.unlock();
  }
}
