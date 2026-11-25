import type * as THREE from 'three';

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
}

/** 원형 영역 안에서 바닥 높이가 height가 된다 (단상 등) */
export interface HeightZone {
  x: number;
  z: number;
  radius: number;
  height: number;
}

/** XZ 평면 원 충돌 + 바닥 높이. 지금 규모에선 이걸로 충분하다. */
export class CollisionWorld {
  private readonly colliders: CircleCollider[] = [];
  private readonly zones: HeightZone[] = [];

  constructor(private readonly boundaryRadius: number) {}

  addCollider(c: CircleCollider): void {
    this.colliders.push(c);
  }

  addHeightZone(z: HeightZone): void {
    this.zones.push(z);
  }

  groundHeightAt(x: number, z: number): number {
    let h = 0;
    for (const zone of this.zones) {
      const dx = x - zone.x;
      const dz = z - zone.z;
      if (dx * dx + dz * dz <= zone.radius * zone.radius) h = Math.max(h, zone.height);
    }
    return h;
  }

  /** pos를 장애물 밖, 경계 안으로 밀어낸다. */
  resolve(pos: THREE.Vector3, radius: number): void {
    for (let iter = 0; iter < 2; iter++) {
      for (const c of this.colliders) {
        const dx = pos.x - c.x;
        const dz = pos.z - c.z;
        const min = c.radius + radius;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2);
        if (d < 1e-4) {
          pos.x += min;
          continue;
        }
        const push = (min - d) / d;
        pos.x += dx * push;
        pos.z += dz * push;
      }
    }
    const max = this.boundaryRadius - radius;
    const dist = Math.hypot(pos.x, pos.z);
    if (dist > max) {
      pos.x *= max / dist;
      pos.z *= max / dist;
    }
  }
}
