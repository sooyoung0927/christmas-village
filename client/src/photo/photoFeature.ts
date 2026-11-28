import * as THREE from 'three';
import { EMPTY_STUDIO, STUDIO_MAX, type ServerMessage, type StudioAction, type StudioState } from '../../../shared/plaza';
import type { ThirdPersonCamera, CameraView } from '../camera/thirdPersonCamera';
import type { NameTag } from '../character/nameTag';
import type { PlayerController } from '../character/playerController';
import type { Snowman, SnowmanPose } from '../character/snowman';
import { PHOTO, PHOTO_STUDIO } from '../constants';
import { makeInviteUrl, type InviteTarget } from '../invite';
import type { Profile } from '../profile/profile';
import { actionBar } from '../ui/actionBar';
import { flash, openPhotoPanel, openPhotoResult, PhotoCountdown, PhotoFrame } from '../ui/photoUi';
import { openStudioBusy, StudioQueueBanner, StudioRequests, type StudioBusyCard } from '../ui/studioUi';
import { showToast } from '../ui/toast';
import type { UiLock } from '../ui/uiLock';
import type { PhotoStudio } from '../world/photoStudio/studio';
import { Hearts } from './hearts';
import { composePolaroid, grabSquare } from './polaroid';
import { SnowText } from './snowText';

/** 사진 찍는 장소 하나 (인생사진관 배경판 앞, 소원 트리 앞 등) */
export interface PhotoSet {
  invite: InviteTarget;
  /** 폴라로이드 아래에 적는 장소 이름 */
  place: string;
  inviteText(nickname: string): string;
  /** 서는 자리 (월드)와 바라보는 방향 (카메라 쪽) */
  spot: THREE.Vector3;
  facing: number;
  /** 카메라 시점 (yaw는 facing으로 정해진다) */
  view: Omit<CameraView, 'yaw' | 'screenOffsetY'>;
  /** 있으면 플레이어 대신 이 점을 바라본다 (예: 옆에 선 NPC와 함께 가운데 맞추기) */
  focus?: THREE.Vector3;
  /** 배경에 눈 글씨를 쓸 수 있는 곳이면 기준점 */
  snowTextAnchor?: THREE.Object3D;
  /** 끝난 뒤 서 있을 방향 (등 뒤 카메라가 벽 너머로 가지 않게) */
  releaseFacing: number;
  onStart?(): void;
  /** 포즈를 고를 때마다 (같이 선 NPC가 따라 하게) */
  onPose?(pose: SnowmanPose): void;
  /** 찍히기 바로 전 프레임 (포즈 시간 맞추기) */
  onArm?(): void;
  onEnd?(): void;
}

/** 광장 서버와 사진관 사용 상태를 주고받는 통로 */
export interface StudioNet {
  isOnline(): boolean;
  myId(): string;
  send(action: StudioAction): void;
  /** 같은 광장 다른 사람 닉네임 */
  nickname(id: string): string;
}

/** 같이 찍는 다른 사람 눈사람 조절 */
export interface PhotoRemotes {
  setTagsHidden(ids: readonly string[]): void;
  syncPoseTime(ids: readonly string[], t: number): void;
}

export interface PhotoFeatureDeps {
  renderer: THREE.WebGLRenderer;
  studio: PhotoStudio;
  player: PlayerController;
  snowman: Snowman;
  nameTag: NameTag;
  cam: ThirdPersonCamera;
  ui: UiLock;
  net: StudioNet;
  remotes: PhotoRemotes;
  getProfile(): Profile | null;
  /** 지금 있는 광장 번호 (초대 링크에 넣어 친구가 같은 광장으로 오게) */
  getRoom(): number;
}

type State = 'idle' | 'posing' | 'countdown' | 'armed' | 'capture' | 'result';
/** solo: 혼자 (오프라인·트리 앞), host: 사진관 기기를 누른 사람(찰칵 담당), member: 같이 선 사람 */
type Role = 'solo' | 'host' | 'member';

