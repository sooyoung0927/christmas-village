import { t } from '../i18n';
import { track } from '../net/metrics';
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
import { openFriendPicker, openStudioChoice, StudioInviteCard } from '../ui/studioUi';
import { showToast } from '../ui/toast';
import type { UiLock } from '../ui/uiLock';
import type { PhotoStudio } from '../world/photoStudio/studio';
import { Hearts } from './hearts';
import { composePolaroid, grabSquare } from './polaroid';
import { SnowText } from './snowText';

/** 사진 찍는 장소 하나 (사진관 배경판 앞, 소원 트리 앞 등) */
export interface PhotoSet {
  invite: InviteTarget;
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
  /** 같은 광장 다른 사람들 (같이 찍기 초대 목록) */
  players(): { id: string; nickname: string }[];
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
 * 사진관은 사진 기기를 누르면, 다른 장소는 startAt()으로 시작한다.
 *
 * 사진관은 광장 사람들과 같이 쓴다 (서버 plaza.ts가 기준):
 * - 기기를 누르면 "혼자 찍기 / 친구랑 같이 찍기". 누른 사람이 host
 * - 같이 찍기: 같은 광장 사람 목록에서 고르면 초대가 가고, 받으면 옆자리로 온다 (최대 4명)
 * - 누가 쓰는 중이면 앞사람이 다 찍은 뒤에 하라고 안내한다
 * - host가 찰칵을 누르면 같이 선 사람 모두 같은 순간 같은 구도로 각자 사진을 받는다
 * - 몇 명이든 무리 가운데가 사진관 가운데(카메라 정면)에 오도록 선다
 * 캡처는 렌더 직후(afterRender)에 해야 캔버스 내용이 남아 있다.
 */
export class PhotoFeature {
  private readonly button: HTMLButtonElement;
  private readonly snowText = new SnowText();
  private readonly hearts = new Hearts();
  private readonly countdown = new PhotoCountdown();
  private readonly frame = new PhotoFrame();
  private readonly inviteCard = new StudioInviteCard();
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
  /** 나를 초대한 사람 (대답 전) / 같이 찍기로 하고 서버 확인을 기다리는 중 */
  private invitedBy: string | null = null;
  private joining = false;
  private picker: { close(): void } | null = null;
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
      inviteText: (n) => t('studio.inviteText', { name: n }),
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
    this.button.textContent = t('btn.photo');
    this.button.addEventListener('click', () => this.tryStudio());
    actionBar().append(this.button);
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
    if (!id) return t('common.someone');
    if (id === this.d.net.myId()) return this.d.getProfile()?.nickname ?? '';
    return this.d.net.nickname(id) || t('common.someone');
  }

  /** 사진 기기를 눌렀을 때: 누가 쓰는 중이면 안내, 아니면 혼자 / 같이 고르기 */
  private tryStudio(): void {
    if (this.state !== 'idle' || !this.d.getProfile()) return;
    const net = this.d.net;
    const s = this.studio;
    if (net.isOnline() && s.host && s.host !== net.myId()) {
      showToast(t('studio.busy', { name: this.name(s.host) }));
      return;
    }
    if (!this.d.ui.lock()) return;
    this.button.classList.add('hidden');
    const begin = (group: boolean) => {
      // 고르는 사이 누가 먼저 들어왔으면
      if (net.isOnline() && this.studio.host && this.studio.host !== net.myId()) {
        this.d.ui.unlock();
        showToast(t('studio.beaten', { name: this.name(this.studio.host) }));
        return;
      }
      if (!net.isOnline()) {
        this.startAt(this.studioSet, true);
        return;
      }
      this.pendingEnter = true;
      net.send({ a: 'enter' });
      this.startAt(this.studioSet, true, 'host');
      if (group) this.openPicker();
    };
    openStudioChoice({
      canGroup: net.isOnline(),
      onSolo: () => begin(false),
      onGroup: () => begin(true),
      onClose: () => this.d.ui.unlock(),
    });
  }

  /** 같은 광장 사람 중에서 같이 찍을 사람 고르기 (이미 같이 섰거나 초대한 사람은 빼고) */
  private openPicker(): void {
    if (this.role !== 'host' || this.state !== 'posing') return;
    this.picker?.close();
    const s = this.studio;
    const taken = new Set([...s.members, ...s.invited, this.d.net.myId()]);
    const players = this.d.net.players().filter((p) => !taken.has(p.id));
    const max = Math.max(0, STUDIO_MAX - Math.max(1, s.members.length) - s.invited.length);
    this.picker = openFriendPicker({
      players,
      max,
      onInvite: (ids) => {
        this.picker = null;
        this.d.net.send({ a: 'invite', ids });
        showToast(t('studio.invitesSent', { names: ids.map((id) => this.name(id)).join(', ') }));
      },
      onClose: () => (this.picker = null),
    });
  }

