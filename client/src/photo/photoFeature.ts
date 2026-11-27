import * as THREE from 'three';
import type { ThirdPersonCamera } from '../camera/thirdPersonCamera';
import type { NameTag } from '../character/nameTag';
import type { PlayerController } from '../character/playerController';
import type { Snowman, SnowmanPose } from '../character/snowman';
import { PHOTO, PHOTO_STUDIO } from '../constants';
import { makeInviteUrl } from '../invite';
import type { Profile } from '../profile/profile';
import { flash, openPhotoPanel, openPhotoResult, PhotoCountdown } from '../ui/photoUi';
import type { UiLock } from '../ui/uiLock';
import type { PhotoStudio } from '../world/photoStudio/studio';
import { Hearts } from './hearts';
import { composePolaroid, grabSquare } from './polaroid';
import { SnowText } from './snowText';
import { actionBar } from '../ui/actionBar';

export interface PhotoFeatureDeps {
  renderer: THREE.WebGLRenderer;
  studio: PhotoStudio;
  player: PlayerController;
  snowman: Snowman;
  nameTag: NameTag;
  cam: ThirdPersonCamera;
  ui: UiLock;
  getProfile(): Profile | null;
}

type State = 'idle' | 'posing' | 'countdown' | 'armed' | 'capture' | 'result';

/**
 * 인생사진관: 사진 기기를 누르면 → 배경판 앞 자리로 이동 → 포즈·배경 눈 글씨 고르기 → 3·2·1
 * → 캔버스 캡처 → 폴라로이드 → 저장 / 친구 초대 링크.
 * 캡처는 렌더 직후(afterRender)에 해야 캔버스 내용이 남아 있다.
 */
export class PhotoFeature {
  private readonly button: HTMLButtonElement;
  private readonly snowText = new SnowText();
  private readonly hearts = new Hearts();
  private readonly countdown = new PhotoCountdown();
  private state: State = 'idle';
  private pose: SnowmanPose = 'wave';
  private text = '';
  private t = 0;

  constructor(private readonly d: PhotoFeatureDeps) {
    d.studio.snowTextAnchor.add(this.snowText.object);
    d.snowman.root.add(this.hearts.object);

    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'action-btn hidden';
    this.button.textContent = '📸 인생사진 찍기';
    this.button.addEventListener('click', () => this.begin());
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
    this.begin();
    return true;
  }

  private begin(): void {
    if (!this.d.getProfile() || !this.d.ui.lock()) return;
    this.button.classList.add('hidden');
    this.d.player.setScripted(true);
    this.d.player.setPose(this.d.studio.photoSpot, this.d.studio.facing, 0);
    this.d.nameTag.sprite.visible = false;
    this.applyPose(this.pose);
    if (this.text) this.snowText.setText(this.text);
    this.openPanel();
  }

  /** posing=true면 아래 패널을 피해 눈사람을 화면 위쪽에, false면 사진 구도(가운데) */
  private posingView(posing: boolean): void {
    this.d.cam.setView({ yaw: this.d.studio.facing, ...PHOTO.camera, screenOffsetY: posing ? PHOTO.posingScreenOffset : 0 });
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
    this.state = 'idle';
    this.countdown.set(null);
    this.snowText.clear();
    this.hearts.show(false);
    this.d.snowman.setPose(null);
    this.d.nameTag.sprite.visible = true;
    this.d.player.setScripted(false);
    // 배경판 쪽을 보게 돌려서, 등 뒤 카메라가 뒷벽 밖이 아니라 출입구 쪽에서 들여다보게 한다
    const spot = this.d.studio.photoSpot;
    const inward = this.d.studio.facing + Math.PI;
    this.d.player.teleport(spot.x, spot.z, inward);
    this.d.cam.resetView(inward + Math.PI);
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
    const image = composePolaroid(shot, nickname);
    openPhotoResult({
      image,
      inviteUrl: makeInviteUrl(nickname),
      inviteText: `${nickname}님이 크리스마스 마을 인생사진관에 초대했어요! 같이 사진 찍어요 📸🎄`,
      onRetake: () => this.openPanel(),
      onClose: () => this.release(),
    });
  }
}
