import * as THREE from 'three';
import type { PlayerController } from '../character/playerController';
import { GUIDE, TREE, WISH_TREE } from '../constants';
import { t } from '../i18n';
import type { MapZone } from '../map/mapFeature';
import { createGuideBanner, openExploreCard, type ExploreItem } from '../ui/guideUi';
import type { UiLock } from '../ui/uiLock';
import { GuidePath } from './guidePath';

type Step = 'wish' | 'done';

export interface GuideFeatureDeps {
  scene: THREE.Scene;
  player: PlayerController;
  ui: UiLock;
  /** 둘러보기 카드에 늘어놓을 곳 (누르면 순간이동) */
  explore: ExploreItem[];
  /** 구역 하나로 데려다 준다 */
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
 * 1) 트리로 가서 소원 걸기: 아래쪽 안내 문구 + 내 발밑에서 트리까지 바닥에 빛나는 꺾쇠 길
 * 2) 소원을 다 걸면: 마을에서 해 볼 것들 카드 (누르면 그곳으로 순간이동)
 * 진행은 이 기기(localStorage). 예전부터 온 사람(저장 값 없음)에게는 띄우지 않는다
 */
export class GuideFeature {
  private step: Step | null = loadStep();
  private readonly banner = createGuideBanner(() => this.finish());
  private path: GuidePath | null = null;
  /** 소원을 건 뒤 카드를 띄울 때까지 남은 시간 (null = 기다리는 중 아님) */
  private exploreIn: number | null = null;
  private readonly goal = new THREE.Vector3();

  constructor(private readonly d: GuideFeatureDeps) {
    if (this.step === 'wish') this.showPath(true);
  }

  /** 온보딩을 처음 마쳤을 때 */
  start(): void {
    if (this.step) return;
    this.step = 'wish';
    saveStep('wish');
    this.showPath(true);
  }

  /** 소원 걸기가 끝났을 때 (연출까지 다 끝난 뒤) */
  wishHung(): void {
    if (this.step !== 'wish') return;
    this.finish();
    this.exploreIn = GUIDE.exploreDelay;
  }

  update(dt: number): void {
    if (this.exploreIn !== null) {
      this.exploreIn -= dt;
      if (this.exploreIn <= 0 && !this.d.ui.isBusy) {
        this.exploreIn = null;
        this.openExplore();
      }
    }
    if (this.step !== 'wish') return;

    if (this.d.ui.isBusy) {
      this.banner.hide();
      this.path?.hide();
      return;
    }
    const p = this.d.player.position;
    const dx = p.x - TREE.position.x;
    const dz = p.z - TREE.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < WISH_TREE.interactRadius) {
      this.banner.show(t('guide.wishNear', { btn: t('btn.wish') }));
      this.path?.hide();
      return;
    }
    // 길 끝: 트리 둘레(소원 걸기 버튼이 뜨는 곳) 조금 안쪽, 내가 있는 쪽
    const r = WISH_TREE.interactRadius - GUIDE.path.endInset;
    this.goal.set(TREE.position.x + (dx / dist) * r, 0, TREE.position.z + (dz / dist) * r);
    this.path?.update(dt, p, this.goal);
    this.banner.show(t('guide.wishGo'));
  }

  private finish(): void {
    this.step = 'done';
    saveStep('done');
    this.showPath(false);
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

  private showPath(on: boolean): void {
    if (on && !this.path) {
      this.path = new GuidePath();
      this.d.scene.add(this.path.object);
    } else if (!on && this.path) {
      this.path.dispose();
      this.path = null;
    }
  }
}
