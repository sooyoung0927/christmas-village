import { t } from '../i18n';
import { track } from '../net/metrics';
import type * as THREE from 'three';
import type { PlayerController } from '../character/playerController';
import type { Snowman } from '../character/snowman';
import { WAVE } from '../constants';
import { createActionButton } from '../ui/actionBar';
import { showToast } from '../ui/toast';
import type { UiLock } from '../ui/uiLock';

export interface WaveFeatureDeps {
  player: PlayerController;
  snowman: Snowman;
  ui: UiLock;
  canStart(): boolean;
  isOnline(): boolean;
  sendWave(to: string): void;
  remotes: {
    pick(raycaster: THREE.Raycaster): { id: string; distance: number } | null;
    nickname(id: string): string;
    position(id: string): THREE.Vector3 | null;
  };
}

/**
 * 사람끼리 손 흔들기: 다른 사람 눈사람을 탭하면 그쪽을 보고 손을 흔든다.
 * 내 포즈는 위치 동기화(pose)로 모두에게 보이고, 상대에게는 "OO님이 손을 흔들었어요" 알림 + 답인사 버튼.
 */
export class WaveFeature {
  private timer = 0;
  private waving = false;
  private replyTo: string | null = null;
  private replyTimer = 0;
  private readonly replyButton: HTMLButtonElement;

  constructor(private readonly d: WaveFeatureDeps) {
    this.replyButton = createActionButton(t('btn.waveReply'), () => {
      if (this.replyTo) this.wave(this.replyTo);
      this.clearReply();
    });
  }

  /** 탭 광선에 맞은 가장 가까운 다른 사람까지 거리 (없으면 Infinity). 그 뒤에 있는 물체는 가려진 것으로 본다 */
  frontDistance(raycaster: THREE.Raycaster): number {
    return this.d.remotes.pick(raycaster)?.distance ?? Infinity;
  }

  /** 다른 사람을 탭했으면 손 흔들고 true */
  handleTap(raycaster: THREE.Raycaster): boolean {
    if (this.d.ui.isBusy || !this.d.canStart() || !this.d.isOnline()) return false;
    const id = this.d.remotes.pick(raycaster)?.id;
    if (!id) return false;
    const p = this.d.remotes.position(id);
    const me = this.d.player.position;
    if (!p || Math.hypot(p.x - me.x, p.z - me.z) > WAVE.tapRadius) return false;
    this.wave(id);
    return true;
  }

  private wave(id: string): void {
    const p = this.d.remotes.position(id);
    if (!p || this.d.ui.isBusy) return;
    const me = this.d.player.position;
    this.d.player.faceTo(Math.atan2(p.x - me.x, p.z - me.z));
    this.d.sendWave(id);
    track('wave');
    this.d.snowman.setPose('wave');
    this.waving = true;
    this.timer = 0;
    const name = this.d.remotes.nickname(id);
    showToast(t('wave.sent', { name }));
  }

  /** 누군가 나에게 손을 흔들었다 */
  received(from: string, nickname: string): void {
    showToast(t('wave.received', { name: nickname }));
    this.replyTo = from;
    this.replyTimer = WAVE.replyWindow;
    this.replyButton.textContent = t('btn.waveReplyTo', { name: nickname });
  }

  private clearReply(): void {
    this.replyTo = null;
    this.replyTimer = 0;
  }

  update(dt: number): void {
    if (this.waving) {
      this.timer += dt;
      // 다 흔들었거나 걷기 시작하면 내려놓는다 (사진 찍기 등 다른 연출이 시작됐으면 건드리지 않음)
      if (this.d.ui.isBusy) this.waving = false;
      else if (this.timer > WAVE.duration || this.d.player.moveAmount > 0.15) {
        this.waving = false;
        if (this.d.snowman.currentPose === 'wave') this.d.snowman.setPose(null);
      }
    }
    if (this.replyTo) {
      this.replyTimer -= dt;
      if (this.replyTimer <= 0 || !this.d.remotes.position(this.replyTo)) this.clearReply();
    }
    const show = !!this.replyTo && !this.d.ui.isBusy && this.d.canStart();
    this.replyButton.classList.toggle('hidden', !show);
  }
}
