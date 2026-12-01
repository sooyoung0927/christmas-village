import { track } from '../net/metrics';
import * as THREE from 'three';
import type { ThirdPersonCamera } from '../camera/thirdPersonCamera';
import type { PlayerController } from '../character/playerController';
import { MAP } from '../constants';
import { openMapModal, type MapZone } from '../ui/mapModal';
import type { UiLock } from '../ui/uiLock';

export type { MapZone };

export interface MapFeatureDeps {
  renderer: THREE.WebGLRenderer;
  /** 항공샷을 찍은 뒤 화면을 원래 시점으로 다시 그린다 (후처리 포함) */
  renderMain(): void;
  scene: THREE.Scene;
  player: PlayerController;
  cam: ThirdPersonCamera;
  ui: UiLock;
  zones: MapZone[];
}

/**
 * 지도: 위에서 내려다본 항공샷을 찍어 모달로 띄우고, 구역 아이콘을 누르면 그곳으로 순간이동.
 * 항공샷은 메인 렌더 직후(afterRender)에 한 프레임만 다른 카메라로 그려 캔버스에서 복사한다.
 */
export class MapFeature {
  private readonly ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, MAP.height * 2);
  private captureRequested = false;

  constructor(private readonly d: MapFeatureDeps) {
    this.ortho.position.set(0, MAP.height, 0);
    this.ortho.up.set(0, 0, -1); // 화면 위쪽 = 북쪽(-Z)
    this.ortho.lookAt(0, 0, 0);
  }

  open(): void {
    if (this.d.ui.isBusy) return;
    this.captureRequested = true;
  }

  /** main 루프에서 renderer.render 바로 다음에 호출 */
  afterRender(): void {
    if (!this.captureRequested) return;
    this.captureRequested = false;
    if (!this.d.ui.lock()) return;
    track('map');
    const image = this.capture();
    const p = this.d.player.position;
    openMapModal({
      image,
      zones: this.d.zones,
      me: { x: p.x, z: p.z },
      radius: MAP.radius,
      onPick: (zone) => {
        this.teleport(zone);
        this.d.ui.unlock();
      },
      onClose: () => this.d.ui.unlock(),
    });
  }

  /** 구역으로 순간이동 (지도·처음 온 사람 안내 카드) */
  teleport(zone: MapZone): void {
    track('teleport');
    this.d.player.teleport(zone.x, zone.z, zone.facing);
    this.d.cam.snap();
    this.d.cam.resetView(zone.facing + Math.PI);
  }

  /** 항공샷을 정사각형 이미지로 (가운데 = 월드 원점, 한 변 = 2·radius) */
  private capture(): HTMLCanvasElement {
    const { renderer, scene } = this.d;
    const canvas = renderer.domElement;
    const w = canvas.width;
    const h = canvas.height;
    const aspect = w / h;
    const R = MAP.radius;
    // 짧은 쪽이 지름 2R을 담도록
    const halfW = aspect >= 1 ? R * aspect : R;
    const halfH = aspect >= 1 ? R : R / aspect;
    this.ortho.left = -halfW;
    this.ortho.right = halfW;
    this.ortho.top = halfH;
    this.ortho.bottom = -halfH;
    this.ortho.updateProjectionMatrix();

    // 높이 올라가면 안개가 온통 덮으므로 잠깐 아주 멀리 민다.
    // (scene.fog = null 로 끄면 모든 재질 셰이더를 다시 컴파일해서 지도를 열 때 몇 초씩 멈췄다)
    const fog = scene.fog instanceof THREE.Fog ? scene.fog : null;
    const near = fog?.near ?? 0;
    const far = fog?.far ?? 0;
    if (fog) {
      fog.near = MAP.noFogDistance;
      fog.far = MAP.noFogDistance * 2;
    }
    // 그림자 지도는 방금 메인 화면에서 그린 걸 그대로 쓴다
    const shadowAuto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.render(scene, this.ortho);
    renderer.shadowMap.autoUpdate = shadowAuto;
    const side = Math.min(w, h);
    const out = document.createElement('canvas');
    out.width = out.height = Math.min(side, 1024);
    out.getContext('2d')!.drawImage(canvas, (w - side) / 2, (h - side) / 2, side, side, 0, 0, out.width, out.height);
    if (fog) {
      fog.near = near;
      fog.far = far;
    }
    // 화면에는 다시 원래 시점
    this.d.renderMain();
    return out;
  }
}