  /** 누가 나를 같이 찍자고 초대했다 */
  private onInvited(from: string, nickname: string): void {
    // 다른 걸 하는 중이면 (게임·사진 등) 지금은 어렵다고 바로 답한다
    if (this.state !== 'idle' || this.d.ui.isBusy || !this.d.getProfile()) {
      this.d.net.send({ a: 'reply', ok: false });
      return;
    }
    this.invitedBy = from;
    this.inviteCard.show(nickname, (ok) => {
      this.invitedBy = null;
      if (ok && (this.state !== 'idle' || this.d.ui.isBusy)) {
        showToast(t('common.finishFirst'));
        ok = false;
      }
      this.joining = ok;
      this.d.net.send({ a: 'reply', ok });
    });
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
      case 'studioInvite':
        this.onInvited(msg.from, msg.nickname);
        break;
      case 'studioJoined':
        if (!this.joining) break;
        this.joining = false;
        if (msg.ok) {
          showToast(t('studio.arrived'));
          this.startAt(this.studioSet, false, 'member');
        } else showToast(t('studio.closed'));
        break;
      case 'studioReply':
        if (this.role !== 'host' || this.state === 'idle') break;
        showToast(msg.ok ? t('studio.joined', { name: msg.nickname }) : t('studio.declined', { name: msg.nickname }));
        break;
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

    // 초대한 사람이 그만뒀거나 초대가 시간이 지나 사라졌으면 카드를 닫는다
    if (this.invitedBy && !s.invited.includes(me)) {
      this.invitedBy = null;
      this.inviteCard.hide();
    }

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
      }
    }
  }

  /** 서버에서 내 자리가 없어졌다 (host가 나감 / 차례 넘김 / 동시에 누가 먼저 들어옴) */
  private sessionEnded(lostRace: boolean): void {
    const message = lostRace
      ? t('studio.endBeaten')
      : this.role === 'member'
        ? t('studio.endHostLeft')
        : t('studio.endTimeout');
    if (this.state === 'result') {
      this.sessionGone = true;
      showToast(message);
      return;
    }
    this.panel?.close();
    this.panel = null;
    this.picker?.close();
    this.picker = null;
    this.release(false);
    showToast(message);
  }

  /** 같이 선 사람 수·순서에 맞춰 내 자리를 정한다. 무리 가운데가 늘 사진관 가운데(카메라 정면) */
  private applyGroup(): void {
    const s = this.studio;
    const me = this.d.net.myId();
    const n = Math.max(1, s.members.length);
    const idx = Math.max(0, s.members.indexOf(me));
    const key = `${s.members.join(',')}|${s.text}`;
    if (key !== this.groupKey) {
      this.groupKey = key;
      const set = this.set;
      // n명이면 가운데를 기준으로 좌우 대칭: 2명 ±0.5칸, 3명 -1·0·+1칸 …
      this.mySpot.copy(set.spot).addScaledVector(this.studioRight, (idx - (n - 1) / 2) * PHOTO.groupGap);
      this.d.player.setPose(this.mySpot, set.facing, 0);
      this.d.cam.setFocusTarget(set.spot);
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
    if (this.role === 'member') return t('studio.memberNote', { host: this.name(s.host), names });
    if (this.role === 'host') {
      const waiting = s.invited.length ? t('studio.waiting', { names: s.invited.map((id) => this.name(id)).join(', ') }) : '';
      return n > 1 || waiting ? t('studio.together', { names, n, max: STUDIO_MAX, waiting }) : '';
    }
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
    this.d.nameTag.anchor.visible = false;
    this.d.cam.setPhotoFov(PHOTO.fov);
    if (set.focus) this.d.cam.setFocusTarget(set.focus);
    if (set.snowTextAnchor) {
      set.snowTextAnchor.add(this.snowText.object);
    }
    set.onStart?.();
    this.applyPose(this.pose);
    this.state = 'posing';
    if (role !== 'solo') {
      this.applyGroup();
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
      onInvite: this.role === 'host' ? () => this.openPicker() : undefined,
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
    this.picker?.close();
    this.picker = null;
    this.d.remotes.setTagsHidden([]);
    this.frame.show(false);
    this.countdown.set(null);
    this.text = '';
    this.snowText.clear();
    this.snowText.object.removeFromParent();
    this.hearts.show(false);
    this.d.snowman.setPose(null);
    this.d.nameTag.anchor.visible = true;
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

    const show = this.state === 'idle' && !this.d.ui.isBusy && !!this.d.getProfile() && this.kioskDistance() < PHOTO_STUDIO.interactRadius;
    if (show) {
      const busy = this.d.net.isOnline() && !!this.studio.host;
      const label = busy ? t('btn.photoBusy') : t('btn.photo');
      if (this.button.textContent !== label) this.button.textContent = label;
    }
    this.button.classList.toggle('hidden', !show);
  }

  /** main 루프에서 renderer.render 바로 다음에 호출 */
  afterRender(): void {
    if (this.state !== 'capture') return;
    const shot = grabSquare(this.d.renderer.domElement);
    track('photo');
    flash();
    this.frame.show(false);
    this.state = 'result';
    const nickname = this.d.getProfile()?.nickname ?? '';
    const names = this.role === 'solo' ? nickname : this.studio.members.map((id) => this.name(id)).join(' · ');
    const image = composePolaroid(shot, names);
    openPhotoResult({
      image,
      inviteUrl: makeInviteUrl(nickname, this.set.invite, this.d.getRoom()),
      inviteText: this.set.inviteText(nickname),
      onRetake: () => {
        // 배경 눈 글씨는 한 장에 한 번: 다시 찍을 땐 지운 채로 시작
        if (this.text) {
          this.setSnowText('');
          if (this.role === 'host' && !this.sessionGone) this.d.net.send({ a: 'text', text: '' });
        }
        this.openPanel();
      },
      onClose: () => this.release(!this.sessionGone),
    });
  }
}
