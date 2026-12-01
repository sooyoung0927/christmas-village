import { t } from '../i18n';
import * as THREE from 'three';
import { SNOWBALL_COUNTDOWN_MS, SNOWBALL_DURATION_MS, SNOWBALL_THROW_COOLDOWN_MS } from '../../../shared/snowball';
import type { ThirdPersonCamera } from '../camera/thirdPersonCamera';
import type { NameTag } from '../character/nameTag';
import type { PlayerController } from '../character/playerController';
import type { Snowman } from '../character/snowman';
import { SNOWBALL_BOOTH, SNOWBALL_GAME } from '../constants';
import { ApiError } from '../core/http';
import type { Profile } from '../profile/profile';
import { openSnowballIntro, openSnowballResult, SnowballHud } from '../ui/snowballUi';
import { showToast } from '../ui/toast';
import type { UiLock } from '../ui/uiLock';
import type { SnowballBooth } from '../world/snowballBooth/booth';
import { fetchRankings, finishSession, startSession } from './api';
import { Snowballs, type HitInfo } from './snowballs';
import { actionBar } from '../ui/actionBar';

export interface SnowballFeatureDeps {
  booth: SnowballBooth;
  player: PlayerController;
  snowman: Snowman;
  /** 게임 중에는 과녁을 가리지 않게 숨긴다 */
  nameTag: NameTag;
  cam: ThirdPersonCamera;
  ui: UiLock;
  getProfile(): Profile | null;
}

type State = 'idle' | 'menu' | 'walking' | 'countdown' | 'playing' | 'result';

const DURATION = SNOWBALL_DURATION_MS / 1000;
const COUNTDOWN = SNOWBALL_COUNTDOWN_MS / 1000;
const COOLDOWN = SNOWBALL_THROW_COOLDOWN_MS / 1000;

function errorMessage(e: unknown, fallback: string): string {
  return e instanceof ApiError ? e.message : fallback;
}

/**
 * 눈덩이 게임: 부스 근처 버튼 → 안내/랭킹 → 서버 세션 발급 → 던지는 자리로 이동 → 3·2·1 → 40초 → 서버에 기록 → 결과.
 * 진행 중에는 UiLock을 잡고, 화면 탭은 이동 대신 던지기가 된다.
 */
export class SnowballFeature {
  private readonly balls: Snowballs;
  private readonly hud: SnowballHud;
  private readonly button: HTMLButtonElement;
  private state: State = 'idle';
  private sessionId = '';
  private time = 0;
  private cooldown = 0;
  private score = 0;
  private throws = 0;
  private hits = 0;

  private readonly walkFrom = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly aimPlane: THREE.Plane;
  private readonly localRay = new THREE.Ray();
  private readonly pickMeshes: THREE.Object3D[];

