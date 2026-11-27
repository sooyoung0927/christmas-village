import * as THREE from 'three';
import { CAMERA, COLORS, RENDER, WORLD } from '../constants';
import { CollisionWorld } from '../core/collision';
import { markOccluders } from '../utils/materials';
import { createChristmasTree } from './christmasTree';
import { createGround } from './ground';
import { createLights } from './lights';
import { createMountains } from './mountains';
import { createPhotoStudio } from './photoStudio/studio';
import { createPines } from './pines';
import { createMarket } from './market';
import { createSlide } from './slide/slide';
import { createSnowballBooth } from './snowballBooth/booth';
import { createSky } from './sky';
import { createSnow } from './snow';
import { createVillage } from './village';

/** 월드 전체 조립. 각 오브젝트는 개별 모듈에서 만든다. */
export function createWorld(scene: THREE.Scene) {
  const seed = WORLD.seed;
  scene.background = new THREE.Color(COLORS.skyTop);
  scene.fog = new THREE.Fog(COLORS.fog, RENDER.fogNear, RENDER.fogFar);

  const collision = new CollisionWorld(WORLD.walkRadius);

  const sky = createSky(seed + 1);
  const lights = createLights();
  const ground = createGround(seed + 2);
  const mountains = createMountains(seed + 3);
  const pines = createPines(seed + 4);
  const tree = createChristmasTree(seed + 5);
  const photoStudio = createPhotoStudio();
  const snowballBooth = createSnowballBooth();
  const slide = createSlide();
  const village = createVillage();
  const market = createMarket();
  const snow = createSnow(seed + 6);

  scene.add(sky.object, lights.object, ground.object, mountains, pines.object, tree.object, photoStudio.object, snowballBooth.object, slide.object, village.object, market.object, snow.object);

  // 카메라가 벽·간판 너머로 가면 앞으로 당겨 오도록
  const cameraOccluders = [photoStudio.object, snowballBooth.object, slide.object, village.occluder, ...tree.occluders];
  for (const o of cameraOccluders) markOccluders(o, CAMERA.occluderLayer);

  for (const c of [...pines.colliders, ...tree.colliders, ...photoStudio.colliders, ...snowballBooth.colliders, ...slide.colliders, ...market.colliders]) collision.addCollider(c);

  return {
    collision,
    snowballBooth,
    slide,
    photoStudio,
    cameraOccluders,
    /** 화질 'low'에서 노점 조명 끄기 */
    setMarketLights: market.setLightsEnabled,
    raycastTargets: [...ground.raycastTargets, ...photoStudio.raycastTargets],
    setSnowDensity: snow.setDensity,
    update(t: number, cameraPosition: THREE.Vector3, focus: THREE.Vector3) {
      sky.update(cameraPosition);
      lights.follow(focus);
      snow.update(focus);
      tree.update(t);
      village.update(t);
      market.update(t);
    },
  };
}

export type World = ReturnType<typeof createWorld>;
