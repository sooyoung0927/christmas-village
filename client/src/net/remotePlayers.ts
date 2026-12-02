import * as THREE from 'three';
import { parseAppearance, type WireAppearance } from '../../../shared/appearance';
import { nicknameKey, type MerryState, type PlayerInfo, type PlayerState, type RideState, type ServerMessage } from '../../../shared/plaza';
import { NameTag } from '../character/nameTag';
import { Snowman } from '../character/snowman';
import { REMOTE } from '../constants';
import { DEFAULT_APPEARANCE } from '../profile/profile';
import { Hearts } from '../photo/hearts';

/** 곤돌라 g 의 서는 자리를 out 에 쓴다 */
export type RideAnchor = (g: number, out: THREE.Vector3) => void;
/** 회전목마 자리 s 의 위치를 out 에 쓰고, 바라보는 방향을 돌려준다 */
export type MerryAnchor = (s: number, out: THREE.Vector3) => number;

/** 다른 사람 눈사람 하나: 받은 상태를 향해 부드럽게 따라간다 */
class RemotePlayer {
  readonly snowman: Snowman;
  nickname = '';
  private readonly nameTag = new NameTag();
  private readonly hearts = new Hearts();
  private tagHidden = false;
  private readonly target = new THREE.Vector3();
  private targetFacing = 0;
  private facing = 0;
  private move = 0;
  private grounded = true;
  private hasState = false;
  /** 눈꽃이와 사진 찍는 동안 숨김 */
  private hidden = false;
  /** 대관람차 예약·탑승 */
  ride: RideState | null = null;
  /** 회전목마 올라타는 중·탑승 */
  merry: MerryState | null = null;

  constructor(
    private readonly scene: THREE.Scene,
    info: PlayerInfo,
  ) {
    this.snowman = new Snowman(parseAppearance(info.appearance) ?? DEFAULT_APPEARANCE);
    this.snowman.root.add(this.nameTag.anchor, this.hearts.object);
    this.setLook(info.nickname, info.appearance);
    this.snowman.root.visible = false; // 첫 위치를 받기 전엔 숨김
    scene.add(this.snowman.root);
    if (info.state) this.setState(info.state, true);
  }

  setLook(nickname: string, appearance: WireAppearance): void {
    this.nickname = nickname;
    const app = parseAppearance(appearance);
    if (app) this.snowman.setAppearance(app);
    this.nameTag.setText(nickname);
    this.nameTag.setHeight(this.snowman.height);
  }

  setState(s: PlayerState, snap = false): void {
    this.target.set(s.p[0], s.p[1], s.p[2]);
    this.targetFacing = s.f;
    this.move = s.m;
    this.grounded = s.g;
    this.ride = s.ride ?? null;
    this.merry = s.merry ?? null;
    if (this.snowman.currentPose !== s.pose) {
      this.snowman.setPose(s.pose);
      this.hearts.show(s.pose === 'heart', this.snowman.height);
    }
    // 처음이거나 순간이동(지도)처럼 멀리 뛰면 바로 그 자리로
    if (snap || !this.hasState || this.snowman.root.position.distanceTo(this.target) > REMOTE.snapDistance) {
      this.snowman.root.position.copy(this.target);
      this.facing = s.f;
    }
    this.hasState = true;
    this.snowman.root.visible = !this.hidden;
  }

  /** anchor: 탄 곤돌라 자리를 이 기기의 바퀴에서 구한다 (네트워크 지연으로 곤돌라 밖에 떠 보이지 않게) */
  update(dt: number, anchor: RideAnchor | null, merryAnchor: MerryAnchor | null): void {
    if (!this.hasState) return;
    let seated = false;
    if (this.merry?.on && merryAnchor) {
      // 회전목마도 이 기기의 회전목마 자리에 붙여 그린다 (빙글빙글 도는 동안 뒤처져 보이지 않게)
      this.facing = merryAnchor(this.merry.s, this.snowman.root.position);
      seated = true;
    } else if (this.ride?.on && anchor) anchor(this.ride.g, this.snowman.root.position);
    else this.snowman.root.position.lerp(this.target, 1 - Math.exp(-REMOTE.followSharpness * dt));
    if (!seated) {
      const diff = Math.atan2(Math.sin(this.targetFacing - this.facing), Math.cos(this.targetFacing - this.facing));
      this.facing += diff * (1 - Math.exp(-REMOTE.turnSharpness * dt));
    }
    this.snowman.root.rotation.y = this.facing;
    this.snowman.animate(dt, this.move, this.grounded);
    this.hearts.update(dt);
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.snowman.root.visible = this.hasState && !hidden;
  }

