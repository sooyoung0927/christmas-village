import './style.css';
import * as THREE from 'three';
import { ThirdPersonCamera } from './camera/thirdPersonCamera';
import { MoveMarker } from './character/moveMarker';
import { PlayerController } from './character/playerController';
import { Snowman } from './character/snowman';
import type { QualityLevel } from './constants';
import { WORLD } from './constants';
import { attachGestures } from './core/gestures';
import { KeyboardInput } from './core/keyboard';
import { QualityManager } from './core/quality';
import { createRenderer } from './core/renderer';
import { globalUniforms } from './core/uniforms';
import { createWorld } from './world/world';

const container = document.getElementById('app')!;
const renderer = createRenderer(container);
const scene = new THREE.Scene();
const world = createWorld(scene);

const quality = new QualityManager(renderer, scene);
quality.onChange((p) => world.setSnowDensity(p.snowFraction));
quality.apply();

const cam = new ThirdPersonCamera(window.innerWidth / window.innerHeight);
const input = new KeyboardInput(window);

const snowman = new Snowman({ tiers: 2 });
scene.add(snowman.root);
const marker = new MoveMarker();
scene.add(marker.object);
const player = new PlayerController(snowman, input, world.collision, marker, WORLD.playerSpawn, cam.yaw);

// 탭(클릭) → 바닥 레이캐스트 → 이동 목표
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
attachGestures(renderer.domElement, {
  onDrag: (dx, dy) => cam.rotate(dx, dy),
  onZoom: (f) => cam.zoom(f),
  onTap: (x, y) => {
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, cam.camera);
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

  renderer.render(scene, cam.camera);
});
