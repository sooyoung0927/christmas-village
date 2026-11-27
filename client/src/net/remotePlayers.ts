import * as THREE from 'three';
import type { SnowmanAppearance } from '../../../shared/appearance';
import type { PlayerInfo, PlayerState, ServerMessage } from '../../../shared/plaza';
import { NameTag } from '../character/nameTag';
import { Snowman } from '../character/snowman';
import { REMOTE } from '../constants';

/** 다른 사람 눈사람 하나: 받은 상태를 향해 부드럽게 따라간다 */
class RemotePlayer {
  readonly snowman: Snowman;
  private readonly nameTag = new NameTag();
  private readonly target = new THREE.Vector3();
  private targetFacing = 0;
  private facing = 0;
  private move = 0;
  private grounded = true;
  private hasState = false;

  constructor(
    private readonly scene: THREE.Scene,
    info: PlayerInfo,
  ) {
    this.snowman = new Snowman(info.appearance);
    this.snowman.root.add(this.nameTag.sprite);
    this.setLook(info.nickname, info.appearance);
    this.snowman.root.visible = false; // 첫 위치를 받기 전엔 숨김
    scene.add(this.snowman.root);
    if (info.state) this.setState(info.state, true);
  }

  setLook(nickname: string, appearance: SnowmanAppearance): void {
    this.snowman.setAppearance(appearance);
    this.nameTag.setText(nickname);
    this.nameTag.setHeight(this.snowman.height);
  }

  setState(s: PlayerState, snap = false): void {
    this.target.set(s.p[0], s.p[1], s.p[2]);
    this.targetFacing = s.f;
    this.move = s.m;
    this.grounded = s.g;
    if (this.snowman.currentPose !== s.pose) this.snowman.setPose(s.pose);
    // 처음이거나 순간이동(지도)처럼 멀리 뛰면 바로 그 자리로
    if (snap || !this.hasState || this.snowman.root.position.distanceTo(this.target) > REMOTE.snapDistance) {
      this.snowman.root.position.copy(this.target);
      this.facing = s.f;
    }
    this.hasState = true;
    this.snowman.root.visible = true;
  }

  update(dt: number): void {
    if (!this.hasState) return;
    const k = 1 - Math.exp(-REMOTE.followSharpness * dt);
    this.snowman.root.position.lerp(this.target, k);
    const diff = Math.atan2(Math.sin(this.targetFacing - this.facing), Math.cos(this.targetFacing - this.facing));
    this.facing += diff * (1 - Math.exp(-REMOTE.turnSharpness * dt));
    this.snowman.root.rotation.y = this.facing;
    this.snowman.animate(dt, this.move, this.grounded);
  }

  dispose(): void {
    this.scene.remove(this.snowman.root);
  }
}

/** 같은 광장의 다른 사람들. 서버 메시지를 받아 눈사람을 만들고 없애고 움직인다 */
export class RemotePlayers {
  private readonly players = new Map<string, RemotePlayer>();
  private selfId = '';

  constructor(private readonly scene: THREE.Scene) {}

  get count(): number {
    return this.players.size;
  }

  handle(msg: ServerMessage): void {
    switch (msg.t) {
      case 'welcome':
        this.clear();
        this.selfId = msg.id;
        for (const p of msg.players) this.add(p);
        break;
      case 'join':
        if (msg.player.id !== this.selfId) this.add(msg.player);
        break;
      case 'leave':
        this.players.get(msg.id)?.dispose();
        this.players.delete(msg.id);
        break;
      case 'state':
        this.players.get(msg.id)?.setState(msg.s);
        break;
      case 'look':
        this.players.get(msg.id)?.setLook(msg.nickname, msg.appearance);
        break;
    }
  }

  private add(info: PlayerInfo): void {
    this.players.get(info.id)?.dispose();
    this.players.set(info.id, new RemotePlayer(this.scene, info));
  }

  /** 접속이 끊기면 모두 지운다 (다시 연결되면 welcome으로 새로 받는다) */
  clear(): void {
    for (const p of this.players.values()) p.dispose();
    this.players.clear();
  }

  update(dt: number): void {
    for (const p of this.players.values()) p.update(dt);
  }
}
