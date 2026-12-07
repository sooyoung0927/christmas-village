import { t } from '../i18n';
import * as THREE from 'three';
import type { Wish } from '../../../shared/wish';
import type { ThirdPersonCamera } from '../camera/thirdPersonCamera';
import type { PlayerController } from '../character/playerController';
import type { Snowman } from '../character/snowman';
import { HANG, TOAST, TREE, WISH_BOARD, WISH_TREE } from '../constants';
import type { Profile } from '../profile/profile';
import { showToast } from '../ui/toast';
import type { UiLock } from '../ui/uiLock';
import { openWishCard, type WishDraft } from '../ui/wishCard';
import { WishPlacePanel } from '../ui/wishPlacePanel';
import { showWish } from '../ui/wishViewer';
import { ApiError, fetchWishes, fetchWishPage, patchWish, postWish, reportWish } from './api';
import { openWishBoard, type WishBoardTab } from '../ui/wishBoardUi';
import type { WishBoardSign } from '../world/wishBoard';
import { track } from '../net/metrics';
import { reportedWishes } from './reported';
import { HangSequence } from './hangSequence';
import { Stargaze } from './shootingStar';
import { WishMemos } from './wishMemos';
import { WishPlacer } from './wishPlacer';
import { actionBar, createActionButton } from '../ui/actionBar';

export interface WishFeatureDeps {
  scene: THREE.Scene;
  player: PlayerController;
  snowman: Snowman;
  cam: ThirdPersonCamera;
  ui: UiLock;
  /** 걸 곳 고르기에서 포인터 입력을 받을 캔버스 */
  canvas: HTMLElement;
  getProfile(): Profile | null;
  /** 소원을 걸고 사다리 연출까지 끝났을 때 (처음 온 사람 안내) */
  onHung?(): void;
  /** 트리 앞 소원 게시판 (누르면 목록, 내 소원은 고치기) */
  board: WishBoardSign;
}

/** 소원 트리: 메모 불러오기/표시, 근처에서 "소원 걸기", 사다리 연출, 메모 탭해서 읽기 */
export class WishFeature {
  private readonly memos = new WishMemos();
  private readonly button: HTMLButtonElement;
  private readonly boardBtn: HTMLButtonElement;
  private sequence: HangSequence | null = null;
  /** 소원을 걸고 내려오면 내 화면에만 떨어지는 별똥별 */
  private stargaze: Stargaze | null = null;
  private placer: WishPlacer | null = null;
  private refreshTimer = 0;
  private loading = false;

  constructor(private readonly d: WishFeatureDeps) {
    d.scene.add(this.memos.object);

    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'action-btn hidden';
    this.button.textContent = t('btn.wish');
    this.button.addEventListener('click', () => this.openCard());
    actionBar().append(this.button);
    this.boardBtn = createActionButton(t('btn.wishBoard'), () => this.openBoard('all'));

    void this.refresh(true);
  }

