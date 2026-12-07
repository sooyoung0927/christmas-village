import * as THREE from 'three';
import { CAMERA, CAMERA_VIEW, RENDER } from '../constants';

export interface CameraView {
  yaw: number;
  pitch: number;
  distance: number;
  focusHeight: number;
  /** 화면 높이 대비 피사체를 위로 올리는 비율 (0 = 가운데) */
  screenOffsetY?: number;
}

/** 기본 카메라 거리 (터치 화면은 더 멀리) */
function defaultDistance(): number {
  return matchMedia('(pointer: coarse)').matches ? CAMERA.touchInitialDistance : CAMERA.initialDistance;
}

/** 세로 화면: 가로 화각이 너무 좁지 않게 세로 화각을 넓힌다 */
function portraitFov(aspect: number): number {
  const { minHorizontal, maxVertical } = RENDER.portraitFov;
  const v = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(minHorizontal) / 2) / aspect));
  return THREE.MathUtils.clamp(v, RENDER.fov, maxVertical);
}

/** 발밑에서 초점까지 높이: 위를 올려다볼수록 머리 위로 (카메라가 땅 가까이 와도 내 눈사람이 하늘을 가리지 않게) */
function focusLift(focusHeight: number, pitch: number): number {
  const lookUp = Math.max(0, -pitch) / Math.max(1e-3, -CAMERA.minPitch);
  return focusHeight + lookUp * CAMERA.lookUpLift;
}

/** 초점에서 yaw·pitch·거리만큼 떨어진 카메라 자리. 아래에서 올려다볼 때는 땅에 닿지 않도록 거리를 줄인다 (높이를 눌러 버리면 위를 못 본다) */
function orbitPosition(focus: THREE.Vector3, groundY: number, yaw: number, pitch: number, distance: number, out: THREE.Vector3): THREE.Vector3 {
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const floor = groundY + CAMERA.minHeightAboveGround;
  const dist = sp < 0 ? Math.min(distance, Math.max(0.5, (focus.y - floor) / -sp)) : distance;
  return out.set(focus.x + Math.sin(yaw) * cp * dist, Math.max(focus.y + sp * dist, floor), focus.z + Math.cos(yaw) * cp * dist);
}

/** 플레이어를 따라가는 궤도형 3인칭 카메라 (드래그 회전, 휠/핀치 줌, 시점 전환) */
export class ThirdPersonCamera {
  readonly camera: THREE.PerspectiveCamera;
  yaw: number = CAMERA.initialYaw;
  private pitch: number = CAMERA.initialPitch;
  private distance: number = defaultDistance();
  private focusHeight: number = CAMERA.focusHeight;
  private screenOffsetY = 0;

  private targetYaw = this.yaw;
  private targetPitch = this.pitch;
  private targetDistance: number = defaultDistance();
  private targetFocusHeight: number = CAMERA.focusHeight;
  private targetScreenOffsetY = 0;

