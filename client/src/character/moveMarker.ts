import * as THREE from 'three';
import { COLORS, MOVE_MARKER } from '../constants';

/** 클릭 이동 목적지 표시 링 */
export class MoveMarker {
  readonly object: THREE.Mesh;
  private readonly material: THREE.MeshBasicMaterial;
  private age = 0;

  constructor() {
    const geo = new THREE.RingGeometry(MOVE_MARKER.innerRadius, MOVE_MARKER.outerRadius, 32);
    geo.rotateX(-Math.PI / 2);
    this.material = new THREE.MeshBasicMaterial({ color: COLORS.moveMarker, transparent: true, depthWrite: false });
    this.object = new THREE.Mesh(geo, this.material);
    this.object.visible = false;
  }

  show(pos: THREE.Vector3, groundY: number): void {
    this.object.position.set(pos.x, groundY + 0.03, pos.z);
    this.object.visible = true;
    this.age = 0;
  }

  hide(): void {
    this.object.visible = false;
  }

  update(dt: number): void {
    if (!this.object.visible) return;
    this.age += dt;
    const s = 1 + Math.sin(this.age * MOVE_MARKER.pulseSpeed) * MOVE_MARKER.pulseAmount;
    this.object.scale.set(s, 1, s);
    this.material.opacity = 1 - Math.min(1, this.age / MOVE_MARKER.lifetime) * 0.6;
  }
}
