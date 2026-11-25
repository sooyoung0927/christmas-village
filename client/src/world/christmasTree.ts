import * as THREE from 'three';
import { COLORS, LIGHTS, TREE } from '../constants';
import type { CircleCollider } from '../core/collision';
import { addMesh, stdMat } from '../utils/materials';
import { createRng, pick, range } from '../utils/random';
import { createGift } from './gift';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

function createStarGeometry(outer: number, inner: number, depth: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.4,
    bevelSize: depth * 0.4,
    bevelSegments: 1,
  });
  geo.center();
  return geo;
}

interface SurfacePoint {
  pos: THREE.Vector3;
}

/** 원뿔 단 표면 위의 점들 (전구/장식 배치용) */
function pointsOnTiers(perRadius: number, fMin: number, fMax: number, offset: number, rng: () => number): SurfacePoint[] {
  const out: SurfacePoint[] = [];
  let k = 0;
  for (const tier of TREE.tiers) {
    const count = Math.round(tier.radius * perRadius);
    for (let i = 0; i < count; i++, k++) {
      const f = range(rng, fMin, fMax);
      const rad = tier.radius * (1 - f) + offset;
      const a = k * GOLDEN_ANGLE;
      out.push({ pos: new THREE.Vector3(Math.cos(a) * rad, tier.y + f * tier.height, Math.sin(a) * rad) });
    }
  }
  return out;
}

/** 광장 중앙의 큰 트리 (나중에 소원 트리로 사용). 그룹 원점 = 트리 밑동 중심. */
export function createChristmasTree(seed: number) {
  const rng = createRng(seed);
  const group = new THREE.Group();
  group.position.set(TREE.position.x, 0, TREE.position.z);

  // 화분 + 기둥
  addMesh(group, new THREE.CylinderGeometry(TREE.potRadius, TREE.potRadius * 0.85, TREE.potHeight, 16), stdMat(COLORS.stageTop), [0, TREE.potHeight / 2, 0], { receive: true });
  addMesh(group, new THREE.TorusGeometry(TREE.potRadius, 0.12, 8, 24), stdMat(COLORS.signGold, { metalness: 0.4, roughness: 0.5 }), [0, TREE.potHeight, 0], { rotation: [Math.PI / 2, 0, 0] });
  addMesh(group, new THREE.CylinderGeometry(0.45, 0.55, TREE.trunkHeight, 8), stdMat(COLORS.trunk), [0, TREE.trunkHeight / 2, 0]);

  // 단 (진/연 초록 번갈아)
  TREE.tiers.forEach((tier, i) => {
    const color = i % 2 === 0 ? COLORS.treeGreen : COLORS.treeGreenDark;
    addMesh(group, new THREE.ConeGeometry(tier.radius, tier.height, TREE.radialSegments, 1), stdMat(color, { flat: true }), [0, tier.y + tier.height / 2, 0], { receive: true });
  });

  // 장식 공
  const ornPts = pointsOnTiers(TREE.ornamentsPerRadius, 0.08, 0.45, 0.1, rng);
  const orn = new THREE.InstancedMesh(new THREE.SphereGeometry(TREE.ornamentRadius, 12, 8), new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.5 }), ornPts.length);
  const m = new THREE.Matrix4();
  ornPts.forEach((p, i) => {
    m.makeTranslation(p.pos);
    orn.setMatrixAt(i, m);
    orn.setColorAt(i, new THREE.Color(pick(rng, COLORS.ornaments)));
  });
  orn.castShadow = true;
  group.add(orn);

  // 전구 (깜빡임은 instanceColor로)
  const lightPts = pointsOnTiers(TREE.lightsPerRadius, 0.03, 0.7, 0.05, rng);
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(TREE.lightRadius, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), lightPts.length);
  const baseColors: THREE.Color[] = [];
  const speeds: number[] = [];
  const phases: number[] = [];
  lightPts.forEach((p, i) => {
    m.makeTranslation(p.pos);
    bulbs.setMatrixAt(i, m);
    const c = new THREE.Color(pick(rng, COLORS.treeLights));
    baseColors.push(c);
    speeds.push(range(rng, TREE.lightTwinkleSpeedMin, TREE.lightTwinkleSpeedMax));
    phases.push(rng() * Math.PI * 2);
    bulbs.setColorAt(i, c);
  });
  group.add(bulbs);

  // 꼭대기 별
  const star = addMesh(group, createStarGeometry(TREE.starOuter, TREE.starInner, TREE.starDepth), stdMat(COLORS.treeStar, { emissive: COLORS.treeStar, emissiveIntensity: 0.8, metalness: 0.3, roughness: 0.4 }), [0, TREE.starY, 0]);

  // 트리 불빛
  const glow = new THREE.PointLight(LIGHTS.treeGlowColor, LIGHTS.treeGlowIntensity, LIGHTS.treeGlowDistance, LIGHTS.treeGlowDecay);
  glow.position.set(0, LIGHTS.treeGlowHeight, 0);
  group.add(glow);

  // 선물 더미
  for (let i = 0; i < TREE.giftCount; i++) {
    const a = (i / TREE.giftCount) * Math.PI * 2 + range(rng, -0.2, 0.2);
    const r = TREE.potRadius + range(rng, 0.9, 1.8);
    const gift = createGift(range(rng, 0.6, 1.0), pick(rng, COLORS.gifts), pick(rng, COLORS.ribbons));
    gift.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    gift.rotation.y = rng() * Math.PI;
    group.add(gift);
  }

  const colliders: CircleCollider[] = [{ x: TREE.position.x, z: TREE.position.z, radius: TREE.colliderRadius }];
  const tmp = new THREE.Color();

  return {
    object: group,
    colliders,
    update(t: number) {
      star.rotation.y = t * TREE.starSpin;
      for (let i = 0; i < baseColors.length; i++) {
        const k = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * speeds[i] + phases[i]));
        bulbs.setColorAt(i, tmp.copy(baseColors[i]).multiplyScalar(k));
      }
      if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
    },
  };
}