/**
 * 사진 찍기: 장소(PhotoSet)의 자리로 이동 → 포즈·(가능하면) 배경 눈 글씨 → 3·2·1
 * → 캔버스 캡처 → 폴라로이드 → 저장 / 친구 초대 링크.
 * 인생사진관은 사진 기기를 누르면, 다른 장소는 startAt()으로 시작한다.
 *
 * 인생사진관은 광장 사람들과 같이 쓴다 (서버 plaza.ts가 기준):
 * - 비어 있으면 누른 사람이 host. 누가 쓰는 중이면 "같이 찍자고 하기"(host가 받아 주면 옆자리) 또는 "줄 서기"
 * - host가 찰칵을 누르면 같이 선 사람 모두 같은 순간 같은 구도로 각자 사진을 받는다
 * - host가 나가면 끝나고, 줄 맨 앞 사람 차례가 된다
 * 캡처는 렌더 직후(afterRender)에 해야 캔버스 내용이 남아 있다.
 */
export class PhotoFeature {
  private readonly button: HTMLButtonElement;
  private readonly snowText = new SnowText();
  private readonly hearts = new Hearts();
  private readonly countdown = new PhotoCountdown();
  private readonly frame = new PhotoFrame();
  private readonly requests = new StudioRequests();
  private readonly queueBanner: StudioQueueBanner;
  private readonly studioSet: PhotoSet;
  /** 사진관 자리 옆으로 늘어서는 방향 (카메라에서 봤을 때 오른쪽) */
  private readonly studioRight: THREE.Vector3;
  private set: PhotoSet;
  private state: State = 'idle';
  private role: Role = 'solo';
  private pose: SnowmanPose = 'wave';
  private text = '';
  private t = 0;
  /** 내가 서는 자리 (같이 찍으면 순서대로 옆자리) */
  private mySpot = new THREE.Vector3();
  private panel: ReturnType<typeof openPhotoPanel> | null = null;

  private studio: StudioState = EMPTY_STUDIO;
  /** 같이 찍자고 묻는 중 / 줄 서서 기다리는 중 */
  private waiting: 'none' | 'asking' | 'queue' = 'none';
  private busyCard: StudioBusyCard | null = null;
  /** enter를 보냈지만 서버 상태에 아직 안 나타남 */
  private pendingEnter = false;
  /** 결과 화면을 보는 사이 사진관 사용이 끝남 → 다시 찍기 대신 끝내기 */
  private sessionGone = false;
  private groupKey = '';

  constructor(private readonly d: PhotoFeatureDeps) {
    d.snowman.root.add(this.hearts.object);
    const s = d.studio;
    this.studioSet = {
      invite: 'studio',
      place: '인생사진관 📸',
      inviteText: (n) => `${n}님이 크리스마스 마을 인생사진관에 초대했어요! 같이 사진 찍어요 📸🎄`,
      spot: s.photoSpot,
      facing: s.facing,
      view: PHOTO.camera,
      snowTextAnchor: s.snowTextAnchor,
      // 배경판 쪽을 보게 돌려서, 등 뒤 카메라가 뒷벽 밖이 아니라 출입구 쪽에서 들여다보게 한다
      releaseFacing: s.facing + Math.PI,
    };
    this.studioRight = new THREE.Vector3(Math.cos(s.facing), 0, -Math.sin(s.facing));
    this.set = this.studioSet;

    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'action-btn hidden';
    this.button.textContent = '📸 인생사진 찍기';
    this.button.addEventListener('click', () => this.tryStudio());
    actionBar().append(this.button);

    this.queueBanner = new StudioQueueBanner(() => this.leaveQueue('줄에서 나왔어요'));
  }

  /** 사진 기기까지 거리 */
  private kioskDistance(): number {
    const p = this.d.player.position;
    const k = this.d.studio.kioskPosition;
    return Math.hypot(p.x - k.x, p.z - k.z);
  }

