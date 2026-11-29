import { t } from '../i18n';
import { track } from '../net/metrics';
import type { ThirdPersonCamera } from '../camera/thirdPersonCamera';
import type { PlayerController } from '../character/playerController';
import { COOKIE, COOKIE_STALL } from '../constants';
import { makeInviteUrl } from '../invite';
import type { Profile } from '../profile/profile';
import { actionBar } from '../ui/actionBar';
import { composeCookieCard, openCookieDecorator } from '../ui/cookieUi';
import { openPhotoResult } from '../ui/photoUi';
import type { UiLock } from '../ui/uiLock';
import type { CookieStall } from '../world/cookieStall';

export interface CookieFeatureDeps {
  stall: CookieStall;
  player: PlayerController;
  cam: ThirdPersonCamera;
  ui: UiLock;
  getProfile(): Profile | null;
  getRoom(): number;
}

/**
 * 쿠키 공방: 카운터 앞 버튼 → 쿠키 꾸미기 → 접시에 담긴 카드로 저장 / 친구에게 자랑(초대 링크) / 하나 더.
 * 아무것도 서버에 저장하지 않는다.
 */
export class CookieFeature {
  private readonly button: HTMLButtonElement;
  private open = false;

  constructor(private readonly d: CookieFeatureDeps) {
    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'action-btn hidden';
    this.button.textContent = t('btn.cookie');
    this.button.addEventListener('click', () => this.begin());
    actionBar().append(this.button);
  }

  private near(): boolean {
    const p = this.d.player.position;
    const f = this.d.stall.front;
    return Math.hypot(p.x - f.x, p.z - f.z) < COOKIE_STALL.interactRadius;
  }

  private begin(): void {
    if (this.open || !this.d.getProfile() || !this.d.ui.lock()) return;
    this.open = true;
    this.button.classList.add('hidden');
    this.d.player.faceTo(this.d.stall.facingStall);
    this.decorate();
  }

  private decorate(): void {
    openCookieDecorator({
      onDone: (cookie) => {
        track('cookie');
        this.showResult(cookie);
      },
      onCancel: () => this.close(),
    });
  }

  private showResult(cookie: HTMLCanvasElement): void {
    const nickname = this.d.getProfile()?.nickname ?? '';
    openPhotoResult({
      image: composeCookieCard(cookie, nickname),
      inviteUrl: makeInviteUrl(nickname, 'cookie', this.d.getRoom()),
      inviteText: t('cookie.inviteText', { name: nickname }),
      labels: { title: t('cookie.resultTitle'), retake: t('cookie.another'), saved: t('cookie.saved'), shareTitle: t('cookie.shareTitle'), fileName: COOKIE.card.fileName },
      onRetake: () => this.decorate(),
      onClose: () => this.close(),
    });
  }

  private close(): void {
    this.open = false;
    this.d.cam.resetView(this.d.player.facingAngle + Math.PI);
    this.d.ui.unlock();
  }

  update(): void {
    const show = !this.open && !this.d.ui.isBusy && !!this.d.getProfile() && this.near();
    this.button.classList.toggle('hidden', !show);
  }
}
