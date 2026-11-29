import { track } from '../net/metrics';
import * as THREE from 'three';
import type { Accessory } from '../character/accessories';
import type { PlayerController } from '../character/playerController';
import { HUNT, TOAST } from '../constants';
import { showToast } from '../ui/toast';
import type { UiLock } from '../ui/uiLock';
import { iGa } from '../utils/korean';
import { createGift } from '../world/gift';
import { huntProgress, newlyUnlocked } from './progress';

const NAMES: Partial<Record<Accessory, string>> = { earmuffs: '🎧 귀마개', antlers: '🦌 루돌프 뿔', crown: '👑 왕관' };

let sparkleTex: THREE.CanvasTexture | null = null;
/** 네 갈래 반짝임 텍스처 */
function sparkleTexture(): THREE.CanvasTexture {
  if (sparkleTex) return sparkleTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,250,220,1)');
  grad.addColorStop(0.25, 'rgba(255,230,150,0.5)');
  grad.addColorStop(1, 'rgba(255,200,100,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(255,255,240,0.95)';
  g.beginPath();
  g.moveTo(32, 2);
  g.lineTo(35, 29);
  g.lineTo(62, 32);
  g.lineTo(35, 35);
  g.lineTo(32, 62);
  g.lineTo(29, 35);
  g.lineTo(2, 32);
  g.lineTo(29, 29);
  g.closePath();
  g.fill();
  sparkleTex = new THREE.CanvasTexture(c);
  return sparkleTex;
}

interface HiddenGift {
  id: string;
  hint: string;
  group: THREE.Group;
  box: THREE.Group;
  sparkle: THREE.Sprite;
  phase: number;
  /** 줍는 중 진행 (0 ~ 1), null이면 아직 */
  collecting: number | null;
}

export interface GiftHuntDeps {
  scene: THREE.Scene;
  player: PlayerController;
  ui: UiLock;
  canCollect(): boolean;
}

/**
 * 숨은 선물 찾기: 마을 곳곳의 작은 선물상자에 다가가면 저절로 주워진다.
 * 찾은 개수에 따라 잠긴 장식(귀마개·루돌프 뿔·왕관)이 열리고, 화면 위 🎁 n/7 을 누르면 힌트를 준다.
 */
export class GiftHunt {
  private readonly gifts: HiddenGift[] = [];
  private readonly counter: HTMLButtonElement;

  constructor(private readonly d: GiftHuntDeps) {
    HUNT.spots.forEach((s, i) => {
      if (huntProgress.has(s.id)) return;
      const group = new THREE.Group();
      group.position.set(s.x, 0, s.z);
      const box = createGift(HUNT.size, HUNT.colors[i % HUNT.colors.length], HUNT.ribbon);
      group.add(box);
      const sparkle = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkleTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      sparkle.position.y = HUNT.size * 1.3;
      sparkle.scale.setScalar(0.001);
      group.add(sparkle);
      d.scene.add(group);
      this.gifts.push({ id: s.id, hint: s.hint, group, box, sparkle, phase: i * 1.37, collecting: null });
    });

    // 화면 위 진행도 (누르면 아직 못 찾은 곳 힌트)
    this.counter = document.createElement('button');
    this.counter.type = 'button';
    this.counter.className = 'hud-btn hunt-counter';
    this.counter.setAttribute('aria-label', '숨은 선물 찾기 진행도');
    this.counter.addEventListener('click', () => this.showHint());
    document.querySelector('.hud-top')?.prepend(this.counter);
    this.refreshCounter();
    huntProgress.onChange(() => this.refreshCounter());
  }

  private refreshCounter(): void {
    this.counter.textContent = `🎁 ${huntProgress.count}/${huntProgress.total}`;
    // 다 찾으면 화면 위 진행도는 없앤다 (다 찾았다는 축하는 마지막 선물을 열 때 안내)
    this.counter.classList.toggle('hidden', huntProgress.count >= huntProgress.total);
  }

  private showHint(): void {
    const left = this.gifts.filter((g) => g.collecting === null);
    if (!left.length) {
      showToast('🎉 숨은 선물을 모두 찾았어요! 🎨 꾸미기에서 새 장식을 골라 보세요', TOAST.longDuration);
      return;
    }
    const g = left[Math.floor(Math.random() * left.length)];
    showToast(`🎁 마을 곳곳에 선물이 숨어 있어요. 힌트: "${g.hint}" 쯤을 찾아봐요`, TOAST.longDuration);
  }

  private collect(g: HiddenGift): void {
    g.collecting = 0;
    if (!huntProgress.add(g.id)) return;
    track('gift');
    const n = huntProgress.count;
    const opened = newlyUnlocked(n)
      .map((a) => NAMES[a])
      .filter(Boolean);
    const what = iGa(opened.join(', '));
    if (n >= huntProgress.total) showToast(`🎉 선물을 모두 찾았어요! ${what} 열렸어요 · 🎨 꾸미기에서 써 보세요`, TOAST.longDuration);
    else if (opened.length) showToast(`🎁 숨은 선물 ${n}/${huntProgress.total} · 🎉 ${what} 열렸어요! 🎨 꾸미기에서 써 보세요`, TOAST.longDuration);
    else showToast(`🎁 숨은 선물을 찾았어요! (${n}/${huntProgress.total})`);
  }

  update(t: number, dt: number): void {
    const p = this.d.player.position;
    const canPick = this.d.canCollect() && !this.d.ui.isBusy;
    for (let i = this.gifts.length - 1; i >= 0; i--) {
      const g = this.gifts[i];
      if (g.collecting !== null) {
        // 빙글 돌며 떠올라 사라진다
        g.collecting = Math.min(1, g.collecting + dt / HUNT.collectTime);
        const k = g.collecting;
        g.box.position.y = k * 1.4;
        g.box.rotation.y += dt * 14;
        g.box.scale.setScalar(Math.max(0.001, 1 - k * k));
        g.sparkle.position.y = HUNT.size * 1.3 + k * 1.4;
        g.sparkle.scale.setScalar(HUNT.sparkleSize * (1 + k * 1.5) * (1 - k));
        if (k >= 1) {
          this.d.scene.remove(g.group);
          this.gifts.splice(i, 1);
        }
        continue;
      }
      // 살짝 떠서 돌고, 가끔 반짝
      g.box.position.y = (Math.sin(t * HUNT.bobSpeed + g.phase) * 0.5 + 0.5) * HUNT.bobAmount;
      g.box.rotation.y = t * HUNT.spinSpeed + g.phase;
      const cycle = ((t + g.phase) % HUNT.sparkleEvery) / HUNT.sparkleEvery;
      const flash = cycle < 0.18 ? Math.sin((cycle / 0.18) * Math.PI) : 0;
      g.sparkle.scale.setScalar(Math.max(0.001, flash * HUNT.sparkleSize));
      g.sparkle.material.rotation = t * 0.8;

      if (canPick && Math.hypot(p.x - g.group.position.x, p.z - g.group.position.z) < HUNT.pickRadius) this.collect(g);
    }
  }
}