  /** 사진 기기를 탭하면 시작하고 true */
  handleTap(raycaster: THREE.Raycaster): boolean {
    if (this.state !== 'idle' || this.d.ui.isBusy || !this.d.getProfile()) return false;
    if (!raycaster.intersectObjects(this.d.studio.kioskMeshes, false).length) return false;
    if (this.kioskDistance() > PHOTO_STUDIO.tapRadius) return false;
    this.tryStudio();
    return true;
  }

  private name(id: string | null): string {
    if (!id) return '누군가';
    if (id === this.d.net.myId()) return this.d.getProfile()?.nickname ?? '';
    return this.d.net.nickname(id) || '누군가';
  }

  /** 사진 기기를 눌렀을 때: 비었으면 바로, 누가 쓰는 중이면 같이 찍기 / 줄 서기 */
  private tryStudio(): void {
    if (this.state !== 'idle' || !this.d.getProfile()) return;
    if (this.waiting === 'queue') {
      showToast('줄 서서 기다리는 중이에요. 차례가 되면 바로 시작해요');
      return;
    }
    const net = this.d.net;
    if (!net.isOnline()) {
      this.startAt(this.studioSet);
      return;
    }
    const s = this.studio;
    if (!s.host && s.queue.length === 0) {
      this.pendingEnter = true;
      net.send({ a: 'enter' });
      this.startAt(this.studioSet, false, 'host');
      return;
    }
    if (!this.d.ui.lock()) return;
    this.button.classList.add('hidden');
    this.busyCard = openStudioBusy({
      hostName: this.name(s.host),
      count: s.members.length,
      queued: s.queue.length,
      onAsk: () => {
        this.waiting = 'asking';
        net.send({ a: 'ask' });
      },
      onCancelAsk: () => {
        this.waiting = 'none';
        net.send({ a: 'leave' });
      },
      onQueue: () => {
        this.busyCard = null;
        this.d.ui.unlock();
        this.joinQueue();
      },
      onClose: () => {
        this.busyCard = null;
        if (this.waiting === 'asking') net.send({ a: 'leave' });
        this.waiting = 'none';
        this.d.ui.unlock();
      },
    });
  }

  /** 줄 서기: 사진관 앞에서 기다린다 (돌아다녀도 되지만 멀리 가면 줄에서 빠진다) */
  private joinQueue(): void {
    if (this.waiting === 'asking') this.d.net.send({ a: 'leave' });
    this.waiting = 'queue';
    this.d.net.send({ a: 'queue' });
    const s = this.d.studio;
    this.d.player.teleport(s.entrance.x, s.entrance.z, s.entranceFacing);
    this.d.cam.resetView(s.entranceFacing + Math.PI);
    this.queueBanner.show(this.studio.queue.length + 1);
  }

  private leaveQueue(message: string): void {
    if (this.waiting !== 'queue') return;
    this.waiting = 'none';
    this.queueBanner.hide();
    this.d.net.send({ a: 'leave' });
    showToast(message);
  }

  /** 줄 맨 앞이었는데 사진관이 비어서 내 차례 (서버가 이미 host로 정했다) */
  private myTurn(): void {
    this.waiting = 'none';
    this.queueBanner.hide();
    if (this.state !== 'idle' || this.d.ui.isBusy || !this.d.getProfile()) {
      this.d.net.send({ a: 'leave' });
      showToast('사진관 차례가 왔지만 다른 걸 하는 중이라 다음 사람에게 넘겼어요');
      return;
    }
    showToast('📸 차례가 됐어요! 포즈를 골라 보세요');
    this.startAt(this.studioSet, false, 'host');
  }