  async refresh(initial = false): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    try {
      this.memos.setWishes(await fetchWishes(this.d.getProfile()?.playerId));
    } catch (e) {
      // 처음 불러오기 실패만 알려준다 (주기적 갱신 실패는 조용히)
      if (initial) showToast(e instanceof ApiError ? t('wish.loadFail') : String(e));
    } finally {
      this.loading = false;
    }
  }

  /** 탭한 곳에 메모가 있으면 열고 true */
  handleTap(raycaster: THREE.Raycaster): boolean {
    const wish = this.memos.pick(raycaster);
    if (!wish) return false;
    const me = this.d.getProfile();
    // 다른 사람의 공개 소원만 신고할 수 있다. 내 소원은 고치기
    const canReport = !!me && !wish.mine && !wish.isPrivate;
    if (canReport) showWish(wish, { reported: reportedWishes.has(wish.id), onReport: () => this.report(wish, me.playerId) });
    else if (me && wish.mine) showWish(wish, { onEdit: () => this.ui.lock() && this.openEdit(wish, () => this.ui.unlock()) });
    else showWish(wish);
    return true;
  }

  private get ui(): UiLock {
    return this.d.ui;
  }

  /** 게시판 판자를 누르면 목록 (가까이 있을 때만) */
  handleBoardTap(raycaster: THREE.Raycaster): boolean {
    if (this.d.ui.isBusy || !this.d.getProfile() || this.boardDistance() > WISH_BOARD.tapRadius) return false;
    if (!raycaster.intersectObjects(this.d.board.pick, false).length) return false;
    this.openBoard('all');
    return true;
  }

  private boardDistance(): number {
    const p = this.d.player.position;
    return Math.hypot(p.x - this.d.board.position.x, p.z - this.d.board.position.z);
  }

  /** 소원 게시판. reopen이면 고치기에서 돌아온 것 (이미 잠겨 있다) */
  private openBoard(tab: WishBoardTab, reopen = false): void {
    const profile = this.d.getProfile();
    if (!profile || (!reopen && !this.d.ui.lock())) return;
    if (!reopen) track('wishBoard');
    openWishBoard({
      tab,
      load: (k, before) => fetchWishPage(profile.playerId, { before, mine: k === 'mine' }),
      onEdit: (wish, k) => this.openEdit(wish, () => this.openBoard(k, true)),
      onClose: () => this.d.ui.unlock(),
    });
  }

  /** 내 소원 고치기 (내용·색·공개 여부, 자리는 그대로). 저장하거나 취소하면 after (잠금은 부르는 쪽 몫) */
  private openEdit(wish: Wish, after: () => void): void {
    const profile = this.d.getProfile();
    if (!profile) return after();
    openWishCard({
      nickname: wish.nickname,
      initial: { content: wish.content, color: wish.color, isPrivate: wish.isPrivate },
      edit: {
        save: async (draft) => {
          try {
            const updated = await patchWish(wish.id, { playerId: profile.playerId, ...draft });
            this.memos.replace(updated);
            showToast(t('wish.editDone'));
          } catch (e) {
            if (e instanceof ApiError && e.code === 'NOT_FOUND') void this.refresh();
            throw new Error(e instanceof ApiError ? e.message : t('wish.editFail'));
          }
        },
      },
      onNext: after,
      onCancel: after,
    });
  }

  private async report(wish: Wish, playerId: string): Promise<boolean> {
    try {
      const { hidden } = await reportWish(wish.id, playerId);
      reportedWishes.add(wish.id);
      showToast(hidden ? t('wish.reportedHidden') : t('wish.reported'), TOAST.longDuration);
      if (hidden) void this.refresh();
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.code === 'ALREADY_REPORTED') {
        reportedWishes.add(wish.id);
        showToast(t('wish.alreadyReported'));
        return true;
      }
      if (e instanceof ApiError && e.code === 'NOT_FOUND') {
        showToast(t('wish.alreadyHidden'));
        void this.refresh();
        return true;
      }
      showToast(e instanceof ApiError ? e.message : t('wish.reportFail'));
      return false;
    }
  }

  private nearTree(): boolean {
    const p = this.d.player.position;
    return Math.hypot(p.x - TREE.position.x, p.z - TREE.position.z) < WISH_TREE.interactRadius;
  }

  /** 소원 쓰기 카드. initial은 "뒤로"로 돌아왔을 때 이어 쓰기용 */
  private openCard(initial?: WishDraft): void {
    const profile = this.d.getProfile();
    if (!profile) return;
    if (!initial && !this.d.ui.lock()) return;
    this.button.classList.add('hidden');

    openWishCard({
      nickname: profile.nickname,
      initial,
      onCancel: () => this.d.ui.unlock(),
      onNext: (draft) => this.openPlacer(draft),
    });
  }

  /** 걸 곳 고르기: 트리를 보며 미리보기 메모를 옮기고 "여기에 걸기" */
  private openPlacer(draft: WishDraft): void {
    const profile = this.d.getProfile()!;
    const p = this.d.player.position;
    // 처음엔 플레이어가 서 있는 쪽에서 시작
    const startAngle = Math.atan2(p.x - TREE.position.x, p.z - TREE.position.z);

    const panel = new WishPlacePanel({
      onLeft: () => placer.turn(-1),
      onRight: () => placer.turn(1),
      onBack: () => {
        close();
        this.openCard(draft);
      },
      onConfirm: () => void submit(),
    });
    const placer = new WishPlacer(this.d.scene, this.memos, this.d.cam, this.d.canvas, { nickname: profile.nickname, ...draft }, startAngle, (blocked) =>
      panel.setBlocked(blocked),
    );
    panel.setBlocked(placer.blocked);
    this.placer = placer;

    const close = () => {
      placer.dispose();
      panel.remove();
      this.placer = null;
    };

    const submit = async () => {
      if (placer.blocked) return;
      panel.setBusy(true);
      try {
        const wish = await postWish({
          playerId: profile.playerId,
          nickname: profile.nickname,
          content: draft.content,
          color: draft.color,
          angle: placer.angle,
          y: placer.y,
          isPrivate: draft.isPrivate,
        });
        close();
        this.startHang(wish);
      } catch (e) {
        panel.setBusy(false);
        panel.showError(e instanceof ApiError ? e.message : t('wish.hangFail'));
      }
    };
  }

  /** 걸 곳 고르는 중이면 카메라 드래그를 막는다 (드래그는 메모 옮기기) */
  get isPlacing(): boolean {
    return this.placer !== null;
  }

  private startHang(wish: Wish): void {
    this.sequence = new HangSequence(this.d.scene, this.d.player, this.d.snowman.height, wish, () => this.memos.add(wish, true));
    this.d.cam.setView({ yaw: this.sequence.cameraYaw, ...HANG.camera });
    // 사다리를 오르는 동안 카메라→눈사람 광선이 위쪽 가지에 걸렸다 풀렸다 하며 훅 확대됐다:
    // 거는 장면 내내 가림 당기기를 끈다 (걸 곳 고를 때와 같은 이유)
    this.d.cam.setOcclusionEnabled(false);
  }

  update(time: number, dt: number): void {
    this.memos.update(time, dt);
    this.placer?.update(dt);

    // 내려오면 바로 하늘을 올려다보고 별똥별 (잠금·가림 당기기 끔은 그대로 이어 감)
    if (this.sequence && this.sequence.update(dt)) {
      this.sequence = null;
      this.stargaze = new Stargaze(this.d.scene, this.d.player, this.d.cam, this.d.snowman.root);
    }
    if (this.stargaze && this.stargaze.update(dt)) {
      this.stargaze.dispose();
      this.stargaze = null;
      this.d.cam.setOcclusionEnabled(true);
      this.d.cam.resetView(this.d.player.facingAngle + Math.PI);
      this.d.ui.unlock();
      showToast(t('wish.hung'), TOAST.longDuration);
      this.d.onHung?.();
    }

    const idle = !this.d.ui.isBusy && !!this.d.getProfile();
    this.button.classList.toggle('hidden', !(idle && this.nearTree()));
    this.boardBtn.classList.toggle('hidden', !(idle && this.boardDistance() < WISH_BOARD.interactRadius));

    this.refreshTimer += dt;
    if (this.refreshTimer >= WISH_TREE.refreshInterval) {
      this.refreshTimer = 0;
      void this.refresh();
    }
  }
}
