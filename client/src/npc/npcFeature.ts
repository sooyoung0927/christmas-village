import { type Key, t } from '../i18n';
import { track } from '../net/metrics';
import * as THREE from 'three';
import { NameTag } from '../character/nameTag';
import type { PlayerController } from '../character/playerController';
import { Snowman } from '../character/snowman';
import { NPC, PHOTO, TREE } from '../constants';
import { Hearts } from '../photo/hearts';
import type { CircleCollider } from '../core/collision';
import type { PhotoFeature, PhotoSet } from '../photo/photoFeature';
import { createActionButton } from '../ui/actionBar';
import { openNpcMenu, openNpcTalk } from '../ui/npcUi';
import type { UiLock } from '../ui/uiLock';

export interface NpcFeatureDeps {
  scene: THREE.Scene;
  player: PlayerController;
  photo: PhotoFeature;
  ui: UiLock;
  canStart(): boolean;
  /** 같이 사진 찍는 동안 다른 사람(원격 눈사람)을 숨기거나 다시 보이게 */
  setOthersHidden(hidden: boolean): void;
}

/**
 * 트리 앞에 서 있는 눈사람 NPC "눈꽃이".
 * 누르면(또는 가까이서 버튼) 대화하기 / 트리 앞에서 같이 사진 찍기를 고른다.
 * 평소엔 가끔 손을 흔들고, 플레이어가 가까이 오면 그쪽으로 몸을 돌린다.
 */
export class NpcFeature {
  readonly collider: CircleCollider;
  private readonly snowman = new Snowman({ tiers: NPC.appearance.tiers, accessories: [...NPC.appearance.accessories] });
  private readonly nameTag = new NameTag();
  private readonly hearts = new Hearts();
  private readonly button: HTMLButtonElement;
  private readonly home = new THREE.Vector3(NPC.position.x, 0, NPC.position.z);
  /** 같이 사진 찍기 장소 (트리를 배경으로 눈꽃이 옆) */
  readonly photoSet: PhotoSet;
  private facing: number = NPC.facing;
  private targetFacing: number = NPC.facing;
  private waveTimer = 0;
  private waving = false;
  /** 사진 찍는 동안은 정면을 보며 계속 손 흔들기 */
  private posing = false;
  private lastLine = -1;

  constructor(private readonly d: NpcFeatureDeps) {
    const root = this.snowman.root;
    root.position.copy(this.home);
    root.scale.setScalar(NPC.scale);
    root.rotation.y = this.facing;
    this.nameTag.setText(t('npc.name'), 'snowman');
    this.nameTag.setAlwaysOnTop(true);
    this.nameTag.setHeight(this.snowman.height);
    root.add(this.nameTag.anchor, this.hearts.object);
    d.scene.add(root);
    this.collider = { x: this.home.x, z: this.home.z, radius: NPC.colliderRadius };

    // 트리 → (둘의 가운데) 방향을 바라보고 찍어서 트리가 둘 뒤 가운데 오게 한다.
    // 플레이어는 카메라 쪽에서 봤을 때 눈꽃이 오른쪽에 선다
    const f0 = Math.atan2(this.home.x - TREE.position.x, this.home.z - TREE.position.z);
    const right0 = new THREE.Vector3(Math.cos(f0), 0, -Math.sin(f0));
    const mid0 = this.home.clone().addScaledVector(right0, NPC.photo.sideGap / 2);
    const f = Math.atan2(mid0.x - TREE.position.x, mid0.z - TREE.position.z);
    const right = new THREE.Vector3(Math.cos(f), 0, -Math.sin(f));
    const spot = this.home.clone().addScaledVector(right, NPC.photo.sideGap);
    this.photoSet = {
      invite: 'tree',
      inviteText: (n) => t('npc.inviteText', { name: n, npc: t('npc.name') }),
      spot,
      facing: f,
      view: NPC.photo.view,
      // 둘의 가운데를 바라본다
      focus: this.home.clone().lerp(spot, 0.5),
      releaseFacing: f + Math.PI,
      onStart: () => {
        this.posing = true;
        this.nameTag.anchor.visible = false;
        this.d.setOthersHidden(true);
        this.targetFacing = f;
        this.snowman.setPose('wave');
      },
      // 플레이어가 고른 포즈를 눈꽃이도 따라 한다
      onPose: (pose) => {
        this.snowman.setPose(pose);
        this.hearts.show(pose === 'heart', this.snowman.height);
      },
      // 점프는 플레이어와 같은 순간 가장 높이
      onArm: () => {
        this.snowman.poseTime = PHOTO.jumpApexTime;
      },
      onEnd: () => {
        this.posing = false;
        this.nameTag.anchor.visible = true;
        this.d.setOthersHidden(false);
        this.snowman.setPose(null);
        this.hearts.show(false);
      },
    };

    this.button = createActionButton(t('btn.npcTalk', { name: t('npc.name') }), () => this.open());
  }

