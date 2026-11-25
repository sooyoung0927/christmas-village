import * as THREE from 'three';
import { COLORS, LIGHTS, PHOTO_ZONE, PINES } from '../../constants';
import type { CircleCollider, HeightZone } from '../../core/collision';
import { addMesh, stdMat } from '../../utils/materials';
import { createGift } from '../gift';
import { getPineGeometry, getPineMaterial } from '../pines';
import { createArch } from './arch';
import { createReindeer } from './reindeer';
import { createSanta } from './santa';

/**
 * 산타 포토존: 빨간 원형 단상 + Merry Christmas 아치 + 산타 + 루돌프.
 * 로컬 +Z가 광장 중앙을 바라보도록 배치된다.
 */
export function createPhotoZone() {
  const P = PHOTO_ZONE;
  const group = new THREE.Group();
  group.position.set(P.position.x, 0, P.position.z);
  group.rotation.y = Math.atan2(-P.position.x, -P.position.z);

  // 단상 (테두리 한 칸 + 빨간 윗면)
  addMesh(group, new THREE.CylinderGeometry(P.rimRadius, P.rimRadius, P.rimHeight, P.radialSegments), stdMat(COLORS.stageRim), [0, P.rimHeight / 2, 0], { receive: true, cast: false });
  const stage = addMesh(group, new THREE.CylinderGeometry(P.stageRadius, P.stageRadius, P.stageHeight, P.radialSegments), stdMat(COLORS.stageTop, { roughness: 0.7 }), [0, P.stageHeight / 2, 0], { receive: true, cast: false });

  const onStage = new THREE.Group();
  onStage.position.y = P.stageHeight;
  group.add(onStage);

  const arch = createArch();
  arch.object.position.z = P.arch.z;
  onStage.add(arch.object);

  const santa = createSanta();
  santa.object.position.set(P.santa.x, 0, P.santa.z);
  santa.object.rotation.y = P.santa.rotY;
  onStage.add(santa.object);

  const reindeer = createReindeer();
  reindeer.object.position.set(P.reindeer.x, 0, P.reindeer.z);
  reindeer.object.rotation.y = P.reindeer.rotY;
  onStage.add(reindeer.object);

  P.gifts.forEach((gp, i) => {
    const gift = createGift(gp.size, COLORS.gifts[i % COLORS.gifts.length], COLORS.ribbons[i % COLORS.ribbons.length]);
    gift.position.set(gp.x, 0, gp.z);
    gift.rotation.y = i * 0.7;
    onStage.add(gift);
  });

  // 양옆 침엽수
  for (const fp of P.flankPines) {
    const pine = new THREE.Mesh(getPineGeometry(), getPineMaterial());
    pine.position.set(fp.x, 0, fp.z);
    pine.scale.setScalar(fp.scale);
    pine.castShadow = pine.receiveShadow = true;
    group.add(pine);
  }

  // 단상 조명
  const light = new THREE.PointLight(LIGHTS.stageLightColor, LIGHTS.stageLightIntensity, LIGHTS.stageLightDistance, LIGHTS.stageLightDecay);
  light.position.set(0, P.arch.stripeHeight * P.arch.stripeCount, P.stageRadius * 0.6);
  group.add(light);

  // 충돌/높이 정보 (월드 좌표)
  group.updateMatrixWorld(true);
  const toWorld = (x: number, z: number) => new THREE.Vector3(x, 0, z).applyMatrix4(group.matrixWorld);
  const colliders: CircleCollider[] = [];
  const addCollider = (x: number, z: number, radius: number) => {
    const w = toWorld(x, z);
    colliders.push({ x: w.x, z: w.z, radius });
  };
  addCollider(P.santa.x, P.santa.z, P.santa.colliderRadius);
  addCollider(P.reindeer.x, P.reindeer.z, P.reindeer.colliderRadius);
  addCollider(-P.arch.halfWidth, P.arch.z, P.arch.poleRadius);
  addCollider(P.arch.halfWidth, P.arch.z, P.arch.poleRadius);
  for (const gp of P.gifts) addCollider(gp.x, gp.z, gp.size * 0.6);
  for (const fp of P.flankPines) addCollider(fp.x, fp.z, PINES.colliderRadius * fp.scale);

  const heightZones: HeightZone[] = [
    { x: P.position.x, z: P.position.z, radius: P.rimRadius, height: P.rimHeight },
    { x: P.position.x, z: P.position.z, radius: P.stageRadius, height: P.stageHeight },
  ];

  return {
    object: group,
    colliders,
    heightZones,
    raycastTargets: [stage] as THREE.Object3D[],
    update(t: number) {
      santa.update(t);
      reindeer.update(t);
    },
  };
}
