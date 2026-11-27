import * as THREE from 'three';
import type { ThirdPersonCamera } from '../camera/thirdPersonCamera';
import type { NameTag } from '../character/nameTag';
import type { PlayerController } from '../character/playerController';
import type { Snowman } from '../character/snowman';
import { BURN, CAMPFIRE, TOAST } from '../constants';
import { createActionButton } from '../ui/actionBar';
import { openBurnCard } from '../ui/campfireUi';
import { showToast } from '../ui/toast';
import type { UiLock } from '../ui/uiLock';
import type { Campfire } from '../world/campfire';

export interface BurnFeatureDeps {
  scene: THREE.Scene;
  fire: Campfire;
  player: PlayerController;
  snowman: Snowman;
  nameTag: NameTag;
  cam: ThirdPersonCamera;
  ui: UiLock;
  canStart(): boolean;
}

const FAREWELLS = [
  '훨훨 날려 보냈어요. 내년엔 좋은 일만 가득하길! ✨',
  '타닥타닥… 걱정이 불티가 되어 하늘로 날아갔어요 🔥',
  '이제 다 잊어도 괜찮아요. 올해도 정말 수고했어요 💛',
  '나쁜 기억은 재가 되었어요. 따뜻한 겨울 보내요 ☃️',
];

/** 구겨진 쪽지 텍스처 (적은 글이 보인다) */
function noteTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 184;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f6efe0';
  g.fillRect(0, 0, 256, 184);
  // 구김 자국
  g.strokeStyle = 'rgba(120, 90, 60, 0.18)';
  g.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.moveTo(Math.random() * 256, 0);
    g.lineTo(Math.random() * 256, 184);
    g.stroke();
  }
  g.fillStyle = '#4a3324';
  g.font = '22px Jua, sans-serif';
  const chars = [...text];
  const lines: string[] = [];
  let line = '';
  for (const ch of chars) {
    if (g.measureText(line + ch).width > 220) {
      lines.push(line);
      line = '';
      if (lines.length === 5) break;
    }
    line += ch;
  }
  if (lines.length < 5 && line) lines.push(line);
  lines.forEach((l, i) => g.fillText(l, 18, 36 + i * 30));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

type Phase = 'idle' | 'writing' | 'fly' | 'burn';

/**
 * 걱정 태우기: 불 근처 버튼 → 쪽지 쓰기 → 손에서 불로 포물선을 그리며 날아감 → 까맣게 타며 오그라듦 → 불이 확 일어남.
 * 쓴 내용은 어디에도 저장하지 않는다.
 */
export class BurnFeature {
  private readonly button: HTMLButtonElement;
  private phase: Phase = 'idle';
  private t = 0;
  private paper: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> | null = null;
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly white = new THREE.Color(0xffffff);
  private readonly char = new THREE.Color(0x1a1210);

  constructor(private readonly d: BurnFeatureDeps) {
    this.button = createActionButton('🔥 걱정 태우기', () => this.open());
  }

  private near(): boolean {
    const p = this.d.player.position;
    return Math.hypot(p.x - CAMPFIRE.position.x, p.z - CAMPFIRE.position.z) < CAMPFIRE.interactRadius;
  }

  private open(): void {
    if (!this.d.ui.lock()) return;
    this.phase = 'writing';
    this.button.classList.add('hidden');
    openBurnCard({
      onBurn: (text) => this.throwNote(text),
      onCancel: () => {
        this.phase = 'idle';
        this.d.ui.unlock();
      },
    });
  }

  private throwNote(text: string): void {
    const p = this.d.player.position;
    const fire = this.d.fire.center;
    const facing = Math.atan2(fire.x - p.x, fire.z - p.z);
    this.d.player.setScripted(true);
    this.d.player.setPose(p.clone(), facing, 0);

    // 불을 바라보는 시점 (플레이어 등 뒤에서)
    this.d.cam.setFocusTarget(fire);
    this.d.cam.setView({ yaw: facing + Math.PI + BURN.cameraSide, ...BURN.camera, focusHeight: 0 });
    this.d.nameTag.sprite.visible = false;

    const mat = new THREE.MeshStandardMaterial({ map: noteTexture(text), side: THREE.DoubleSide, roughness: 0.9 });
    this.paper = new THREE.Mesh(new THREE.PlaneGeometry(BURN.paperWidth, BURN.paperHeight), mat);
    this.from.set(p.x + Math.sin(facing) * 0.5, p.y + this.d.snowman.height * 0.7, p.z + Math.cos(facing) * 0.5);
    this.to.copy(fire).setY(0.45);
    this.paper.position.copy(this.from);
    this.d.scene.add(this.paper);
    this.phase = 'fly';
    this.t = 0;
  }

  private finish(): void {
    if (this.paper) {
      this.d.scene.remove(this.paper);
      this.paper.geometry.dispose();
      this.paper.material.map?.dispose();
      this.paper.material.dispose();
      this.paper = null;
    }
    this.phase = 'idle';
    this.d.nameTag.sprite.visible = true;
    this.d.cam.setFocusTarget(null);
    this.d.player.setScripted(false);
    this.d.cam.resetView(this.d.player.facingAngle + Math.PI);
    this.d.ui.unlock();
    showToast(FAREWELLS[Math.floor(Math.random() * FAREWELLS.length)], TOAST.longDuration);
  }

  update(dt: number): void {
    const paper = this.paper;
    if (this.phase === 'fly' && paper) {
      this.t += dt;
      const k = Math.min(1, this.t / BURN.flyTime);
      paper.position.lerpVectors(this.from, this.to, k);
      paper.position.y += Math.sin(k * Math.PI) * BURN.arcHeight;
      paper.rotation.set(k * 5, k * 7, k * 3);
      if (k >= 1) {
        this.phase = 'burn';
        this.t = 0;
        this.d.fire.flare();
      }
    } else if (this.phase === 'burn' && paper) {
      this.t += dt;
      const k = Math.min(1, this.t / BURN.burnTime);
      // 가장자리부터 까맣게 그을리며 오그라들고 위로 살짝 떠오른다
      paper.material.color.copy(this.white).lerp(this.char, Math.min(1, k * 1.6));
      paper.material.emissive.setRGB(1, 0.35, 0.05).multiplyScalar(Math.sin(k * Math.PI) * 1.5);
      paper.scale.setScalar(Math.max(0.001, 1 - k * k));
      paper.position.y = this.to.y + k * 0.6;
      paper.rotation.x += dt * 4;
      if (k >= 1) this.finish();
    }

    const show = this.phase === 'idle' && !this.d.ui.isBusy && this.d.canStart() && this.near();
    this.button.classList.toggle('hidden', !show);
  }
}
