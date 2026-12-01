import { CANVAS_FONT, t } from '../i18n';
import { track } from '../net/metrics';
import * as THREE from 'three';
import type { ThirdPersonCamera } from '../camera/thirdPersonCamera';
import type { NameTag } from '../character/nameTag';
import type { PlayerController } from '../character/playerController';
import type { Snowman } from '../character/snowman';
import { BURN, CAMPFIRE, TOAST } from '../constants';
import { AshFlakes } from './ashFlakes';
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

/** 다 탄 뒤 짧게 (담백하게) */
const FAREWELLS = [t('burn.bye.0'), t('burn.bye.1'), t('burn.bye.2'), t('burn.bye.3')];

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
  g.font = `22px ${CANVAS_FONT}`;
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
 * 걱정 태우기: 불 근처 버튼 → 쪽지 쓰기 → 손에서 불로 포물선을 그리며 날아감 → 불이 확 일어남
 * → 불에 닿은 쪽부터 빛나는 불 테두리가 번지며 까맣게 그을리고 구멍이 나 사라지고, 재가 날려 올라간다.
 * 쓴 내용은 어디에도 저장하지 않는다.
 */
export class BurnFeature {
  private readonly button: HTMLButtonElement;
  private phase: Phase = 'idle';
  private t = 0;
  private paper: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> | null = null;
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly ash = new AshFlakes();
  private ashDebt = 0;
  /** 셰이더: 타 들어간 정도, 불이 붙기 시작한 점 (쪽지 uv) */
  private readonly burnUniforms = { uBurn: { value: 0 }, uOrigin: { value: new THREE.Vector2() } };

  constructor(private readonly d: BurnFeatureDeps) {
    this.button = createActionButton(t('btn.burn'), () => this.open());
    d.scene.add(this.ash.object);
  }

  /** 쪽지 재질에 "타 들어가는" 효과를 넣는다: 불 테두리 바깥은 구멍, 테두리는 빛나고, 그 안쪽은 그을림 */
  private burnable(mat: THREE.MeshStandardMaterial): void {
    const u = this.burnUniforms;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uBurn = u.uBurn;
      sh.uniforms.uOrigin = u.uOrigin;
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uBurn;
uniform vec2 uOrigin;
float bHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(bHash(i), bHash(i + vec2(1.0, 0.0)), f.x), mix(bHash(i + vec2(0.0, 1.0)), bHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
float burnEdge = distance(vMapUv, uOrigin) * 0.8 + (bNoise(vMapUv * 7.0) * 0.6 + bNoise(vMapUv * 17.0) * 0.25) * 0.45 - uBurn;
if (burnEdge < 0.0) discard;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.05, 0.04), 1.0 - smoothstep(0.0, ${BURN.charWidth.toFixed(3)}, burnEdge));`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
totalEmissiveRadiance += vec3(1.0, 0.38, 0.06) * (1.0 - smoothstep(0.0, ${BURN.glowWidth.toFixed(3)}, burnEdge)) * ${BURN.edgeGlow.toFixed(2)} * step(0.001, uBurn);`,
        );
    };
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
      onBurn: (text) => {
        track('burn');
        this.throwNote(text);
      },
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
    this.d.nameTag.anchor.visible = false;

    const mat = new THREE.MeshStandardMaterial({ map: noteTexture(text), side: THREE.DoubleSide, roughness: 0.9 });
    this.burnUniforms.uBurn.value = 0;
    this.burnable(mat);
    this.paper = new THREE.Mesh(new THREE.PlaneGeometry(BURN.paperWidth, BURN.paperHeight), mat);
    this.from.set(p.x + Math.sin(facing) * 0.5, p.y + this.d.snowman.height * 0.7, p.z + Math.cos(facing) * 0.5);
    this.to.set(fire.x - Math.sin(facing) * BURN.landTowardThrower, BURN.landHeight, fire.z - Math.cos(facing) * BURN.landTowardThrower);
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
    this.d.nameTag.anchor.visible = true;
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
        this.ashDebt = 0;
        // 불에 닿는 아래쪽 가장자리 어딘가부터 타기 시작
        this.burnUniforms.uOrigin.value.set(0.2 + Math.random() * 0.6, 0);
        // 던진 사람(카메라) 쪽으로 비스듬히 세워 타는 면이 보이게
        paper.rotation.set(-0.35, Math.atan2(this.from.x - this.to.x, this.from.z - this.to.z), 0);
        this.d.fire.flare();
      }
    } else if (this.phase === 'burn' && paper) {
      this.t += dt;
      const k = Math.min(1, this.t / BURN.burnTime);
      // 불 테두리가 번져 나가며 (조금 빠르게 시작해 끝은 천천히) 다 타면 사라진다
      this.burnUniforms.uBurn.value = 0.02 + Math.pow(k, 0.85) * 1.55;
      paper.position.y = this.to.y + k * BURN.burnRise;
      paper.rotation.z = Math.sin(this.t * 2.3) * BURN.curl * k;
      // 타는 동안 재가 떨어져 나와 날아오른다
      this.ashDebt += dt * BURN.ashPerSecond * Math.sin(Math.min(1, k * 1.2) * Math.PI);
      while (this.ashDebt >= 1) {
        this.ashDebt -= 1;
        this.ash.spawn(paper.position, BURN.paperWidth * 0.5);
      }
      if (k >= 1) this.finish();
    }
    this.ash.update(dt);

    const show = this.phase === 'idle' && !this.d.ui.isBusy && this.d.canStart() && this.near();
    this.button.classList.toggle('hidden', !show);
  }
}