  /** 광장 서버 메시지 (main에서 모두 넘겨준다) */
  handleNet(msg: ServerMessage): void {
    switch (msg.t) {
      case 'welcome':
        this.onStudio(msg.studio);
        break;
      case 'studio':
        this.onStudio(msg.s);
        break;
      case 'studioAsk':
        if (this.role === 'host' && this.state !== 'idle') {
          this.requests.add(msg.id, msg.nickname, (ok) => this.d.net.send({ a: 'answer', id: msg.id, ok }));
        } else this.d.net.send({ a: 'answer', id: msg.id, ok: false });
        break;
      case 'studioAnswer': {
        if (this.waiting !== 'asking') break;
        this.waiting = 'none';
        const card = this.busyCard;
        if (msg.ok && card) {
          card.answered(true);
          this.busyCard = null;
          this.startAt(this.studioSet, true, 'member');
        } else card?.answered(false);
        break;
      }
      case 'studioShoot':
        if (this.role !== 'solo' && this.state === 'posing') {
          this.panel?.close();
          this.beginCountdown();
        }
        break;
      case 'error':
        // 배경 글씨가 금칙어로 거절됐으면 서버에 있는 글씨로 되돌린다
        if (this.role === 'host' && this.text !== this.studio.text) this.setSnowText(this.studio.text);
        break;
    }
  }

  private onStudio(s: StudioState): void {
    this.studio = s;
    const me = this.d.net.myId();

    if (this.role !== 'solo' && this.state !== 'idle') {
      if (!s.members.includes(me)) {
        // enter가 아직 처리되기 전에 온 상태면 무시
        if (this.pendingEnter && !s.host) return;
        const lost = this.pendingEnter;
        this.pendingEnter = false;
        this.sessionEnded(lost);
      } else {
        this.pendingEnter = false;
        this.applyGroup();
        // 꽉 차면 남은 요청은 거절
        if (this.role === 'host' && s.members.length >= STUDIO_MAX) {
          for (const id of this.requests.ids()) this.d.net.send({ a: 'answer', id, ok: false });
          this.requests.clear();
        }
      }
    }

    if (this.waiting === 'queue') {
      if (s.host === me) this.myTurn();
      else {
        const i = s.queue.indexOf(me);
        if (i < 0) {
          this.waiting = 'none';
          this.queueBanner.hide();
        } else this.queueBanner.show(i + 1);
      }
    }
  }

  /** 서버에서 내 자리가 없어졌다 (host가 나감 / 차례 넘김 / 동시에 누가 먼저 들어옴) */
  private sessionEnded(lostRace: boolean): void {
    const message = lostRace
      ? '다른 분이 한발 먼저 사진관에 들어왔어요. 기기를 다시 눌러 같이 찍자고 해 보세요'
      : this.role === 'member'
        ? '찍는 분이 나가서 사진 찍기가 끝났어요'
        : '기다리는 분이 있어서 다음 차례로 넘겼어요';
    if (this.state === 'result') {
      this.sessionGone = true;
      showToast(message);
      return;
    }
    this.panel?.close();
    this.panel = null;
    this.release(false);
    showToast(message);
  }

  /** 같이 선 사람 수·순서에 맞춰 내 자리와 카메라 가운데를 정한다 */
  private applyGroup(): void {
    const s = this.studio;
    const me = this.d.net.myId();
    const n = Math.max(1, s.members.length);
    const idx = Math.max(0, s.members.indexOf(me));
    const key = `${s.members.join(',')}|${s.text}`;
    if (key !== this.groupKey) {
      this.groupKey = key;
      const slots = PHOTO.groupSlots.slice(0, n);
      const mean = slots.reduce((a, b) => a + b, 0) / slots.length;
      const set = this.set;
      this.mySpot.copy(set.spot).addScaledVector(this.studioRight, (slots[idx] ?? 0) * PHOTO.groupGap);
      this.d.player.setPose(this.mySpot, set.facing, 0);
      this.d.cam.setFocusTarget(set.spot.clone().addScaledVector(this.studioRight, mean * PHOTO.groupGap));
      this.d.remotes.setTagsHidden(s.members.filter((id) => id !== me));
      // 배경 글씨는 찍는 사람 것 (서버가 금칙어 검사한 것)
      if (this.role === 'member' && s.text !== this.text) this.setSnowText(s.text);
    }
    this.panel?.setNote(this.noteText());
  }

