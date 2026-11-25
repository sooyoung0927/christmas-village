import * as THREE from 'three';
import { CAMERA, RENDER } from '../constants';

/** 플레이어를 따라가는 궤도형 3인칭 카메라 (드래그 회전, 휠/핀치 줌) */
export class ThirdPersonCamera {
  readonly camera: THREE.PerspectiveCamera;
  yaw: number = CAMERA.initialYaw;
  private pitch: number = CAMERA.initialPitch;
  private distance: number = CAMERA.initialDistance;
  private targetDistance: number = CAMERA.initialDistance;
  private readonly focus = new THREE.Vector3();
  private initialized = false;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(RENDER.fov, aspect, RENDER.near, RENDER.far);
  }

  rotate(dx: number, dy: number): void {
    this.yaw -= dx * CAMERA.rotateSpeed;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * CAMERA.rotateSpeed, CAMERA.minPitch, CAMERA.maxPitch);
  }

  zoom(factor: number): void {
    this.targetDistance = THREE.MathUtils.clamp(this.targetDistance * factor, CAMERA.minDistance, CAMERA.maxDistance);
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  update(dt: number, target: THREE.Vector3): void {
    const fx = target.x;
    const fy = target.y + CAMERA.focusHeight;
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
    this.distance += (this.targetDistance - this.distance) * (1 - Math.exp(-CAMERA.zoomSharpness * dt));

    const cp = Math.cos(this.pitch);
    this.camera.position.set(
      this.focus.x + Math.sin(this.yaw) * cp * this.distance,
      Math.max(this.focus.y + Math.sin(this.pitch) * this.distance, CAMERA.minHeightAboveGround),
      this.focus.z + Math.cos(this.yaw) * cp * this.distance,
    );
    this.camera.lookAt(this.focus);
  }
}
