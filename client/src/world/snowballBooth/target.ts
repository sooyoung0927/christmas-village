import * as THREE from 'three';
import { COLORS, SNOWBALL_BOOTH } from '../../constants';
import { addMesh, stdMat } from '../../utils/materials';

export interface TargetLane {
  z: number;
  y: number;
  range: number;
  speed: number;
  phase: number;
}

/**
 * 레일 위를 좌우로 오가는 링 과녁 (부스 로컬 좌표). 원판은 +Z(던지는 쪽)를 바라본다.
 * 위치(x)는 눈덩이 게임이 정하고, 여기서는 모양과 맞았을 때 흔들림만 다룬다.
 */
export class Target {
  readonly object = new THREE.Group();
  /** 레이캐스트용 원판 메시 */
  readonly pickMeshes: THREE.Mesh[] = [];
  phase: number;
  private readonly disc = new THREE.Group();
  private wobble = 0;
  private wobbleT = 0;

  constructor(readonly lane: TargetLane) {
    const B = SNOWBALL_BOOTH;
    this.phase = lane.phase;
    this.object.position.set(0, 0, lane.z);

    // 받침대: 레일 → 원판 아래
    const standH = lane.y - B.ringRadii[B.ringRadii.length - 1] - B.railHeight;
    addMesh(this.object, new THREE.CylinderGeometry(B.standRadius, B.standRadius, standH, 6), stdMat(COLORS.boothWoodDark), [0, B.railHeight + standH / 2, 0]);
    addMesh(this.object, new THREE.BoxGeometry(0.5, 0.12, 0.4), stdMat(COLORS.boothWoodDark), [0, B.railHeight + 0.06, 0]);

    // 원판: 바깥 링부터 쌓아 가운데가 가장 앞으로 나오게 (z-fighting 방지)
    this.disc.position.y = lane.y;
    this.object.add(this.disc);
    for (let i = B.ringRadii.length - 1; i >= 0; i--) {
      const r = B.ringRadii[i];
      const depth = B.ringDepth + (B.ringRadii.length - 1 - i) * 0.012;
      const geo = new THREE.CylinderGeometry(r, r, depth, 28);
      geo.rotateX(Math.PI / 2);
      const mat = stdMat(COLORS.targetRings[i], { emissive: COLORS.targetRings[i], emissiveIntensity: 0.18, roughness: 0.6 });
      this.pickMeshes.push(addMesh(this.disc, geo, mat, [0, 0, depth / 2]));
    }
  }

  get x(): number {
    return this.object.position.x;
  }

  /** 원판 중심 높이 (부스 로컬) */
  get centerY(): number {
    return this.lane.y;
  }

  /** 위상을 진행시키고 레일 위 위치를 갱신 */
  advance(dt: number, speedMultiplier: number): void {
    this.phase += this.lane.speed * speedMultiplier * dt;
    this.object.position.x = Math.sin(this.phase) * this.lane.range;
  }

  hit(): void {
    this.wobble = SNOWBALL_BOOTH.wobbleAmount;
    this.wobbleT = 0;
  }

  update(dt: number): void {
    if (this.wobble < 1e-3) {
      this.disc.rotation.x = 0;
      return;
    }
    const B = SNOWBALL_BOOTH;
    this.wobbleT += dt;
    this.wobble *= Math.exp(-B.wobbleDecay * dt);
    // 뒤로 밀렸다가 출렁이며 돌아온다
    this.disc.rotation.x = -Math.abs(Math.sin(this.wobbleT * B.wobbleSpeed)) * this.wobble;
  }
}