  /** 초대 링크(tree)로 왔을 때 설 자리: 사진 자리 앞쪽, 눈꽃이를 바라보며 */
  get arrival(): { x: number; z: number; facing: number } {
    const f = this.photoSet.facing;
    const p = this.photoSet.spot.clone().add(new THREE.Vector3(Math.sin(f), 0, Math.cos(f)).multiplyScalar(2.5));
    return { x: p.x, z: p.z, facing: Math.atan2(this.home.x - p.x, this.home.z - p.z) };
  }

  private distance(): number {
    const p = this.d.player.position;
    return Math.hypot(p.x - this.home.x, p.z - this.home.z);
  }

  /** NPC를 탭하면 말 걸기 */
  handleTap(raycaster: THREE.Raycaster): boolean {
    if (this.d.ui.isBusy || !this.d.canStart() || this.distance() > NPC.tapRadius) return false;
    if (!raycaster.intersectObject(this.snowman.root, true).length) return false;
    this.open();
    return true;
  }

  private open(): void {
    if (!this.d.ui.lock()) return;
    this.button.classList.add('hidden');
    this.lookAtPlayer();
    openNpcMenu({
      onTalk: () => this.talk(),
      onPhoto: () => this.d.photo.startAt(this.photoSet, true),
      onClose: () => this.d.ui.unlock(),
    });
  }

  private talk(): void {
    track('npc');
    openNpcTalk({
      nextLine: () => {
        let i = Math.floor(Math.random() * NPC.lineCount);
        if (i === this.lastLine) i = (i + 1) % NPC.lineCount;
        this.lastLine = i;
        this.snowman.setPose('wave');
        this.waving = true;
        this.waveTimer = 0;
        return t(`npc.line.${i}` as Key);
      },
      onClose: () => this.d.ui.unlock(),
    });
  }

  private lookAtPlayer(): void {
    const p = this.d.player.position;
    this.targetFacing = Math.atan2(p.x - this.home.x, p.z - this.home.z);
  }

  update(dt: number): void {
    // 평소: 가끔 손 흔들기, 가까이 오면 바라보기
    if (!this.posing) {
      this.waveTimer += dt;
      if (this.waving && this.waveTimer > NPC.waveDuration) {
        this.waving = false;
        this.waveTimer = 0;
        this.snowman.setPose(null);
      } else if (!this.waving && this.waveTimer > NPC.waveEvery) {
        this.waving = true;
        this.waveTimer = 0;
        this.snowman.setPose('wave');
      }
      if (!this.d.ui.isBusy) {
        if (this.distance() < NPC.lookRadius) this.lookAtPlayer();
        else this.targetFacing = NPC.facing;
      }
    }
    const diff = Math.atan2(Math.sin(this.targetFacing - this.facing), Math.cos(this.targetFacing - this.facing));
    this.facing += diff * (1 - Math.exp(-NPC.turnSpeed * dt));
    this.snowman.root.rotation.y = this.facing;
    this.snowman.animate(dt, 0, true);
    this.hearts.update(dt);

    const show = !this.d.ui.isBusy && this.d.canStart() && this.distance() < NPC.interactRadius;
    this.button.classList.toggle('hidden', !show);
  }
}
