import { type Key, t } from '../i18n';
import { track } from '../net/metrics';
import type * as THREE from 'three';
import type { ThirdPersonCamera } from '../camera/thirdPersonCamera';
import type { PlayerController } from '../character/playerController';
import type { Snowman } from '../character/snowman';
import { sfxOutput } from '../audio/sfx';
import { playNote } from '../audio/synth';
import { ONBOARDING_CAMERA, TOAST, VENDING } from '../constants';
import { actionBar } from '../ui/actionBar';
import { showToast } from '../ui/toast';
import type { UiLock } from '../ui/uiLock';
import { openVendingCard, type Drink } from '../ui/vendingUi';
import type { VendingMachine } from '../world/vendingMachine';

export interface VendingFeatureDeps {
  machine: VendingMachine;
  player: PlayerController;
  snowman: Snowman;
  cam: ThirdPersonCamera;
  ui: UiLock;
  canStart(): boolean;
  /** 같은 광장 사람들 발 위치 (자판기 앞 빈자리를 고르려고) */
  others(): THREE.Vector3[];
}

type Phase = 'idle' | 'choose' | 'dispense' | 'drink' | 'glow';

/** 컵 떨어지는 "덜컥" + "띵동" (효과음, 배경음악과 따로) */
function dispenseSound(): void {
  const a = sfxOutput();
  if (!a) return;
  const { ctx, out } = a;
  const t = ctx.currentTime;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(0.5, t + 0.01);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
  env.connect(out);
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(140, t);
  osc.frequency.exponentialRampToValueAtTime(55, t + 0.2);
  osc.connect(env);
  osc.start(t);
  osc.stop(t + 0.3);
  osc.onended = () => env.disconnect();
  playNote(ctx, out, 'bell', 76, t + 0.45, 0.2, 0.18);
  playNote(ctx, out, 'bell', 72, t + 0.68, 0.3, 0.18);
}

/**
 * 따뜻한 음료 자판기: 앞에서 버튼 → 음료 고르기 → 컵이 나오고 → 돌아서서 홀짝 →
 * 볼이 발그레·미소(warm 포즈, 걸어 다녀도 한동안 유지) + "따뜻해졌어요" 안내. 저장하는 건 없다.
 * drink·warm은 포즈라서 같은 광장 사람들에게도 보인다.
 */
export class VendingFeature {
  private readonly button: HTMLButtonElement;
  private phase: Phase = 'idle';
  private t = 0;
  private drink: Drink | null = null;
  /** warm 포즈가 남은 시간 (0이면 끝) */
  private warmLeft = 0;
  /** 이번에 선 자리 */
  private spot: THREE.Vector3 | null = null;

  constructor(private readonly d: VendingFeatureDeps) {
    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'action-btn hidden';
    this.button.textContent = t('btn.vending');
    this.button.addEventListener('click', () => this.begin());
    actionBar().append(this.button);
  }

  private near(): boolean {
    const p = this.d.player.position;
    const f = this.d.machine.frontCenter;
    return Math.hypot(p.x - f.x, p.z - f.z) < VENDING.interactRadius;
  }

  private begin(): void {
    if (this.phase !== 'idle' || !this.d.ui.lock()) return;
    const m = this.d.machine;
    this.button.classList.add('hidden');
    this.d.player.setScripted(true);
    this.spot = this.freeSpot();
    this.d.player.teleport(this.spot.x, this.spot.z, m.facingMachine);
    this.d.cam.resetView(m.facingMachine + Math.PI);
    this.phase = 'choose';
    openVendingCard({
      onPick: (drink) => {
        this.drink = drink;
        this.phase = 'dispense';
        this.t = 0;
        m.showCup(true);
        dispenseSound();
        track('vending');
      },
      onClose: () => this.finish(),
    });
  }

  /** 자판기 앞자리 중 다른 사람이 없는 가장 가운데 자리 (다 찼으면 가운데) — 여럿이 마셔도 겹치지 않게 */
  private freeSpot(): THREE.Vector3 {
    const spots = this.d.machine.standSpots;
    const others = this.d.others();
    const r = VENDING.slotTakenRadius;
    return spots.find((s) => others.every((o) => Math.hypot(o.x - s.x, o.z - s.z) > r)) ?? spots[0];
  }

  /** 정면에서 얼굴이 보이게 (볼 발그레·미소를 보여 주려고) */
  private faceView(): void {
    const C = ONBOARDING_CAMERA;
    const h = this.d.snowman.height;
    this.d.cam.setView({ yaw: this.d.player.facingAngle, pitch: C.pitch, distance: C.distanceBase + h * C.distancePerHeight * 0.8, focusHeight: h * 0.62 });
  }

  update(dt: number): void {
    const m = this.d.machine;
    switch (this.phase) {
      case 'dispense':
        this.t += dt;
        if (this.t >= VENDING.dispenseTime) {
          // 컵을 꺼내 들고 광장 쪽으로 돌아서서 마신다
          m.showCup(false);
          const s = this.spot ?? m.standSpots[0];
          this.d.player.teleport(s.x, s.z, m.facingMachine + Math.PI);
          this.d.snowman.setPose('drink');
          this.faceView();
          this.phase = 'drink';
          this.t = 0;
        }
        break;
      case 'drink':
        this.t += dt;
        if (this.t >= VENDING.drinkTime) {
          this.d.snowman.setPose('warm');
          this.warmLeft = VENDING.warmTime;
          showToast((this.drink ? t(`drink.${this.drink.id}.msg` as Key) : t('vend.warm')), TOAST.longDuration);
          this.phase = 'glow';
          this.t = 0;
        }
        break;
      case 'glow':
        // 볼이 발그레해지고 미소가 생기는 걸 정면에서 잠깐 보여 준 뒤,
        // 자판기에 가리지 않게 광장 쪽(자판기 반대편)에서 바라보는 시점으로 끝낸다
        this.t += dt;
        if (this.t >= VENDING.glowTime) this.finish(m.facingMachine + Math.PI);
        break;
    }

    // 따뜻함은 걸어 다녀도 한동안 남았다가 사라진다 (그 사이 다른 포즈를 하면 그걸로 끝)
    if (this.warmLeft > 0) {
      this.warmLeft -= dt;
      if (this.d.snowman.currentPose !== 'warm') this.warmLeft = 0;
      else if (this.warmLeft <= 0) this.d.snowman.setPose(null);
    }

    const show = this.phase === 'idle' && !this.d.ui.isBusy && this.d.canStart() && this.near();
    this.button.classList.toggle('hidden', !show);
  }

  /** cameraYaw: 끝난 뒤 카메라 방향 (기본은 눈사람 뒤) */
  private finish(cameraYaw = this.d.player.facingAngle + Math.PI): void {
    this.phase = 'idle';
    this.d.machine.showCup(false);
    this.d.player.setScripted(false);
    this.d.cam.resetView(cameraYaw);
    this.d.ui.unlock();
  }
}
