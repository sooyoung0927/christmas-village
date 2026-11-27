import * as THREE from 'three';
import { SNOWBALL_RING_SCORES } from '../../../shared/snowball';
import { COLORS, SNOWBALL_BOOTH, SNOWBALL_GAME } from '../constants';
import type { SnowballBooth } from '../world/snowballBooth/booth';
import type { Target } from '../world/snowballBooth/target';

interface Ball {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  prev: THREE.Vector3;
  age: number;
  active: boolean;
}

interface Splat {
  mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
  /** 납작해지는 축 (벽·과녁은 z, 바닥은 y) */
  flat: 'y' | 'z';
  age: number;
  active: boolean;
}

export interface HitInfo {
  target: Target;
  points: number;
  /** 맞은 자리 (월드) */
  worldPosition: THREE.Vector3;
}

/**
 * 날아가는 눈덩이와 부딪힌 자국. 모두 부스 로컬 좌표에서 계산한다.
 * 과녁 앞면을 지나는 순간 링 거리로 점수를 매기고, 앞쪽 과녁부터 검사해 가려진 과녁은 맞지 않는다.
 */
export class Snowballs {
  private readonly balls: Ball[] = [];
  private readonly splats: Splat[] = [];
  private readonly geo = new THREE.SphereGeometry(SNOWBALL_GAME.ballRadius, 12, 8);
  private readonly mat = new THREE.MeshStandardMaterial({ color: COLORS.snowball, roughness: 0.9 });
  /** 앞쪽(+z) 과녁부터 */
  private readonly targetsFrontFirst: Target[];
  private readonly tmp = new THREE.Vector3();

  constructor(private readonly booth: SnowballBooth) {
    this.targetsFrontFirst = [...booth.targets].sort((a, b) => b.lane.z - a.lane.z);
    for (let i = 0; i < SNOWBALL_GAME.poolSize; i++) {
      const mesh = new THREE.Mesh(this.geo, this.mat);
      mesh.castShadow = true;
      mesh.visible = false;
      booth.object.add(mesh);
      this.balls.push({ mesh, velocity: new THREE.Vector3(), prev: new THREE.Vector3(), age: 0, active: false });

      const sm = new THREE.Mesh(this.geo, new THREE.MeshStandardMaterial({ color: COLORS.snowball, roughness: 1, transparent: true }));
      sm.visible = false;
      this.splats.push({ mesh: sm, flat: 'z', age: 0, active: false });
    }
  }

  /** from → to (부스 로컬)로 포물선을 그리며 날아가도록 던진다 */
  throw(fromLocal: THREE.Vector3, toLocal: THREE.Vector3): void {
    const G = SNOWBALL_GAME;
    const ball = this.balls.find((b) => !b.active) ?? this.balls.reduce((a, b) => (a.age > b.age ? a : b));
    const dist = Math.hypot(toLocal.x - fromLocal.x, toLocal.z - fromLocal.z);
    const T = THREE.MathUtils.clamp(dist / G.throwSpeed, G.minFlightTime, G.maxFlightTime);
    // p(T) = p0 + v·T - ½gT² ŷ = to
    ball.velocity.subVectors(toLocal, fromLocal).divideScalar(T);
    ball.velocity.y += 0.5 * G.gravity * T;
    ball.mesh.position.copy(fromLocal);
    ball.prev.copy(fromLocal);
    ball.age = 0;
    ball.active = true;
    ball.mesh.visible = true;
  }

  /** 맞은 과녁이 있으면 onHit */
  update(dt: number, onHit: (hit: HitInfo) => void): void {
    const G = SNOWBALL_GAME;
    const B = SNOWBALL_BOOTH;
    for (const ball of this.balls) {
      if (!ball.active) continue;
      const p = ball.mesh.position;
      ball.prev.copy(p);
      ball.velocity.y -= G.gravity * dt;
      p.addScaledVector(ball.velocity, dt);
      ball.age += dt;

      const hit = this.checkTargets(ball.prev, p);
      if (hit) {
        this.deactivate(ball);
        const { target, points, local } = hit;
        target.hit();
        // 자국은 과녁에 붙여 함께 움직이게
        this.spawnSplat(target.object, this.tmp.set(local.x - target.x, local.y, B.ringDepth * 2));
        onHit({ target, points, worldPosition: local.clone().applyMatrix4(this.booth.localToWorld) });
        continue;
      }
      if (p.z <= this.booth.backWallZ + G.ballRadius) {
        p.z = this.booth.backWallZ + G.ballRadius * 0.5;
        this.spawnSplat(this.booth.object, p);
        this.deactivate(ball);
      } else if (p.y <= G.ballRadius * 0.5) {
        p.y = 0.02;
        this.spawnSplat(this.booth.object, p, 'y');
        this.deactivate(ball);
      } else if (ball.age > G.ballLifetime) {
        this.deactivate(ball);
      }
    }
    this.updateSplats(dt);
  }

  private checkTargets(a: THREE.Vector3, b: THREE.Vector3): { target: Target; points: number; local: THREE.Vector3 } | null {
    const B = SNOWBALL_BOOTH;
    const tol = SNOWBALL_GAME.ballRadius * SNOWBALL_GAME.hitTolerance;
    for (const t of this.targetsFrontFirst) {
      const face = t.lane.z + B.ringDepth;
      if (!(a.z > face && b.z <= face)) continue;
      const k = (a.z - face) / (a.z - b.z);
      const x = a.x + (b.x - a.x) * k;
      const y = a.y + (b.y - a.y) * k;
      const d = Math.hypot(x - t.x, y - t.centerY);
      const ring = B.ringRadii.findIndex((r) => d <= r + tol);
      if (ring >= 0) return { target: t, points: SNOWBALL_RING_SCORES[ring], local: new THREE.Vector3(x, y, face) };
    }
    return null;
  }

  private deactivate(ball: Ball): void {
    ball.active = false;
    ball.mesh.visible = false;
  }

  private spawnSplat(parent: THREE.Object3D, localPos: THREE.Vector3, flat: 'y' | 'z' = 'z'): void {
    const s = this.splats.find((x) => !x.active) ?? this.splats.reduce((a, b) => (a.age > b.age ? a : b));
    parent.add(s.mesh);
    s.mesh.position.copy(localPos);
    s.flat = flat;
    s.mesh.scale.setScalar(1);
    s.mesh.material.opacity = 1;
    s.mesh.visible = true;
    s.age = 0;
    s.active = true;
  }

  private updateSplats(dt: number): void {
    const G = SNOWBALL_GAME;
    for (const s of this.splats) {
      if (!s.active) continue;
      s.age += dt;
      const k = s.age / G.splatDuration;
      if (k >= 1) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const grow = 1 + (G.splatScale - 1) * Math.sqrt(k);
      if (s.flat === 'z') s.mesh.scale.set(grow, grow, grow * 0.3);
      else s.mesh.scale.set(grow, grow * 0.3, grow);
      s.mesh.material.opacity = 1 - k * k;
    }
  }

  clear(): void {
    for (const b of this.balls) this.deactivate(b);
    for (const s of this.splats) {
      s.active = false;
      s.mesh.visible = false;
    }
  }
}
