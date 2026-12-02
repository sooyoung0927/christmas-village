import * as THREE from 'three';
import { CAMERA, COLORS, RENDER, TREE, WORLD } from '../constants';
import { CollisionWorld } from '../core/collision';
import { markOccluders } from '../utils/materials';
import { createBenches, createCampfire } from './campfire';
import { createChristmasTree } from './christmasTree';
import { createCookieStall } from './cookieStall';
import { createFerrisWheel } from './ferrisWheel/ferrisWheel';
import { createCarousel } from './carousel/carousel';
import { createFloorPiano } from './floorPiano';
import { createVendingMachine } from './vendingMachine';
import { createLamps } from './lamps';
import { createGround } from './ground';
import { createLights } from './lights';
import { createMountains } from './mountains';
import { createPhotoStudio } from './photoStudio/studio';
import { createPines } from './pines';
import { createPostbox } from './postbox';
import { createWishBoard } from './wishBoard';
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
  const ferrisWheel = createFerrisWheel();
  const cookieStall = createCookieStall();
  const floorPiano = createFloorPiano();
  const carousel = createCarousel();
  const vendingMachine = createVendingMachine();
  const village = createVillage();
  const lamps = createLamps();
  const campfire = createCampfire();
  const postbox = createPostbox();
  const wishBoard = createWishBoard();
  const benches = createBenches(campfire.center, new THREE.Vector3(TREE.position.x, 0, TREE.position.z));
  const snow = createSnow(seed + 6);

  scene.add(sky.object, lights.object, ground.object, mountains, pines.object, tree.object, photoStudio.object, snowballBooth.object, ferrisWheel.object, cookieStall.object, floorPiano.object, carousel.object, vendingMachine.object, village.object, lamps.object, campfire.object, benches.object, postbox.object, wishBoard.object, snow.object);

  // 카메라가 벽·간판 너머로 가면 앞으로 당겨 오도록
  const cameraOccluders = [photoStudio.object, snowballBooth.object, vendingMachine.occluder, carousel.occluder, village.occluder, ...tree.occluders];
  for (const o of cameraOccluders) markOccluders(o, CAMERA.occluderLayer);

  for (const c of [...pines.colliders, ...tree.colliders, ...photoStudio.colliders, ...snowballBooth.colliders, ...ferrisWheel.colliders, ...cookieStall.colliders, ...vendingMachine.colliders, ...carousel.colliders, ...lamps.colliders, ...campfire.colliders, ...benches.colliders, ...postbox.colliders, ...wishBoard.colliders]) collision.addCollider(c);

  return {
    collision,
    snowballBooth,
    ferrisWheel,
    cookieStall,
    floorPiano,
    carousel,
    vendingMachine,
    photoStudio,
    cameraOccluders,
    campfire,
    postbox,
    wishBoard,
    benchSpots: benches.spots,
    raycastTargets: [...ground.raycastTargets, ...photoStudio.raycastTargets],
    setSnowDensity: snow.setDensity,
    update(t: number, dt: number, cameraPosition: THREE.Vector3, focus: THREE.Vector3) {
      sky.update(cameraPosition);
      lights.follow(focus);
      snow.update(focus);
      tree.update(t);
      village.update(t);
      lamps.update(t);
      campfire.update(t, dt);
      photoStudio.update(t);
      ferrisWheel.update();
      carousel.update();
    },
  };
}

export type World = ReturnType<typeof createWorld>;