  constructor(private readonly d: SnowballFeatureDeps) {
    this.balls = new Snowballs(d.booth);
    this.hud = new SnowballHud(() => this.release());
    this.pickMeshes = d.booth.targets.flatMap((t) => t.pickMeshes);
    // 과녁 밖을 눌렀을 때 조준점을 잡는 면: 가운데 줄 과녁 깊이
    const midZ = SNOWBALL_BOOTH.targets[Math.floor(SNOWBALL_BOOTH.targets.length / 2)].z;
    this.aimPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -midZ);

    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'action-btn hidden';
    this.button.textContent = t('btn.snowball');
    this.button.addEventListener('click', () => this.openMenu());
    actionBar().append(this.button);
  }

  /** 게임 중이면 카메라 드래그·줌을 막는다 */
  get isActive(): boolean {
    return this.state === 'walking' || this.state === 'countdown' || this.state === 'playing';
  }

  private nearBooth(): boolean {
    const p = this.d.player.position;
    const spot = this.d.booth.throwSpot;
    return Math.hypot(p.x - spot.x, p.z - spot.z) < SNOWBALL_BOOTH.interactRadius;
  }

  private openMenu(): void {
    const profile = this.d.getProfile();
    if (!profile || !this.d.ui.lock()) return;
    this.state = 'menu';
    this.button.classList.add('hidden');
    openSnowballIntro({
      rankings: fetchRankings(profile.playerId),
      onStart: async () => {
        await this.requestSession();
        this.enterGame();
      },
      onClose: () => {
        this.state = 'idle';
        this.d.ui.unlock();
      },
    });
  }

  private async requestSession(): Promise<void> {
    const profile = this.d.getProfile()!;
    try {
      this.sessionId = await startSession({ playerId: profile.playerId, nickname: profile.nickname });
    } catch (e) {
      throw new Error(errorMessage(e, t('sb.startFail')));
    }
  }

  /** 던지는 자리로 걸어가 카운트다운 시작 */
  private enterGame(): void {
    this.score = this.throws = this.hits = 0;
    this.cooldown = 0;
    this.time = 0;
    this.balls.clear();
    this.hud.setScore(0);
    this.hud.setTime(DURATION);
    this.hud.show();

    this.walkFrom.copy(this.d.player.position);
    this.d.player.setScripted(true);
    this.d.nameTag.anchor.visible = false;
    this.d.cam.setView({ yaw: this.d.booth.cameraYaw, ...SNOWBALL_GAME.camera });
    this.state = 'walking';
  }

  private finish(): void {
    this.state = 'result';
    this.hud.hide();
    const profile = this.d.getProfile()!;
    const result = finishSession(this.sessionId, { playerId: profile.playerId, score: this.score, throws: this.throws, hits: this.hits }).catch((e) => {
      throw new Error(errorMessage(e, t('sb.saveFail')));
    });
    openSnowballResult({
      score: this.score,
      result,
      onRetry: () => void this.retry(),
      onClose: () => this.release(),
    });
  }

  private async retry(): Promise<void> {
    try {
      await this.requestSession();
      this.enterGame();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e));
      this.release();
    }
  }

  /** 게임을 끝내고 평소 상태로 (그만하기 포함, 이 경우 기록하지 않는다) */
  private release(): void {
    if (this.state === 'idle') return;
    this.state = 'idle';
    this.sessionId = '';
    this.balls.clear();
    this.hud.hide();
    this.d.player.setScripted(false);
    this.d.nameTag.anchor.visible = true;
    this.d.cam.resetView(this.d.player.facingAngle + Math.PI);
    this.d.ui.unlock();
  }

  /** 게임 중이면 탭을 던지기로 쓰고 true */
  handleTap(raycaster: THREE.Raycaster): boolean {
    if (!this.isActive) return false;
    if (this.state === 'playing' && this.cooldown <= 0) this.throwAt(raycaster);
    return true;
  }

  private throwAt(raycaster: THREE.Raycaster): void {
    const booth = this.d.booth;
    // 과녁을 눌렀으면 그 점, 아니면 가운데 깊이 면과 만나는 점을 조준
    const aim = new THREE.Vector3();
    const hit = raycaster.intersectObjects(this.pickMeshes, false)[0];
    if (hit) aim.copy(hit.point).applyMatrix4(booth.worldToLocal);
    else {
      this.localRay.copy(raycaster.ray).applyMatrix4(booth.worldToLocal);
      if (!this.localRay.intersectPlane(this.aimPlane, aim)) return;
    }
    aim.y = Math.max(aim.y, SNOWBALL_GAME.ballRadius);

    const G = SNOWBALL_GAME;
    // 손 위치는 플레이어(월드) 크기 → 부스 배율로 나눠 부스 로컬 단위로
    const k = SNOWBALL_BOOTH.scale;
    const from = this.tmp.set(SNOWBALL_BOOTH.throwSpot.x + G.handRight / k, (this.d.snowman.height * G.handHeightRatio) / k, SNOWBALL_BOOTH.throwSpot.z);
    this.balls.throw(from, aim);
    this.throws++;
    this.cooldown = COOLDOWN;

    // 던지는 쪽으로 살짝 몸을 돌린다
    const facing = booth.cameraYaw + Math.atan2(aim.x - from.x, aim.z - from.z);
    this.d.player.setPose(this.d.booth.throwSpot, facing, 0);
  }

  private onHit(h: HitInfo): void {
    if (this.state !== 'playing') return;
    this.hits++;
    this.score += h.points;
    this.hud.setScore(this.score);
    const v = h.worldPosition.project(this.d.cam.camera);
    if (v.z < 1) this.hud.popup(((v.x + 1) / 2) * window.innerWidth, ((1 - v.y) / 2) * window.innerHeight, h.points);
  }

  update(dt: number): void {
    const playing = this.state === 'playing';
    // 과녁은 늘 움직이고, 게임 중에는 시간이 갈수록 빨라진다
    const progress = playing ? Math.min(1, this.time / DURATION) : 0;
    const mult = playing || this.state === 'countdown' ? 1 + (SNOWBALL_GAME.maxSpeedMultiplier - 1) * progress : SNOWBALL_BOOTH.idleSpeed;
    for (const t of this.d.booth.targets) {
      t.advance(dt, mult);
      t.update(dt);
    }
    this.balls.update(dt, (h) => this.onHit(h));

    switch (this.state) {
      case 'walking': {
        this.time += dt;
        const k = Math.min(1, this.time / SNOWBALL_GAME.walkDuration);
        const e = k * k * (3 - 2 * k);
        this.tmp.lerpVectors(this.walkFrom, this.d.booth.throwSpot, e);
        this.d.player.setPose(this.tmp, this.d.booth.facing, k < 1 ? 1 : 0);
        if (k >= 1) {
          this.state = 'countdown';
          this.time = 0;
        }
        break;
      }
      case 'countdown':
        this.time += dt;
        this.hud.setCountdown(String(Math.max(1, Math.ceil(COUNTDOWN - this.time))));
        if (this.time >= COUNTDOWN) {
          this.state = 'playing';
          this.time = 0;
          this.hud.setCountdown(t('sb.go'));
        }
        break;
      case 'playing':
        this.time += dt;
        this.cooldown -= dt;
        if (this.time > 0.6) this.hud.setCountdown(null);
        this.hud.setTime(DURATION - this.time);
        if (this.time >= DURATION) this.finish();
        break;
    }

    const show = this.state === 'idle' && !this.d.ui.isBusy && !!this.d.getProfile() && this.nearBooth();
    this.button.classList.toggle('hidden', !show);
  }
}
