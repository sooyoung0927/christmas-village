import * as THREE from 'three';
import { WISH_Y_MAX, WISH_Y_MIN, type Wish } from '../../../shared/wish';
import type { ThirdPersonCamera } from '../camera/thirdPersonCamera';
import { MEMO, TREE, WISH_PLACE } from '../constants';
import { createMemoTexture } from './memoTexture';
import { createPickCones, pickOnTree, placementOnSurface } from './treeSurface';
import type { WishMemos } from './wishMemos';

/**
 * 소원 걸 곳 고르기: 트리를 비추는 시점에서 반투명 미리보기 메모를 누른/끈 곳으로 옮긴다.
 * 다른 메모와 너무 가까우면 미리보기가 붉어지고 blocked가 된다.
 */
export class WishPlacer {
  angle = 0;
  y: number = WISH_PLACE.startY;
  blocked = false;

  private readonly group = new THREE.Group();
  private readonly paper: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private readonly frame: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly texture: THREE.CanvasTexture;
  private readonly cones = createPickCones();
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private viewYaw = 0;
  private time = 0;
  private dragging = false;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly memos: WishMemos,
    private readonly cam: ThirdPersonCamera,
    private readonly canvas: HTMLElement,
    preview: Pick<Wish, 'nickname' | 'content' | 'color' | 'isPrivate'>,
    startAngle: number,
    private readonly onChange: (blocked: boolean) => void,
  ) {
    this.texture = createMemoTexture({ id: 0, angle: 0, height: 'mid', y: null, mine: true, createdAt: Date.now(), edited: false, ...preview });
    const mat = new THREE.MeshStandardMaterial({
      map: this.texture,
      emissiveMap: this.texture,
      emissive: 0xffffff,
      emissiveIntensity: MEMO.glow,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: WISH_PLACE.previewOpacity,
      depthWrite: false,
    });
    this.paper = new THREE.Mesh(new THREE.PlaneGeometry(MEMO.width, MEMO.height), mat);
    // 잘 보이도록 뒤에 깜빡이는 테두리
    const m = WISH_PLACE.frameMargin;
    this.frame = new THREE.Mesh(
      new THREE.PlaneGeometry(MEMO.width + m * 2, MEMO.height + m * 2),
      new THREE.MeshBasicMaterial({ color: WISH_PLACE.frameColor, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.frame.position.z = -0.01;
    this.group.add(this.frame, this.paper);
    scene.add(this.group);

    this.angle = startAngle;
    this.findFreeSpot();
    this.viewYaw = this.angle;
    this.cam.setFocusTarget(new THREE.Vector3(TREE.position.x, 0, TREE.position.z));
    this.cam.setOcclusionEnabled(false);
    this.apply();

    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
  }

  /** 시작 자리가 차 있으면 가까운 빈자리를 찾는다 (같은 높이 좌우 → 위아래 순) */
  private findFreeSpot(): void {
    const P = WISH_PLACE;
    const baseA = this.angle;
    const baseY = this.y;
    for (let ring = 0; ring < 12; ring++) {
      for (const dy of [0, P.searchYStep, -P.searchYStep, 2 * P.searchYStep]) {
        for (const sign of ring === 0 ? [1] : [1, -1]) {
          const a = baseA + sign * ring * P.searchAngleStep;
          const y = THREE.MathUtils.clamp(baseY + dy, WISH_Y_MIN, WISH_Y_MAX);
          if (!this.memos.isCrowded(placementOnSurface(a, y).position, P.minGap)) {
            this.angle = a;
            this.y = y;
            return;
          }
        }
      }
    }
  }

  /** ◀ ▶: 트리를 돌려 보며 미리보기도 같은 만큼 옮긴다 */
  turn(dir: -1 | 1): void {
    this.viewYaw += dir * WISH_PLACE.rotateStep;
    this.angle += dir * WISH_PLACE.rotateStep;
    this.apply();
  }

  private moveTo(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.cam.camera);
    const hit = pickOnTree(this.raycaster, this.cones);
    if (!hit) return;
    this.angle = hit.angle;
    this.y = hit.y;
    this.apply(false);
  }

  /** 미리보기 위치·색, 카메라 갱신 */
  private apply(moveCamera = true): void {
    const P = WISH_PLACE;
    const { position, outward, tilt } = placementOnSurface(this.angle, this.y);
    this.group.position.copy(position);
    this.group.lookAt(position.clone().add(outward));
    this.group.rotateX(-tilt);

    const blocked = this.memos.isCrowded(position, P.minGap);
    if (blocked !== this.blocked) {
      this.blocked = blocked;
      this.paper.material.color.set(blocked ? P.blockedColor : 0xffffff);
      this.frame.material.color.set(blocked ? P.frameBlockedColor : P.frameColor);
      this.onChange(blocked);
    }
    // 끌어서 옮길 때는 시점이 흔들리지 않게 높이만 따라간다
    this.cam.setView({
      yaw: moveCamera ? this.viewYaw : this.cam.yaw,
      ...P.camera,
      focusHeight: THREE.MathUtils.clamp(this.y, P.focusMin, P.focusMax),
    });
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (!e.isPrimary) return;
    this.dragging = true;
    this.moveTo(e.clientX, e.clientY);
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (this.dragging && e.isPrimary) this.moveTo(e.clientX, e.clientY);
  };

  private readonly onPointerUp = (): void => {
    this.dragging = false;
  };

  update(dt: number): void {
    this.time += dt;
    const k = 0.5 + 0.5 * Math.sin(this.time * WISH_PLACE.previewPulseSpeed);
    this.paper.material.opacity = WISH_PLACE.previewOpacity * (0.8 + 0.2 * k);
    this.frame.material.opacity = 0.35 + 0.65 * k;
  }

  dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.scene.remove(this.group);
    this.paper.geometry.dispose();
    this.frame.geometry.dispose();
    this.frame.material.dispose();
    this.paper.material.dispose();
    this.texture.dispose();
    this.cam.setFocusTarget(null);
    this.cam.setOcclusionEnabled(true);
  }
}
