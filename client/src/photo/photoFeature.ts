import * as THREE from 'three';
import type { ThirdPersonCamera, CameraView } from '../camera/thirdPersonCamera';
import type { NameTag } from '../character/nameTag';
import type { PlayerController } from '../character/playerController';
import type { Snowman, SnowmanPose } from '../character/snowman';
import { PHOTO, PHOTO_STUDIO } from '../constants';
import { makeInviteUrl, type InviteTarget } from '../invite';
import type { Profile } from '../profile/profile';
import { actionBar } from '../ui/actionBar';
import { flash, openPhotoPanel, openPhotoResult, PhotoCountdown } from '../ui/photoUi';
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
  onEnd?(): void;
}

export interface PhotoFeatureDeps {
  renderer: THREE.WebGLRenderer;
  studio: PhotoStudio;
  player: PlayerController;
  snowman: Snowman;
  nameTag: NameTag;
  cam: ThirdPersonCamera;
  ui: UiLock;
  getProfile(): Profile | null;
  /** 지금 있는 광장 번호 (초대 링크에 넣어 친구가 같은 광장으로 오게) */
  getRoom(): number;
}

type State = 'idle' | 'posing' | 'countdown' | 'armed' | 'capture' | 'result';

/**
 * 사진 찍기: 장소(PhotoSet)의 자리로 이동 → 포즈·(가능하면) 배경 눈 글씨 → 3·2·1
 * → 캔버스 캡처 → 폴라로이드 → 저장 / 친구 초대 링크.
 * 인생사진관은 사진 기기를 누르면, 다른 장소는 startAt()으로 시작한다.
 * 캡처는 렌더 직후(afterRender)에 해야 캔버스 내용이 남아 있다.
 */
export class PhotoFeature {
  private readonly button: HTMLButtonElement;
  private readonly snowText = new SnowText();
  private readonly hearts = new Hearts();
  private readonly countdown = new PhotoCountdown();
  private readonly studioSet: PhotoSet;
  private set: PhotoSet;
  private state: State = 'idle';
  private pose: SnowmanPose = 'wave';
  private text = '';
  private t = 0;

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
    this.set = this.studioSet;

    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'action-btn hidden';
    this.button.textContent = '📸 인생사진 찍기';
    this.button.addEventListener('click', () => this.startAt(this.studioSet));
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
    this.startAt(this.studioSet);
    return true;
  }

  /** 이 장소에서 사진 찍기 시작. 이미 UI가 잠겨 있으면 alreadyLocked=true로 넘긴다 */
  startAt(set: PhotoSet, alreadyLocked = false): void {
    if (this.state !== 'idle' || !this.d.getProfile()) return;
    if (!alreadyLocked && !this.d.ui.lock()) return;
    this.set = set;
    this.button.classList.add('hidden');
    this.d.player.setScripted(true);
    this.d.player.setPose(set.spot, set.facing, 0);
    this.d.nameTag.sprite.visible = false;
    if (set.focus) this.d.cam.setFocusTarget(set.focus);
    if (set.snowTextAnchor) {
      set.snowTextAnchor.add(this.snowText.object);
      if (this.text) this.snowText.setText(this.text);
    }
    set.onStart?.();
    this.applyPose(this.pose);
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
  }

  private openPanel(): void {
    this.state = 'posing';
    this.posingView(true);
    openPhotoPanel({
      pose: this.pose,
      text: this.text,
      allowText: !!this.set.snowTextAnchor,
      onPose: (p) => this.applyPose(p),
      onText: (text) => {
        this.text = text;
        this.snowText.setText(text);
      },
      onShoot: () => {
        this.posingView(false);
        this.state = 'countdown';
        this.t = 0;
      },
      onClose: () => this.release(),
    });
  }

  private release(): void {
    const set = this.set;
    this.state = 'idle';
    this.countdown.set(null);
    this.snowText.clear();
    this.snowText.object.removeFromParent();
    this.hearts.show(false);
    this.d.snowman.setPose(null);
    this.d.nameTag.sprite.visible = true;
    this.d.cam.setFocusTarget(null);
    this.d.player.setScripted(false);
    this.d.player.teleport(set.spot.x, set.spot.z, set.releaseFacing);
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
          // 점프는 가장 높이 뜬 순간에 찍히도록 다음 프레임 포즈 시간을 맞춘다
          if (this.pose === 'jump') this.d.snowman.poseTime = PHOTO.jumpApexTime;
          this.state = 'armed';
        }
        break;
      }
      case 'armed':
        this.state = 'capture';
        break;
    }

    const show = this.state === 'idle' && !this.d.ui.isBusy && !!this.d.getProfile() && this.kioskDistance() < PHOTO_STUDIO.interactRadius;
    this.button.classList.toggle('hidden', !show);
  }

  /** main 루프에서 renderer.render 바로 다음에 호출 */
  afterRender(): void {
    if (this.state !== 'capture') return;
    const shot = grabSquare(this.d.renderer.domElement);
    flash();
    this.state = 'result';
    const nickname = this.d.getProfile()?.nickname ?? '';
    const image = composePolaroid(shot, nickname, this.set.place);
    openPhotoResult({
      image,
      inviteUrl: makeInviteUrl(nickname, this.set.invite, this.d.getRoom()),
      inviteText: this.set.inviteText(nickname),
      onRetake: () => this.openPanel(),
      onClose: () => this.release(),
    });
  }
}
