import { t } from '../i18n';
import * as THREE from 'three';
import { nextChristmasKst } from '../../../shared/letter';
import type { PlayerController } from '../character/playerController';
import type { Snowman } from '../character/snowman';
import { POSTBOX, TOAST } from '../constants';
import { ApiError } from '../core/http';
import type { Profile } from '../profile/profile';
import { createActionButton } from '../ui/actionBar';
import { dDay, openLetterWrite, openMailbox } from '../ui/letterUi';
import { showToast } from '../ui/toast';
import type { UiLock } from '../ui/uiLock';
import type { Postbox } from '../world/postbox';
import { fetchLetters, postLetter } from './api';

export interface LetterFeatureDeps {
  scene: THREE.Scene;
  postbox: Postbox;
  player: PlayerController;
  snowman: Snowman;
  ui: UiLock;
  getProfile(): Profile | null;
}

/**
 * 미래의 나에게 편지: 우체통(쓰기) + 나무 게시판(내 편지함).
 * 크리스마스 전까지 서버가 내용을 보내지 않으므로 편지함엔 봉인된 봉투와 D-day만 보인다.
 */
export class LetterFeature {
  private readonly writeBtn: HTMLButtonElement;
  private readonly boxBtn: HTMLButtonElement;
  private envelope: THREE.Mesh | null = null;
  private t = 0;
  private readonly from = new THREE.Vector3();
  /** 봉투가 들어간 뒤 띄울 안내 */
  private pendingToast = '';

  constructor(private readonly d: LetterFeatureDeps) {
    this.writeBtn = createActionButton(t('btn.letterWrite'), () => this.openWrite());
    this.boxBtn = createActionButton(t('btn.letterBox'), () => this.openBox());
  }

  private distance(): number {
    const p = this.d.player.position;
    const b = this.d.postbox;
    return Math.min(Math.hypot(p.x - b.boxPosition.x, p.z - b.boxPosition.z), Math.hypot(p.x - b.boardPosition.x, p.z - b.boardPosition.z));
  }

  /** 우체통을 누르면 쓰기, 게시판을 누르면 편지함 */
  handleTap(raycaster: THREE.Raycaster): boolean {
    if (this.d.ui.isBusy || !this.d.getProfile() || this.distance() > POSTBOX.tapRadius) return false;
    if (raycaster.intersectObjects(this.d.postbox.boxPick, false).length) {
      this.openWrite();
      return true;
    }
    if (raycaster.intersectObjects(this.d.postbox.boardPick, false).length) {
      this.openBox();
      return true;
    }
    return false;
  }

  private openWrite(alreadyLocked = false): void {
    const profile = this.d.getProfile();
    if (!profile || (!alreadyLocked && !this.d.ui.lock())) return;
    const openAt = nextChristmasKst(Date.now());
    openLetterWrite({
      openAt,
      submit: async (content) => {
        try {
          const letter = await postLetter({ playerId: profile.playerId, content });
          this.sendEnvelope(letter.openAt);
        } catch (e) {
          throw new Error(e instanceof ApiError ? e.message : '편지를 넣지 못했어요');
        }
      },
      onCancel: () => this.d.ui.unlock(),
    });
  }

  private openBox(): void {
    const profile = this.d.getProfile();
    if (!profile || !this.d.ui.lock()) return;
    openMailbox({
      letters: fetchLetters(profile.playerId),
      onWrite: () => this.openWrite(true),
      onClose: () => this.d.ui.unlock(),
    });
  }

  /** 봉투가 손에서 우체통 투입구로 쏙 */
  private sendEnvelope(openAt: number): void {
    const env = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.22), new THREE.MeshStandardMaterial({ color: 0xfff3dc }));
    const p = this.d.player.position;
    this.from.set(p.x, p.y + this.d.snowman.height * 0.7, p.z);
    env.position.copy(this.from);
    this.d.scene.add(env);
    this.envelope = env;
    this.t = 0;
    this.d.player.setScripted(true);
    this.d.player.setPose(p.clone(), Math.atan2(this.d.postbox.slot.x - p.x, this.d.postbox.slot.z - p.z), 0);
    const d = dDay(openAt);
    this.pendingToast = d > 0 ? `편지를 넣었어요. 크리스마스에 열려요 (D-${d})` : '편지를 넣었어요. 편지함에서 바로 읽을 수 있어요';
  }

  update(dt: number): void {
    const env = this.envelope;
    if (env) {
      this.t += dt;
      const k = Math.min(1, this.t / POSTBOX.flyTime);
      env.position.lerpVectors(this.from, this.d.postbox.slot, k);
      env.position.y += Math.sin(k * Math.PI) * 0.6;
      env.rotation.y = k * 4;
      env.scale.setScalar(k > 0.85 ? Math.max(0.01, (1 - k) / 0.15) : 1);
      if (k >= 1) {
        this.d.scene.remove(env);
        env.geometry.dispose();
        (env.material as THREE.Material).dispose();
        this.envelope = null;
        this.d.player.setScripted(false);
        this.d.ui.unlock();
        showToast(this.pendingToast, TOAST.longDuration);
      }
    }
    const show = !this.d.ui.isBusy && !!this.d.getProfile() && this.distance() < POSTBOX.interactRadius;
    this.writeBtn.classList.toggle('hidden', !show);
    this.boxBtn.classList.toggle('hidden', !show);
  }
}
