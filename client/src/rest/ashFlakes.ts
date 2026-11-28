import * as THREE from 'three';
import { ASH } from '../constants';

interface Flake {
  alive: boolean;
  age: number;
  life: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  rot: THREE.Euler;
  size: number;
  phase: number;
}

const EMBER = new THREE.Color(ASH.emberColor).multiplyScalar(ASH.emberGlow);
const GRAY = new THREE.Color(ASH.ashColor);
const DARK = new THREE.Color(ASH.darkColor);

/**
 * 타는 쪽지에서 떨어져 나와 위로 날아가는 재.
 * 처음엔 불씨처럼 주황으로 빛나다가 회색 재로 식고, 흔들리며 떠오르다 작아져 사라진다.
 * 미리 만든 InstancedMesh 하나를 돌려 쓴다.
 */
export class AshFlakes {
  readonly object: THREE.InstancedMesh;
  private readonly flakes: Flake[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly c = new THREE.Color();
  private next = 0;

  constructor() {
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: true });
    this.object = new THREE.InstancedMesh(geo, mat, ASH.max);
    this.object.frustumCulled = false;
    for (let i = 0; i < ASH.max; i++) {
      this.flakes.push({
        alive: false,
        age: 0,
        life: 1,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        spin: new THREE.Vector3(),
        rot: new THREE.Euler(),
        size: 0,
        phase: 0,
      });
      this.object.setMatrixAt(i, this.m.makeScale(0, 0, 0));
      this.object.setColorAt(i, GRAY);
    }
  }

  /** 이 점 둘레(반지름 spread)에서 재 하나 */
  spawn(at: THREE.Vector3, spread: number): void {
    const f = this.flakes[this.next];
    this.next = (this.next + 1) % this.flakes.length;
    const r = () => Math.random() * 2 - 1;
    f.alive = true;
    f.age = 0;
    f.life = ASH.life[0] + Math.random() * (ASH.life[1] - ASH.life[0]);
    f.pos.set(at.x + r() * spread, at.y + r() * spread * 0.4, at.z + r() * spread);
    f.vel.set(r() * ASH.drift, ASH.rise[0] + Math.random() * (ASH.rise[1] - ASH.rise[0]), r() * ASH.drift);
    f.spin.set(r() * 6, r() * 6, r() * 6);
    f.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    f.size = ASH.size[0] + Math.random() * (ASH.size[1] - ASH.size[0]);
    f.phase = Math.random() * Math.PI * 2;
  }

  update(dt: number): void {
    let any = false;
    for (let i = 0; i < this.flakes.length; i++) {
      const f = this.flakes[i];
      if (!f.alive) continue;
      any = true;
      f.age += dt;
      const k = f.age / f.life;
      if (k >= 1) {
        f.alive = false;
        this.object.setMatrixAt(i, this.m.makeScale(0, 0, 0));
        continue;
      }
      // 위로 오르며 점점 느려지고, 좌우로 하늘하늘
      f.vel.y *= 1 - ASH.drag * dt;
      f.pos.addScaledVector(f.vel, dt);
      f.pos.x += Math.sin(f.age * ASH.flutter + f.phase) * ASH.flutterAmount * dt;
      f.pos.z += Math.cos(f.age * ASH.flutter * 0.8 + f.phase) * ASH.flutterAmount * dt;
      f.rot.x += f.spin.x * dt;
      f.rot.y += f.spin.y * dt;
      f.rot.z += f.spin.z * dt;
      // 불씨(주황) → 회색 재 → 어두워지며 작아짐
      if (k < ASH.coolAt) this.c.copy(EMBER).lerp(GRAY, k / ASH.coolAt);
      else this.c.copy(GRAY).lerp(DARK, (k - ASH.coolAt) / (1 - ASH.coolAt));
      const shrink = k > ASH.shrinkAt ? 1 - (k - ASH.shrinkAt) / (1 - ASH.shrinkAt) : 1;
      this.s.setScalar(f.size * shrink);
      this.m.compose(f.pos, this.q.setFromEuler(f.rot), this.s);
      this.object.setMatrixAt(i, this.m);
      this.object.setColorAt(i, this.c);
    }
    if (any) {
      this.object.instanceMatrix.needsUpdate = true;
      if (this.object.instanceColor) this.object.instanceColor.needsUpdate = true;
    }
  }
}