  private noteText(): string {
    const s = this.studio;
    const n = s.members.length;
    const names = s.members.map((id) => this.name(id)).join(', ');
    if (this.role === 'member') return `📸 찰칵은 ${this.name(s.host)}님이 눌러요 · 함께 ${names}`;
    if (this.role === 'host') return n > 1 ? `함께 찍어요: ${names} (${n}/${STUDIO_MAX})` : '다른 사람이 같이 찍자고 하면 화면 위에 알림이 떠요';
    return '';
  }

  private setSnowText(text: string): void {
    this.text = text;
    this.snowText.setText(text);
    this.panel?.setText(text);
  }

  /** 이 장소에서 사진 찍기 시작. 이미 UI가 잠겨 있으면 alreadyLocked=true로 넘긴다 */
  startAt(set: PhotoSet, alreadyLocked = false, role: Role = 'solo'): void {
    if (this.state !== 'idle' || !this.d.getProfile()) return;
    if (!alreadyLocked && !this.d.ui.lock()) {
      if (role !== 'solo') this.d.net.send({ a: 'leave' });
      return;
    }
    this.set = set;
    this.role = role;
    this.sessionGone = false;
    this.groupKey = '';
    this.button.classList.add('hidden');
    this.d.player.setScripted(true);
    this.mySpot.copy(set.spot);
    this.d.player.setPose(set.spot, set.facing, 0);
    this.d.nameTag.sprite.visible = false;
    this.d.cam.setPhotoFov(PHOTO.fov);
    if (set.focus) this.d.cam.setFocusTarget(set.focus);
    if (set.snowTextAnchor) {
      set.snowTextAnchor.add(this.snowText.object);
      if (role === 'member') this.text = '';
      if (this.text) this.snowText.setText(this.text);
    }
    set.onStart?.();
    this.applyPose(this.pose);
    this.state = 'posing';
    if (role !== 'solo') {
      this.applyGroup();
      // host는 지난번에 쓴 글씨를 다시 올린다
      if (role === 'host' && this.text) this.d.net.send({ a: 'text', text: this.text });
    }
    this.openPanel();
  }

  /** posing=true면 아래 패널을 피해 눈사람을 화면 위쪽에, false면 사진 구도(가운데) */
  private posingView(posing: boolean): void {
    this.d.cam.setView({ yaw: this.set.facing, ...this.set.view, screenOffsetY: posing ? PHOTO.posingScreenOffset : 0 });
  }

  private applyPose(p: SnowmanPose): void {
    this.pose = p;
    this.d.snowman.setPose(p);
    this.hearts.show(p === 'heart', this.d.snowman.height);
    this.set.onPose?.(p);
  }

  private openPanel(): void {
    if (this.sessionGone) {
      this.release(false);
      return;
    }
    this.state = 'posing';
    this.frame.show(false);
    this.posingView(true);
    const member = this.role === 'member';
    this.panel = openPhotoPanel({
      pose: this.pose,
      text: this.text,
      allowText: !!this.set.snowTextAnchor && !member,
      canShoot: !member,
      note: this.noteText(),
      onPose: (p) => this.applyPose(p),
      onText: (text) => {
        this.setSnowText(text);
        if (this.role === 'host') this.d.net.send({ a: 'text', text });
      },
      onShoot: () => {
        this.panel = null;
        if (this.role === 'host') this.d.net.send({ a: 'shoot' });
        this.beginCountdown();
      },
      onClose: () => {
        this.panel = null;
        this.release();
      },
    });
  }

