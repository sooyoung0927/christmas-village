import * as THREE from 'three';
import type { Wish } from '../../../shared/wish';
import type { ThirdPersonCamera } from '../camera/thirdPersonCamera';
import type { PlayerController } from '../character/playerController';
import type { Snowman } from '../character/snowman';
import { HANG, TREE, WISH_TREE } from '../constants';
import type { Profile } from '../profile/profile';
import { showToast } from '../ui/toast';
import type { UiLock } from '../ui/uiLock';
import { openWishCard } from '../ui/wishCard';
import { showWish } from '../ui/wishViewer';
import { ApiError, fetchWishes, postWish } from './api';
import { HangSequence } from './hangSequence';
import { WishMemos } from './wishMemos';

export interface WishFeatureDeps {
  scene: THREE.Scene;
  player: PlayerController;
  snowman: Snowman;
  cam: ThirdPersonCamera;
  ui: UiLock;
  getProfile(): Profile | null;
}

/** 소원 트리: 메모 불러오기/표시, 근처에서 "소원 걸기", 사다리 연출, 메모 탭해서 읽기 */
export class WishFeature {
  private readonly memos = new WishMemos();
  private readonly button: HTMLButtonElement;
  private sequence: HangSequence | null = null;
  private refreshTimer = 0;
  private loading = false;

  constructor(private readonly d: WishFeatureDeps) {
    d.scene.add(this.memos.object);

    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'action-btn hidden';
    this.button.textContent = '🎄 소원 걸기';
    this.button.addEventListener('click', () => this.openCard());
    document.body.append(this.button);

    void this.refresh(true);
  }

  async refresh(initial = false): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    try {
      this.memos.setWishes(await fetchWishes());
    } catch (e) {
      // 처음 불러오기 실패만 알려준다 (주기적 갱신 실패는 조용히)
      if (initial) showToast(e instanceof ApiError ? '소원 트리를 불러오지 못했어요' : String(e));
    } finally {
      this.loading = false;
    }
  }

  /** 탭한 곳에 메모가 있으면 열고 true */
  handleTap(raycaster: THREE.Raycaster): boolean {
    const wish = this.memos.pick(raycaster);
    if (!wish) return false;
    showWish(wish);
    return true;
  }

  private nearTree(): boolean {
    const p = this.d.player.position;
    return Math.hypot(p.x - TREE.position.x, p.z - TREE.position.z) < WISH_TREE.interactRadius;
  }

  private openCard(): void {
    const profile = this.d.getProfile();
    if (!profile || !this.d.ui.lock()) return;
    this.button.classList.add('hidden');

    openWishCard({
      nickname: profile.nickname,
      onCancel: () => this.d.ui.unlock(),
      submit: async (draft) => {
        const p = this.d.player.position;
        try {
          const wish = await postWish({
            playerId: profile.playerId,
            nickname: profile.nickname,
            content: draft.content,
            color: draft.color,
            height: draft.height,
            // 플레이어가 서 있는 쪽에 건다
            angle: Math.atan2(p.x - TREE.position.x, p.z - TREE.position.z),
          });
          this.startHang(wish);
        } catch (e) {
          throw new Error(e instanceof ApiError ? e.message : '소원을 걸지 못했어요');
        }
      },
    });
  }

  private startHang(wish: Wish): void {
    this.sequence = new HangSequence(this.d.scene, this.d.player, this.d.snowman.height, wish, () => this.memos.add(wish, true));
    this.d.cam.setView({ yaw: this.sequence.cameraYaw, ...HANG.camera });
  }

  update(t: number, dt: number): void {
    this.memos.update(t, dt);

    if (this.sequence && this.sequence.update(dt)) {
      this.sequence = null;
      this.d.cam.resetView(this.d.player.facingAngle + Math.PI);
      this.d.ui.unlock();
      showToast('소원을 걸었어요! 🎄');
    }

    const show = !this.d.ui.isBusy && !!this.d.getProfile() && this.nearTree();
    this.button.classList.toggle('hidden', !show);

    this.refreshTimer += dt;
    if (this.refreshTimer >= WISH_TREE.refreshInterval) {
      this.refreshTimer = 0;
      void this.refresh();
    }
  }
}
