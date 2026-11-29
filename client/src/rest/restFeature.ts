import { t } from '../i18n';
import { track } from '../net/metrics';
import * as THREE from 'three';
import type { ThirdPersonCamera } from '../camera/thirdPersonCamera';
import type { NameTag } from '../character/nameTag';
import type { PlayerController } from '../character/playerController';
import { BENCHES, REST } from '../constants';
import { createActionButton } from '../ui/actionBar';
import { openRestOverlay } from '../ui/campfireUi';
import type { UiLock } from '../ui/uiLock';
import type { BenchSpot } from '../world/campfire';

export interface RestFeatureDeps {
  spots: BenchSpot[];
  player: PlayerController;
  nameTag: NameTag;
  cam: ThirdPersonCamera;
  ui: UiLock;
  canStart(): boolean;
}

const LABEL = { fire: t('btn.restFire'), tree: t('btn.restTree') } as const;
const CAPTION = { fire: '🔥 타닥타닥… 불멍 중', tree: '🎄 반짝반짝… 트리멍 중' } as const;

/**
 * 벤치에 앉아 멍 때리기: 벤치 앞 버튼 → 자리로 걸어가 앉음 → 등 뒤에서 대상(불/트리)을 보는 느린 카메라.
 * 화면엔 작은 안내와 "일어나기"만 남긴다.
 */
export class RestFeature {
  private readonly button: HTMLButtonElement;
  private spot: BenchSpot | null = null;
  private sitting = false;
  private t = 0;
  private readonly from = new THREE.Vector3();
  private readonly seat = new THREE.Vector3();
  private readonly focus = new THREE.Vector3();
  private closeOverlay: (() => void) | null = null;

  constructor(private readonly d: RestFeatureDeps) {
    this.button = createActionButton('', () => this.sit());
  }

  private nearest(): BenchSpot | null {
    const p = this.d.player.position;
    let best: BenchSpot | null = null;
    let bestD: number = BENCHES.interactRadius;
    for (const s of this.d.spots) {
      const dist = Math.hypot(p.x - s.seat.x, p.z - s.seat.z);
      if (dist < bestD) {
        best = s;
        bestD = dist;
      }
    }
    return best;
  }

  private sit(): void {
    const spot = this.nearest();
    if (!spot || !this.d.ui.lock()) return;
    track('rest');
    this.spot = spot;
    this.sitting = true;
    this.t = 0;
    this.button.classList.add('hidden');
    this.from.copy(this.d.player.position);
    // 좌판 위 (눈사람 몸이 좌판에 살짝 파묻히도록)
    this.seat.copy(spot.seat).setY(BENCHES.seatHeight - 0.2);
    this.d.player.setScripted(true);
    this.d.nameTag.sprite.visible = false;

    // 대상을 바라보며, 카메라는 앉은 사람 등 뒤에서 대상 쪽으로
    this.focus.copy(spot.target).setY(REST.focusHeight[spot.kind]);
    this.d.cam.setFocusTarget(this.focus);
    this.applyView(0);

    this.closeOverlay = openRestOverlay(CAPTION[spot.kind], () => this.standUp());
  }

  /** 대상에서 앉은 자리 너머 backOffset만큼 뒤에 카메라 */
  private applyView(sway: number): void {
    const s = this.spot!;
    const dist = Math.hypot(s.seat.x - s.target.x, s.seat.z - s.target.z) + REST.backOffset[s.kind];
    this.d.cam.setView({ yaw: s.facing + Math.PI + REST.sideOffset[s.kind] + sway, pitch: REST.pitch[s.kind], distance: dist, focusHeight: 0 });
  }

  private standUp(): void {
    if (!this.sitting) return;
    this.sitting = false;
    this.closeOverlay?.();
    this.closeOverlay = null;
    this.d.cam.setFocusTarget(null);
    this.d.player.setScripted(false);
    // 벤치 앞으로 한 걸음 나와 선다
    const s = this.spot!;
    this.d.player.teleport(s.seat.x + Math.sin(s.facing) * 0.9, s.seat.z + Math.cos(s.facing) * 0.9, s.facing);
    this.d.nameTag.sprite.visible = true;
    this.d.cam.resetView(s.facing + Math.PI);
    this.spot = null;
    this.d.ui.unlock();
  }

  update(dt: number): void {
    if (this.sitting && this.spot) {
      this.t += dt;
      const k = Math.min(1, this.t / REST.sitDuration);
      const e = k * k * (3 - 2 * k);
      const p = this.from.clone().lerp(this.seat, e);
      this.d.player.setPose(p, this.spot.facing, k < 1 ? 1 : 0);
      if (k >= 1) this.applyView(Math.sin(this.t * REST.swaySpeed) * REST.swayAmount);
      return;
    }
    const near = !this.d.ui.isBusy && this.d.canStart() ? this.nearest() : null;
    this.button.classList.toggle('hidden', !near);
    if (near) this.button.textContent = LABEL[near.kind];
  }
}
