import * as THREE from 'three';
import type { ThirdPersonCamera } from '../camera/thirdPersonCamera';
import type { PlayerController } from '../character/playerController';
import { GUIDE, TREE, WISH_TREE } from '../constants';
import { t } from '../i18n';
import type { MapZone } from '../map/mapFeature';
import { createGuideBanner, openExploreCard, type ExploreItem } from '../ui/guideUi';
import type { UiLock } from '../ui/uiLock';

type Step = 'wish' | 'done';

export interface GuideFeatureDeps {
  scene: THREE.Scene;
  player: PlayerController;
  cam: ThirdPersonCamera;
  ui: UiLock;
  /** 둘러보기 카드에 늘어놓을 곳 (누르면 순간이동) */
  explore: ExploreItem[];
  /** 누가 있든 구역 하나로 데려다 준다 */
  teleport(zone: MapZone): void;
}

function loadStep(): Step | null {
  try {
    const v = localStorage.getItem(GUIDE.storageKey);
    return v === 'wish' || v === 'done' ? v : null;
  } catch {
    return null;
  }
}

function saveStep(step: Step): void {
  try {
    localStorage.setItem(GUIDE.storageKey, step);
  } catch {
    /* 저장 불가: 이번 접속만 */
  }
}

/**
 * 처음 온 사람 안내.
 * 1) 트리로 가서 소원 걸기: 아래쪽 안내 띠(트리 쪽 화살표) + 트리 둘레 바닥에 빛나는 고리
 * 2) 소원을 다 걸면: 마을에서 해 볼 것들 카드 (누르면 그곳으로 순간이동)
 * 진행은 이 기기(localStorage). 예전부터 온 사람(저장 값 없음)에게는 띄우지 않는다
 */
export class GuideFeature {
  private step: Step | null = loadStep();
  private readonly banner = createGuideBanner(() => this.finish());
  private ring: THREE.Mesh | null = null;
  private ringMat: THREE.MeshBasicMaterial | null = null;
  private time = 0;
  /** 소원을 건 뒤 카드를 띄울 때까지 남은 시간 (null = 기다리는 중 아님) */
  private exploreIn: number | null = null;
  private readonly fwd = new THREE.Vector3();

  constructor(private readonly d: GuideFeatureDeps) {
    if (this.step === 'wish') this.showRing(true);
  }

  /** 온보딩을 처음 마쳤을 때 */
  start(): void {
    if (this.step) return;
    this.step = 'wish';
    saveStep('wish');
    this.showRing(true);
  }

  /** 소원 걸기가 끝났을 때 (연출까지 다 끝난 뒤) */
  wishHung(): void {
    if (this.step !== 'wish') return;
    this.step = 'done';
    saveStep('done');
    this.showRing(false);
    this.banner.hide();
    this.exploreIn = GUIDE.exploreDelay;
  }

  update(dt: number): void {
    this.time += dt;
    if (this.exploreIn !== null) {
      this.exploreIn -= dt;
      if (this.exploreIn <= 0 && !this.d.ui.isBusy) {
        this.exploreIn = null;
        this.openExplore();
      }
    }
    if (this.step !== 'wish') return;

    if (this.ringMat) {
      const R = GUIDE.ring;
      const k = 0.5 + 0.5 * Math.sin(this.time * R.pulseSpeed);
      this.ringMat.opacity = R.opacityMin + (R.opacityMax - R.opacityMin) * k;
    }

    if (this.d.ui.isBusy) {
      this.banner.hide();
      return;
    }
    const p = this.d.player.position;
    const dx = TREE.position.x - p.x;
    const dz = TREE.position.z - p.z;
    const near = Math.hypot(dx, dz) < WISH_TREE.interactRadius;
    if (near) {
      this.banner.show(t('guide.wishNear', { btn: t('btn.wish') }), null);
      return;
    }
    // 화면 기준 방향: 카메라 앞쪽이 화살표 위쪽
    this.d.cam.camera.getWorldDirection(this.fwd);
    this.fwd.y = 0;
    this.fwd.normalize();
    const forward = dx * this.fwd.x + dz * this.fwd.z;
    const right = dx * -this.fwd.z + dz * this.fwd.x;
    this.banner.show(t('guide.wishGo'), Math.atan2(right, forward));
  }

  private finish(): void {
    this.step = 'done';
    saveStep('done');
    this.showRing(false);
    this.banner.hide();
  }

  private openExplore(): void {
    if (!this.d.ui.lock()) {
      this.exploreIn = 1;
      return;
    }
    openExploreCard(this.d.explore, (zone) => {
      this.d.ui.unlock();
      if (zone) this.d.teleport(zone);
    });
  }

  private showRing(on: boolean): void {
    if (on && !this.ring) {
      const R = GUIDE.ring;
      const r = WISH_TREE.interactRadius;
      this.ringMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(R.color).multiplyScalar(R.glow),
        transparent: true,
        opacity: R.opacityMax,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      this.ring = new THREE.Mesh(new THREE.RingGeometry(r - R.width / 2, r + R.width / 2, R.segments), this.ringMat);
      this.ring.rotation.x = -Math.PI / 2;
      this.ring.position.set(TREE.position.x, R.y, TREE.position.z);
      this.ring.renderOrder = 2;
      this.d.scene.add(this.ring);
    } else if (!on && this.ring) {
      this.d.scene.remove(this.ring);
      this.ring.geometry.dispose();
      this.ringMat?.dispose();
      this.ring = null;
      this.ringMat = null;
    }
  }
}
