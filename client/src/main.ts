import './style.css';
import * as THREE from 'three';
import { ThirdPersonCamera } from './camera/thirdPersonCamera';
import { MoveMarker } from './character/moveMarker';
import { NameTag } from './character/nameTag';
import { PlayerController } from './character/playerController';
import { Snowman } from './character/snowman';
import type { QualityLevel } from './constants';
import { ONBOARDING_CAMERA, WORLD } from './constants';
import { attachGestures } from './core/gestures';
import { KeyboardInput } from './core/keyboard';
import { QualityManager } from './core/quality';
import { createRenderer } from './core/renderer';
import { globalUniforms } from './core/uniforms';
import { DEFAULT_APPEARANCE, getOrCreatePlayerId, loadProfile, saveProfile, type Profile } from './profile/profile';
import { openOnboarding, type OnboardingDraft } from './ui/onboarding';
import { SnowballFeature } from './snowball/snowballFeature';
import { UiLock } from './ui/uiLock';
import { WishFeature } from './wish/wishFeature';
import { createWorld } from './world/world';

const container = document.getElementById('app')!;
const hint = document.getElementById('hud')!;
const customizeBtn = document.getElementById('btn-customize')!;

const renderer = createRenderer(container);
const scene = new THREE.Scene();
const world = createWorld(scene);

const quality = new QualityManager(renderer, scene);
quality.onChange((p) => world.setSnowDensity(p.snowFraction));
quality.apply();

const cam = new ThirdPersonCamera(window.innerWidth / window.innerHeight);
const input = new KeyboardInput(window);

// ── 프로필 / 캐릭터
const playerId = getOrCreatePlayerId();
let profile: Profile | null = loadProfile(playerId);

const snowman = new Snowman(profile?.appearance ?? DEFAULT_APPEARANCE);
const nameTag = new NameTag();
snowman.root.add(nameTag.sprite);
scene.add(snowman.root);

// 화면을 차지하는 UI는 한 번에 하나. 열려 있는 동안 이동 입력과 HUD를 끈다.
const ui = new UiLock((busy) => {
  input.enabled = !busy;
  hint.classList.toggle('hidden', busy);
  customizeBtn.classList.toggle('hidden', busy || !profile);
});
let customizing = false;

function showOnCharacter(draft: OnboardingDraft): void {
  snowman.setAppearance(draft.appearance);
  nameTag.setText(draft.nickname);
  nameTag.setHeight(snowman.height);
  if (customizing) frontView();
}

/** 눈사람 정면 미리보기 시점 (키에 맞춰 거리/높이 조절) */
function frontView(): void {
  const C = ONBOARDING_CAMERA;
  const h = snowman.height;
  cam.setView({
    yaw: player.facingAngle,
    pitch: C.pitch,
    distance: C.distanceBase + h * C.distancePerHeight,
    focusHeight: h * C.focusRatio,
    screenOffsetY: C.screenOffsetY,
  });
}
if (profile) showOnCharacter(profile);

const marker = new MoveMarker();
scene.add(marker.object);
const player = new PlayerController(snowman, input, world.collision, marker, WORLD.playerSpawn, cam.yaw);

// ── 온보딩 / 꾸미기

function openCustomizer(mode: 'create' | 'edit'): void {
  if (!ui.lock()) return;
  customizing = true;
  frontView();

  const closeUi = () => {
    customizing = false;
    cam.resetView(player.facingAngle + Math.PI);
    ui.unlock();
  };

  openOnboarding({
    mode,
    initial: profile ?? { nickname: '', appearance: snowman.getAppearance() },
    onPreview: showOnCharacter,
    onConfirm: (draft) => {
      profile = { playerId, ...draft };
      saveProfile(profile);
      showOnCharacter(profile);
      closeUi();
    },
    onCancel: () => {
      if (profile) showOnCharacter(profile);
      closeUi();
    },
  });
}

customizeBtn.addEventListener('click', () => openCustomizer('edit'));
if (profile) customizeBtn.classList.remove('hidden');
else openCustomizer('create');

// ── 소원 트리
const wishes = new WishFeature({ scene, player, snowman, cam, ui, canvas: renderer.domElement, getProfile: () => profile });

// ── 눈덩이 게임
const snowball = new SnowballFeature({ booth: world.snowballBooth, player, snowman, nameTag, cam, ui, getProfile: () => profile });

// ── 탭(클릭) → 바닥 레이캐스트 → 이동 목표
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
attachGestures(renderer.domElement, {
  // 눈덩이 게임 중에는 조준 시점을 고정하고, 소원 걸 곳 고르기에서는 드래그가 메모 옮기기
  onDrag: (dx, dy) => {
    if (!snowball.isActive && !wishes.isPlacing) cam.rotate(dx, dy);
  },
  onZoom: (f) => {
    if (!snowball.isActive) cam.zoom(f);
  },
  onTap: (x, y) => {
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, cam.camera);
    // 게임 중이면 던지기
    if (snowball.handleTap(raycaster)) return;
    if (ui.isBusy) return;
    // 메모를 누르면 읽기, 아니면 바닥으로 이동
    if (wishes.handleTap(raycaster)) return;
    const hit = raycaster.intersectObjects(world.raycastTargets, false)[0];
    if (hit) player.setMoveTarget(hit.point);
  },
});

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  cam.setAspect(window.innerWidth / window.innerHeight);
  quality.apply(); // 모니터 이동 시 DPR 변경 반영
});

// 개발 중 콘솔에서 화질 테스트: setQuality('low') / setQuality('high')
if (import.meta.env.DEV) {
  Object.assign(window, { setQuality: (l: QualityLevel) => quality.set(l), quality });
}

const timer = new THREE.Timer();
timer.connect(document); // 탭이 숨겨지면 시간 정지
renderer.setAnimationLoop((now) => {
  timer.update(now);
  const dt = Math.min(timer.getDelta(), 0.05);
  const t = timer.getElapsed();
  globalUniforms.uTime.value = t;

  player.update(dt, cam.yaw);
  cam.update(dt, player.position);
  world.update(t, cam.camera.position, player.position);
  wishes.update(t, dt);
  snowball.update(dt);

  renderer.render(scene, cam.camera);
});