  /** 같이 사진 찍는 동안 이름표가 사진에 찍히지 않게 */
  setTagHidden(hidden: boolean): void {
    if (this.tagHidden === hidden) return;
    this.tagHidden = hidden;
    this.nameTag.anchor.visible = !hidden;
  }

  dispose(): void {
    this.nameTag.dispose();
    this.scene.remove(this.snowman.root);
  }
}

/** 같은 광장의 다른 사람들. 서버 메시지를 받아 눈사람을 만들고 없애고 움직인다 */
export class RemotePlayers {
  private readonly players = new Map<string, RemotePlayer>();
  private selfId = '';
  private allHidden = false;

  constructor(private readonly scene: THREE.Scene) {}

  get count(): number {
    return this.players.size;
  }

  /** 이 광장의 다른 사람이 이 닉네임을 쓰고 있는지 */
  hasNickname(nickname: string): boolean {
    const key = nicknameKey(nickname);
    for (const p of this.players.values()) if (nicknameKey(p.nickname) === key) return true;
    return false;
  }

  /** 지금 광장의 다른 사람들 (들어온 순서) */
  list(): { id: string; nickname: string }[] {
    return [...this.players].map(([id, p]) => ({ id, nickname: p.nickname }));
  }

  nickname(id: string): string {
    return this.players.get(id)?.nickname ?? '';
  }

  position(id: string): THREE.Vector3 | null {
    return this.players.get(id)?.snowman.root.position ?? null;
  }

  /** 탭한 곳에 있는 다른 사람 (가장 가까운 사람의 id) */
  pick(raycaster: THREE.Raycaster): { id: string; distance: number } | null {
    let best: { id: string; distance: number } | null = null;
    for (const [id, p] of this.players) {
      if (!p.snowman.root.visible) continue;
      const hit = raycaster.intersectObject(p.snowman.root, true)[0];
      if (hit && (!best || hit.distance < best.distance)) best = { id, distance: hit.distance };
    }
    return best;
  }

  /** 모두 숨기거나 다시 보이게 (눈꽃이와 사진 찍는 동안). 그 사이 들어온 사람도 숨긴다 */
  setAllHidden(hidden: boolean): void {
    this.allHidden = hidden;
    for (const p of this.players.values()) p.setHidden(hidden);
  }

  /** 이 사람들의 이름표만 숨긴다 (빈 배열이면 모두 보이게) */
  setTagsHidden(ids: readonly string[]): void {
    for (const [id, p] of this.players) p.setTagHidden(ids.includes(id));
  }

  /** 점프 포즈가 찍히는 순간 가장 높이 뜨도록 포즈 시간을 맞춘다 */
  syncPoseTime(ids: readonly string[], t: number): void {
    for (const id of ids) {
      const p = this.players.get(id);
      if (p) p.snowman.poseTime = t;
    }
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
      case 'states':
        // 묶음에는 내 상태도 있다 (모두에게 같은 메시지를 보내서). 모르는 id(나·막 나간 사람)는 건너뛴다
        for (const { id, s } of msg.list) this.players.get(id)?.setState(s);
        break;
      case 'look':
        this.players.get(msg.id)?.setLook(msg.nickname, msg.appearance);
        break;
    }
  }

  private add(info: PlayerInfo): void {
    this.players.get(info.id)?.dispose();
    const p = new RemotePlayer(this.scene, info);
    if (this.allHidden) p.setHidden(true);
    this.players.set(info.id, p);
  }

  /** 접속이 끊기면 모두 지운다 (다시 연결되면 welcome으로 새로 받는다) */
  clear(): void {
    for (const p of this.players.values()) p.dispose();
    this.players.clear();
  }

  private rideAnchor: RideAnchor | null = null;
  private merryAnchor: MerryAnchor | null = null;

  /** 대관람차 곤돌라 자리 구하는 함수 (main에서 연결) */
  setRideAnchor(anchor: RideAnchor): void {
    this.rideAnchor = anchor;
  }

  /** 회전목마 자리 구하는 함수 (main에서 연결) */
  setMerryAnchor(anchor: MerryAnchor): void {
    this.merryAnchor = anchor;
  }

  /** 다른 사람들이 올라타는 중이거나 타고 있는 회전목마 자리 */
  merryClaims(): { id: string; s: number }[] {
    const out: { id: string; s: number }[] = [];
    for (const [id, p] of this.players) if (p.merry) out.push({ id, s: p.merry.s });
    return out;
  }

  /** 다른 사람들이 예약했거나 타고 있는 곤돌라 */
  rideClaims(): { id: string; g: number }[] {
    const out: { id: string; g: number }[] = [];
    for (const [id, p] of this.players) if (p.ride) out.push({ id, g: p.ride.g });
    return out;
  }

  update(dt: number): void {
    for (const p of this.players.values()) p.update(dt, this.rideAnchor, this.merryAnchor);
  }
}