  private beginCountdown(): void {
    this.panel = null;
    this.posingView(false);
    this.frame.show(true);
    this.state = 'countdown';
    this.t = 0;
  }

  /** sendLeave=false: 서버가 이미 정리한 경우 */
  private release(sendLeave = true): void {
    const set = this.set;
    if (this.role !== 'solo' && sendLeave) this.d.net.send({ a: 'leave' });
    this.state = 'idle';
    this.role = 'solo';
    this.pendingEnter = false;
    this.sessionGone = false;
    this.groupKey = '';
    this.requests.clear();
    this.d.remotes.setTagsHidden([]);
    this.frame.show(false);
    this.countdown.set(null);
    this.snowText.clear();
    this.snowText.object.removeFromParent();
    this.hearts.show(false);
    this.d.snowman.setPose(null);
    this.d.nameTag.sprite.visible = true;
    this.d.cam.setFocusTarget(null);
    this.d.cam.setPhotoFov(null);
    this.d.player.setScripted(false);
    this.d.player.teleport(this.mySpot.x, this.mySpot.z, set.releaseFacing);
    this.d.cam.resetView(set.releaseFacing + Math.PI);
    set.onEnd?.();
    this.d.ui.unlock();
  }

  update(dt: number): void {
    this.snowText.update(dt);
    this.hearts.update(dt);

    switch (this.state) {
      case 'countdown': {
        this.t += dt;
        const left = PHOTO.countdown - this.t;
        this.countdown.set(left > 0 ? String(Math.ceil(left)) : null);
        if (left <= 0) {
          // 점프는 가장 높이 뜬 순간에 찍히도록 다음 프레임 포즈 시간을 맞춘다 (같이 선 사람·NPC도)
          if (this.pose === 'jump') this.d.snowman.poseTime = PHOTO.jumpApexTime;
          const me = this.d.net.myId();
          if (this.role !== 'solo') this.d.remotes.syncPoseTime(this.studio.members.filter((id) => id !== me), PHOTO.jumpApexTime);
          this.set.onArm?.();
          this.state = 'armed';
        }
        break;
      }
      case 'armed':
        this.state = 'capture';
        break;
    }

    // 줄 서 있다가 멀리 가면 줄에서 뺀다
    if (this.waiting === 'queue') {
      const p = this.d.player.position;
      const e = this.d.studio.entrance;
      if (Math.hypot(p.x - e.x, p.z - e.z) > PHOTO_STUDIO.queueLeaveRadius) this.leaveQueue('사진관에서 멀어져서 줄에서 빠졌어요');
    }

    const show = this.state === 'idle' && this.waiting === 'none' && !this.d.ui.isBusy && !!this.d.getProfile() && this.kioskDistance() < PHOTO_STUDIO.interactRadius;
    if (show) {
      const busy = this.d.net.isOnline() && (!!this.studio.host || this.studio.queue.length > 0);
      const label = busy ? '📸 인생사진 찍기 (사용 중)' : '📸 인생사진 찍기';
      if (this.button.textContent !== label) this.button.textContent = label;
    }
    this.button.classList.toggle('hidden', !show);
  }

  /** main 루프에서 renderer.render 바로 다음에 호출 */
  afterRender(): void {
    if (this.state !== 'capture') return;
    const shot = grabSquare(this.d.renderer.domElement);
    flash();
    this.frame.show(false);
    this.state = 'result';
    const nickname = this.d.getProfile()?.nickname ?? '';
    const names = this.role === 'solo' ? nickname : this.studio.members.map((id) => this.name(id)).join(' · ');
    const image = composePolaroid(shot, names, this.set.place);
    openPhotoResult({
      image,
      inviteUrl: makeInviteUrl(nickname, this.set.invite, this.d.getRoom()),
      inviteText: this.set.inviteText(nickname),
      onRetake: () => this.openPanel(),
      onClose: () => this.release(!this.sessionGone),
    });
  }
}
