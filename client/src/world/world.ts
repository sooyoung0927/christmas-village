import * as THREE from 'three';
import { COLORS, RENDER, WORLD } from '../constants';
import { CollisionWorld } from '../core/collision';
import { createChristmasTree } from './christmasTree';
import { createGround } from './ground';
import { createLights } from './lights';
import { createMountains } from './mountains';
import { createPhotoZone } from './photozone/photoZone';
import { createPines } from './pines';
import { createSnowballBooth } from './snowballBooth/booth';
import { createSky } from './sky';
import { createSnow } from './snow';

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
  const photoZone = createPhotoZone();
  const snowballBooth = createSnowballBooth();
  const snow = createSnow(seed + 6);

  scene.add(sky.object, lights.object, ground.object, mountains, pines.object, tree.object, photoZone.object, snowballBooth.object, snow.object);

  for (const c of [...pines.colliders, ...tree.colliders, ...photoZone.colliders, ...snowballBooth.colliders]) collision.addCollider(c);
  for (const z of photoZone.heightZones) collision.addHeightZone(z);

  return {
    collision,
    snowballBooth,
    raycastTargets: [...ground.raycastTargets, ...photoZone.raycastTargets],
    setSnowDensity: snow.setDensity,
    update(t: number, cameraPosition: THREE.Vector3, focus: THREE.Vector3) {
      sky.update(cameraPosition);
      lights.follow(focus);
      snow.update(focus);
      tree.update(t);
      photoZone.update(t);
    },
  };
}

export type World = ReturnType<typeof createWorld>;
