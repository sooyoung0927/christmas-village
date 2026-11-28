import * as THREE from 'three';
import { PLAYER } from '../constants';
import type { CollisionWorld } from '../core/collision';
import type { KeyboardInput } from '../core/keyboard';
import type { MoveMarker } from './moveMarker';
import type { Snowman } from './snowman';

/** 키보드/클릭 이동, 점프, 충돌 처리. 위치는 snowman.root에 반영된다. */
export class PlayerController {
  readonly position: THREE.Vector3;
  private readonly velocity = new THREE.Vector3();
  private velocityY = 0;
  private grounded = true;
  private facing = 0;
  private moveTarget: THREE.Vector3 | null = null;
  private lastTargetDist = Infinity;
  private stuckTime = 0;
  /** 연출(사다리 오르기 등) 중에는 입력/물리 대신 setPose로 직접 움직인다 */
  private scripted = false;
  private scriptedMove = 0;

  private readonly dir = new THREE.Vector3();
  private readonly desired = new THREE.Vector3();

  constructor(
    private readonly snowman: Snowman,
    private readonly input: KeyboardInput,
    private readonly collision: CollisionWorld,
    private readonly marker: MoveMarker,
    spawn: { x: number; z: number },
    initialCameraYaw: number,
  ) {
    this.position = snowman.root.position;
    this.position.set(spawn.x, collision.groundHeightAt(spawn.x, spawn.z), spawn.z);
    // 처음엔 카메라가 보는 방향(앞)을 바라본다
    this.facing = Math.atan2(-Math.sin(initialCameraYaw), -Math.cos(initialCameraYaw));
    snowman.root.rotation.y = this.facing;
  }

  /** 걷기 애니메이션 세기 0~1 (멀티플레이로 보낸다) */
  get moveAmount(): number {
    if (this.scripted) return this.scriptedMove;
    return Math.min(1, Math.hypot(this.velocity.x, this.velocity.z) / PLAYER.speed);
  }

  get isGrounded(): boolean {
    return this.scripted || this.grounded;
  }

  /** 캐릭터가 바라보는 방향 (Y축 회전, 0 = +Z) */
  get facingAngle(): number {
    return this.facing;
  }

  setMoveTarget(p: THREE.Vector3): void {
    this.moveTarget = new THREE.Vector3(p.x, 0, p.z);
    this.lastTargetDist = Infinity;
    this.stuckTime = 0;
    this.marker.show(p, this.collision.groundHeightAt(p.x, p.z));
  }

  /** 순간이동 (지도). 장애물 밖, 바닥 높이에 놓는다 */
  teleport(x: number, z: number, facing: number): void {
    this.position.set(x, 0, z);
    this.collision.resolve(this.position, PLAYER.radius);
    this.position.y = this.collision.groundHeightAt(this.position.x, this.position.z);
    this.velocity.set(0, 0, 0);
    this.velocityY = 0;
    this.grounded = true;
    this.facing = facing;
    this.snowman.root.rotation.y = facing;
    this.clearTarget();
  }

  /** 제자리에서 이 방향을 바라본다 (손 흔들기 등) */
  faceTo(facing: number): void {
    this.facing = facing;
    this.snowman.root.rotation.y = facing;
  }

  setScripted(on: boolean): void {
    this.scripted = on;
    this.velocity.set(0, 0, 0);
    this.velocityY = 0;
    this.scriptedMove = 0;
    this.clearTarget();
    if (!on) {
      this.collision.resolve(this.position, PLAYER.radius);
      this.position.y = this.collision.groundHeightAt(this.position.x, this.position.z);
      this.grounded = true;
    }
  }

  /** 연출 모드에서 위치·방향 지정. moving01 = 걷기/오르기 애니메이션 세기 */
  setPose(pos: THREE.Vector3, facing: number, moving01: number): void {
    this.position.copy(pos);
    this.facing = facing;
    this.scriptedMove = moving01;
  }

  private clearTarget(): void {
    this.moveTarget = null;
    this.marker.hide();
  }

  /** cameraYaw: 카메라가 플레이어 기준 어느 방향에 있는지 (이동 방향 기준) */
  update(dt: number, cameraYaw: number): void {
    if (this.scripted) {
      this.snowman.root.rotation.y = this.facing;
      this.snowman.animate(dt, this.scriptedMove, true);
      this.marker.update(dt);
      return;
    }
    const { x: ix, z: iz } = this.input.getMoveAxes();
    this.dir.set(0, 0, 0);

    if (ix !== 0 || iz !== 0) {
      if (this.moveTarget) this.clearTarget();
      const sin = Math.sin(cameraYaw);
      const cos = Math.cos(cameraYaw);
      // forward = (-sin, -cos), right = (cos, -sin)
      // 조이스틱은 기울인 만큼 (작게 밀면 천천히), 키보드 대각선은 길이 1로
      this.dir.set(cos * ix - sin * iz, 0, -sin * ix - cos * iz).clampLength(0, 1);
    } else if (this.moveTarget) {
      const dx = this.moveTarget.x - this.position.x;
      const dz = this.moveTarget.z - this.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < PLAYER.arriveDistance) {
        this.clearTarget();
      } else {
        this.dir.set(dx / dist, 0, dz / dist);
        // 장애물에 막혀 진전이 없으면 포기
        if (this.lastTargetDist - dist < PLAYER.speed * dt * 0.2) this.stuckTime += dt;
        else this.stuckTime = 0;
        this.lastTargetDist = dist;
        if (this.stuckTime > PLAYER.stuckTimeout) this.clearTarget();
      }
    }

    // 수평 이동 (부드러운 가감속)
    this.desired.copy(this.dir).multiplyScalar(PLAYER.speed);
    this.velocity.lerp(this.desired, 1 - Math.exp(-PLAYER.acceleration * dt));
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    this.collision.resolve(this.position, PLAYER.radius);

    // 점프/중력
    const groundY = this.collision.groundHeightAt(this.position.x, this.position.z);
    if (this.input.consumeJump() && this.grounded) {
      this.velocityY = PLAYER.jumpSpeed;
      this.grounded = false;
    }
    this.velocityY -= PLAYER.gravity * dt;
    this.position.y += this.velocityY * dt;
    if (this.position.y <= groundY) {
      this.position.y = groundY;
      this.velocityY = 0;
      this.grounded = true;
    } else if (this.position.y - groundY > 0.05) {
      this.grounded = false;
    }

    // 진행 방향으로 회전
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (speed > 0.1) {
      const target = Math.atan2(this.velocity.x, this.velocity.z);
      const diff = Math.atan2(Math.sin(target - this.facing), Math.cos(target - this.facing));
      this.facing += diff * (1 - Math.exp(-PLAYER.turnSpeed * dt));
    }
    this.snowman.root.rotation.y = this.facing;
    this.snowman.animate(dt, Math.min(1, speed / PLAYER.speed), this.grounded);
    this.marker.update(dt);
  }
}
