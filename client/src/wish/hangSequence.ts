import * as THREE from 'three';
import type { Wish } from '../../../shared/wish';
import { HANG, LADDER, TREE } from '../constants';
import type { PlayerController } from '../character/playerController';
import { createLadder } from './ladder';
import { memoPlacement } from './wishMemos';

type Phase = 'approach' | 'up' | 'pause' | 'down' | 'shrink' | 'done';

const easeInOut = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);

/**
 * 사다리 발의 반지름. 사다리는 일정한 기울기(LADDER.slope)로 기대고,
 * 높이 y에서의 반지름 Rb - slope·y 가 그보다 낮은 모든 단의 가지 끝 + clearance 이상이 되도록 Rb를 정한다.
 */
function ladderBaseRadius(topY: number): number {
  let rb: number = LADDER.baseRadius;
  for (const t of TREE.tiers) {
    if (t.y < topY) rb = Math.max(rb, t.radius + LADDER.clearance + LADDER.slope * t.y);
  }
  return rb;
}

/**
 * 소원 걸기 연출: 사다리가 자라남 → 눈사람이 사다리 앞으로 → 위로 오름 → 메모 걸기 → 내려옴 → 사다리 사라짐.
 * 낮은 곳이라 오를 필요가 없으면 사다리 없이 걸어가서 건다. update()가 true를 돌려주면 끝.
 */
export class HangSequence {
  /** 카메라가 바라볼 각도 (바깥쪽에서 트리를 보도록) */
  readonly cameraYaw: number;
  private phase: Phase = 'approach';
  private t = 0;
  private readonly ladder: ReturnType<typeof createLadder> | null;
  private readonly from: THREE.Vector3;
  private readonly start: THREE.Vector3;
  private readonly end: THREE.Vector3;
  private readonly facing: number;
  private readonly climbTime: number;
  private readonly tmp = new THREE.Vector3();

  constructor(
    private readonly scene: THREE.Scene,
    private readonly player: PlayerController,
    snowmanHeight: number,
    wish: Wish,
    private readonly onHang: () => void,
  ) {
    const placement = memoPlacement(wish);
    const { outward } = placement;
    const center = new THREE.Vector3(TREE.position.x, 0, TREE.position.z);

    const topY = placement.edgeY - LADDER.topBelowEdge;
    const baseR = ladderBaseRadius(topY);
    const topR = baseR - LADDER.slope * topY;
    const base = center.clone().addScaledVector(outward, baseR);
    const top = center.clone().addScaledVector(outward, topR).setY(topY);

    // 사다리 바로 바깥에 서서, 머리 꼭대기가 메모 높이에 닿을 때까지 오른다
    const off = outward.clone().multiplyScalar(HANG.standOff);
    const climbH = THREE.MathUtils.clamp(placement.position.y + HANG.reachAbove - snowmanHeight, 0, topY);
    this.start = base.clone().add(off);
    this.end = base.clone().lerp(top, climbH / topY).add(off);

    if (climbH >= LADDER.minClimb) {
      this.ladder = createLadder(base, top, outward);
      this.ladder.object.scale.y = 0.001;
      scene.add(this.ladder.object);
    } else {
      this.ladder = null;
    }

    this.from = player.position.clone();
    this.facing = Math.atan2(-outward.x, -outward.z);
    this.cameraYaw = Math.atan2(outward.x, outward.z);
    this.climbTime = Math.max(this.end.distanceTo(this.start) / HANG.climbSpeed, 0.2);

    player.setScripted(true);
  }

  private setLadderScale(s: number): void {
    if (this.ladder) this.ladder.object.scale.y = THREE.MathUtils.clamp(s, 0.001, 1);
  }

  update(dt: number): boolean {
    this.t += dt;
    switch (this.phase) {
      case 'approach': {
        const k = Math.min(1, this.t / HANG.walkDuration);
        this.setLadderScale(this.t / LADDER.growDuration);
        this.tmp.lerpVectors(this.from, this.start, easeInOut(k));
        const dx = this.start.x - this.from.x;
        const dz = this.start.z - this.from.z;
        // 걸어가는 동안엔 가는 방향, 도착하면 트리 쪽을 본다
        const walkFacing = Math.hypot(dx, dz) > 0.1 && k < 0.85 ? Math.atan2(dx, dz) : this.facing;
        this.player.setPose(this.tmp, walkFacing, k < 1 ? 1 : 0);
        if (k >= 1 && this.t >= LADDER.growDuration) {
          if (this.ladder) this.next('up');
          else {
            this.onHang();
            this.next('pause');
          }
        }
        break;
      }
      case 'up':
      case 'down': {
        const k = Math.min(1, this.t / this.climbTime);
        const e = easeInOut(this.phase === 'up' ? k : 1 - k);
        this.tmp.lerpVectors(this.start, this.end, e);
        this.player.setPose(this.tmp, this.facing, 0.6);
        if (k >= 1) {
          if (this.phase === 'up') this.onHang();
          this.next(this.phase === 'up' ? 'pause' : 'shrink');
        }
        break;
      }
      case 'pause':
        this.player.setPose(this.ladder ? this.end : this.start, this.facing, 0);
        if (this.t >= HANG.pauseAtTop) this.next(this.ladder ? 'down' : 'shrink');
        break;
      case 'shrink':
        this.setLadderScale(1 - this.t / LADDER.growDuration);
        if (!this.ladder || this.t >= LADDER.growDuration) this.finish();
        break;
      case 'done':
        break;
    }
    return this.done;
  }

  get done(): boolean {
    return this.phase === 'done';
  }

  private next(p: Phase): void {
    this.phase = p;
    this.t = 0;
  }

  /** 끝내기 (중간에 강제로 끝낼 때도 사용) */
  finish(): void {
    if (this.phase === 'done') return;
    if (this.ladder) {
      this.scene.remove(this.ladder.object);
      this.ladder.dispose();
    }
    this.player.setPose(this.start, this.facing, 0);
    this.player.setScripted(false);
    this.phase = 'done';
  }
}