  private readonly focus = new THREE.Vector3();
  /** 건물에 가릴 때 쓰는 실제 거리 (가리지 않으면 distance와 같다) */
  private visibleDistance = 0;
  private readonly occluders: THREE.Object3D[] = [];
  private occlusionEnabled = true;
  private readonly ray = new THREE.Raycaster();
  private readonly desired = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  /** 있으면 플레이어 대신 이 점을 바라본다 (소원 위치 고르기 등) */
  private focusOverride: THREE.Vector3 | null = null;
  private initialized = false;
  /** 사진 찍을 때 화면 가운데 정사각형에 담기는 화각 (null = 평소 화각) */
  private photoFov: number | null = null;
  /** 1인칭: 플레이어 발밑에서 눈까지 높이 (null = 3인칭) */
  private eyeHeight: number | null = null;
  private closeToPlayer = false;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(RENDER.fov, aspect, RENDER.near, RENDER.far);
  }

  rotate(dx: number, dy: number): void {
    const dYaw = -dx * CAMERA.rotateSpeed;
    this.yaw += dYaw;
    this.targetYaw += dYaw;
    const lim = this.eyeHeight === null ? { min: CAMERA.minPitch, max: CAMERA.maxPitch } : CAMERA.firstPersonPitch;
    this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + dy * CAMERA.rotateSpeed, lim.min, lim.max);
    this.pitch = this.targetPitch;
  }

  /** 타고 있는 것이 돌 때 카메라도 같이 돈다 (사용자가 돌려 둔 방향은 그대로 유지) */
  turn(dYaw: number): void {
    this.yaw += dYaw;
    this.targetYaw += dYaw;
  }

  zoom(factor: number): void {
    this.targetDistance = THREE.MathUtils.clamp(this.targetDistance * factor, CAMERA.minDistance, CAMERA.maxDistance);
  }

  /** 부드럽게 시점 전환 (온보딩 미리보기 등). yaw는 가까운 쪽으로 돈다. */
  setView(v: CameraView): void {
    this.targetYaw = this.yaw + Math.atan2(Math.sin(v.yaw - this.yaw), Math.cos(v.yaw - this.yaw));
    this.targetPitch = v.pitch;
    this.targetDistance = v.distance;
    this.targetFocusHeight = v.focusHeight;
    this.targetScreenOffsetY = v.screenOffsetY ?? 0;
  }

  /**
   * 건물에 가리면 앞으로 당기기를 켜고 끈다. 소원 걸 곳 고르기처럼 트리 한가운데를 바라볼 때는
   * 초점이 트리 안이라 가지에 걸렸다 풀렸다 하며 확 당겨졌다 멀어져서 끈다
   */
  setOcclusionEnabled(on: boolean): void {
    this.occlusionEnabled = on;
  }

  /** 카메라를 가리는 물체들 (이름표 가림 검사에도 쓴다) */
  get occluderObjects(): readonly THREE.Object3D[] {
    return this.occluders;
  }

  /** 카메라를 가리면 앞으로 당겨 올 물체들 (그 안의 메시는 occluderLayer에 올려 둘 것) */
  addOccluders(...objects: THREE.Object3D[]): void {
    this.occluders.push(...objects);
    this.ray.layers.set(CAMERA.occluderLayer);
  }

  /** 1인칭으로 (eyeHeight = 발밑에서 눈까지), null이면 3인칭으로. 방향은 지금 yaw/pitch를 그대로 쓴다 */
  setFirstPerson(eyeHeight: number | null): void {
    this.eyeHeight = eyeHeight;
    if (eyeHeight === null) this.targetPitch = THREE.MathUtils.clamp(this.targetPitch, CAMERA.minPitch, CAMERA.maxPitch);
  }

  get isFirstPerson(): boolean {
    return this.eyeHeight !== null;
  }

  /** 내 눈사람을 숨겨야 하는지 (1인칭이거나 카메라가 머리에 바짝 붙었을 때) */
  get hidesPlayer(): boolean {
    return this.eyeHeight !== null || this.closeToPlayer;
  }

  /** 다음 update에서 부드럽게 따라가지 않고 바로 붙는다 (순간이동 등) */
  snap(): void {
    this.initialized = false;
  }

  /** 플레이어 대신 바라볼 점 (null이면 다시 플레이어) */
  setFocusTarget(p: THREE.Vector3 | null): void {
    this.focusOverride = p ? p.clone() : null;
  }

  /** 지금 시점 값 (부드럽게 옮겨 가는 중이면 그 중간 값) */
  get currentView(): CameraView {
    return { yaw: this.yaw, pitch: this.pitch, distance: this.distance, focusHeight: this.focusHeight };
  }

  /** 이 시점이면 카메라가 설 자리 (3인칭, 가림 당기기 전). 연출이 막히지 않는 방향을 고를 때 쓴다 */
  predictPosition(target: THREE.Vector3, v: CameraView, out: THREE.Vector3): THREE.Vector3 {
    const focus = new THREE.Vector3(target.x, target.y + focusLift(v.focusHeight, v.pitch), target.z);
    return orbitPosition(focus, target.y, v.yaw, v.pitch, v.distance, out);
  }

  /** 캐릭터 등 뒤 기본 시점으로 */
  resetView(behindYaw: number): void {
    this.setView({ yaw: behindYaw, pitch: CAMERA.initialPitch, distance: defaultDistance(), focusHeight: CAMERA.focusHeight });
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.applyFov();
    this.applyScreenOffset();
    this.camera.updateProjectionMatrix();
  }

  /**
   * 사진 모드 화각. 사진은 화면 가운데 정사각형을 잘라 쓰므로, 그 정사각형(짧은 변)이
   * 이 각도를 담게 한다 → 가로 화면이든 세로 화면이든 같은 구도로 찍힌다.
   */
  setPhotoFov(deg: number | null): void {
    this.photoFov = deg;
    this.applyFov();
    this.camera.updateProjectionMatrix();
  }

  private applyFov(): void {
    const a = this.camera.aspect;
    if (this.photoFov === null) this.camera.fov = a >= 1 ? RENDER.fov : portraitFov(a);
    else if (a >= 1) this.camera.fov = this.photoFov;
    else this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(this.photoFov) / 2) / a));
  }

  private applyScreenOffset(): void {
    // setViewOffset은 aspect를 fullWidth/fullHeight로 덮어쓰므로 실제 비율을 넘긴다
    const a = this.camera.aspect;
    if (this.screenOffsetY === 0) this.camera.clearViewOffset();
    else this.camera.setViewOffset(a, 1, 0, this.screenOffsetY, a, 1);
  }

  /** 투영 창을 아래로 밀어 화면 속 피사체를 위로 올린다 (비율만 쓰므로 해상도 무관) */
  private updateScreenOffset(k: number): void {
    const prev = this.screenOffsetY;
    this.screenOffsetY += (this.targetScreenOffsetY - this.screenOffsetY) * k;
    if (Math.abs(this.screenOffsetY - this.targetScreenOffsetY) < 1e-4) this.screenOffsetY = this.targetScreenOffsetY;
    if (this.screenOffsetY !== prev) this.applyScreenOffset();
  }

  update(dt: number, player: THREE.Vector3): void {
    const target = this.focusOverride ?? player;
    const kView = 1 - Math.exp(-CAMERA_VIEW.sharpness * dt);
    this.yaw += (this.targetYaw - this.yaw) * kView;
    this.pitch += (this.targetPitch - this.pitch) * kView;
    this.focusHeight += (this.targetFocusHeight - this.focusHeight) * kView;
    this.updateScreenOffset(kView);
    this.distance += (this.targetDistance - this.distance) * (1 - Math.exp(-CAMERA.zoomSharpness * dt));

    // 1인칭: 눈 위치에 서서, 3인칭 카메라가 있을 방향의 반대쪽을 본다 (드래그 방향이 3인칭과 같게)
    if (this.eyeHeight !== null) {
      const cp = Math.cos(this.pitch);
      this.focus.set(target.x, target.y + this.eyeHeight, target.z);
      this.camera.position.copy(this.focus);
      this.dir.set(-Math.sin(this.yaw) * cp, -Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
      this.camera.lookAt(this.desired.copy(this.focus).add(this.dir));
      this.initialized = false; // 3인칭으로 돌아갈 때 바로 붙게
      return;
    }

    const fx = target.x;
    const fy = target.y + focusLift(this.focusHeight, this.pitch);
    const fz = target.z;
    if (!this.initialized) {
      this.focus.set(fx, fy, fz);
      this.initialized = true;
    } else {
      const k = 1 - Math.exp(-CAMERA.followSharpness * dt);
      this.focus.x += (fx - this.focus.x) * k;
      this.focus.y += (fy - this.focus.y) * k;
      this.focus.z += (fz - this.focus.z) * k;
    }

    orbitPosition(this.focus, target.y, this.yaw, this.pitch, this.distance, this.desired);
    this.camera.position.copy(this.applyOcclusion(dt));
    this.camera.lookAt(this.focus);
    const head = this.desired.set(target.x, target.y + CAMERA.headHeight, target.z);
    // 올려다볼 때만 (사진관처럼 벽에 당겨진 카메라에서 사진 속 내가 사라지지 않게)
    this.closeToPlayer = !this.focusOverride && this.pitch < 0 && this.camera.position.distanceTo(head) < CAMERA.hidePlayerDistance;
  }

  /** 초점 → 카메라 사이에 건물이 있으면 그 앞으로 당긴다. 가릴 땐 즉시, 풀릴 땐 천천히 */
  private applyOcclusion(dt: number): THREE.Vector3 {
    this.dir.subVectors(this.desired, this.focus);
    const full = this.dir.length();
    if (!this.occlusionEnabled || !this.occluders.length || full < 1e-3) {
      this.visibleDistance = full;
      return this.desired;
    }
    this.dir.divideScalar(full);
    this.ray.set(this.focus, this.dir);
    this.ray.far = full;
    const hit = this.ray.intersectObjects(this.occluders, true)[0];
    const allowed = hit ? Math.max(CAMERA.occlusionMinDistance, hit.distance - CAMERA.occlusionPadding) : full;
    if (!this.visibleDistance || allowed < this.visibleDistance) this.visibleDistance = allowed;
    else this.visibleDistance += (allowed - this.visibleDistance) * (1 - Math.exp(-CAMERA.occlusionReleaseSharpness * dt));
    this.visibleDistance = Math.min(this.visibleDistance, full);
    return this.desired.copy(this.focus).addScaledVector(this.dir, this.visibleDistance);
  }
}
