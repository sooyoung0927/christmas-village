import * as THREE from 'three';
import { COLORS, GLOW, LIGHT_POOL, LIGHTS, TREE } from '../constants';
import type { CircleCollider } from '../core/collision';
import { addMesh, stdMat } from '../utils/materials';
import { createRng, pick, range } from '../utils/random';
import { createGift } from './gift';
import { createLightPool } from './lightFx';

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

/** 가지 끝이 들쭉날쭉한 원뿔 단: 밑단 둘레의 홀수 꼭짓점을 안쪽·위로 당겨 가지 사이 홈을 만든다 */
function createTierGeometry(radius: number, height: number): THREE.BufferGeometry {
  const seg = TREE.tierSegments;
  const geo = new THREE.ConeGeometry(radius, height, seg, 2);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const ring = Math.round(((height / 2 - v.y) / height) * 2); // 0 = 꼭대기, 2 = 밑단
    if (ring === 0) continue;
    const k = Math.round(((Math.atan2(v.z, v.x) + Math.PI * 2) % (Math.PI * 2)) / ((Math.PI * 2) / seg));
    if (ring === 2 && k % 2 === 1) {
      v.x *= TREE.notchInset;
      v.z *= TREE.notchInset;
      v.y += height * TREE.notchLift;
    } else if (ring === 1) {
      // 중간 둘레도 살짝 흔들어 매끈한 원뿔 느낌을 줄인다
      const s = k % 2 === 0 ? 1.04 : 0.96;
      v.x *= s;
      v.z *= s;
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** 높이 y에서 트리 바깥 반지름 (겹친 단 중 가장 바깥) */
function outerRadiusAt(y: number): number {
  let r = 0;
  for (const t of TREE.tiers) if (y >= t.y && y <= t.y + t.height) r = Math.max(r, t.radius * (1 - (y - t.y) / t.height));
  return r;
}

/** 빛무리 스프라이트 텍스처 */
function haloTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,236,170,0.9)');
  grad.addColorStop(0.3, 'rgba(255,200,110,0.35)');
  grad.addColorStop(1, 'rgba(255,170,80,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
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
  addMesh(group, new THREE.CylinderGeometry(TREE.potRadius, TREE.potRadius * 0.85, TREE.potHeight, 16), stdMat(COLORS.treePot), [0, TREE.potHeight / 2, 0], { receive: true });
  addMesh(group, new THREE.TorusGeometry(TREE.potRadius, 0.12, 8, 24), stdMat(COLORS.gold, { metalness: 0.4, roughness: 0.5 }), [0, TREE.potHeight, 0], { rotation: [Math.PI / 2, 0, 0] });
  addMesh(group, new THREE.CylinderGeometry(0.45, 0.55, TREE.trunkHeight, 8), stdMat(COLORS.trunk), [0, TREE.trunkHeight / 2, 0]);

  // 단 (진/연 초록 번갈아). 카메라 가림 검사는 이 단들로만 (전구 수백 개는 제외)
  const tierMeshes: THREE.Mesh[] = [];
  TREE.tiers.forEach((tier, i) => {
    const color = i % 2 === 0 ? COLORS.treeGreen : COLORS.treeGreenDark;
    tierMeshes.push(addMesh(group, createTierGeometry(tier.radius, tier.height), stdMat(color, { flat: true, roughness: 0.95 }), [0, tier.y + tier.height / 2, 0], { receive: true }));
  });

  // 장식 공
  const ornPts = pointsOnTiers(TREE.ornamentsPerRadius, 0.08, 0.5, 0.06, rng);
  const orn = new THREE.InstancedMesh(new THREE.SphereGeometry(TREE.ornamentRadius, 12, 8), new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.6 }), ornPts.length);
  const m = new THREE.Matrix4();
  ornPts.forEach((p, i) => {
    m.makeTranslation(p.pos);
    orn.setMatrixAt(i, m);
    orn.setColorAt(i, new THREE.Color(pick(rng, COLORS.ornaments)));
  });
  orn.castShadow = true;
  group.add(orn);

  // 전구 (깜빡임은 instanceColor로)
  const lightPts = pointsOnTiers(TREE.lightsPerRadius, 0.03, 0.85, 0.04, rng);
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(TREE.lightRadius, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), lightPts.length);
  const baseColors: THREE.Color[] = [];
  const speeds: number[] = [];
  const phases: number[] = [];
  lightPts.forEach((p, i) => {
    m.makeTranslation(p.pos);
    bulbs.setMatrixAt(i, m);
    const c = new THREE.Color(pick(rng, COLORS.treeLights)).multiplyScalar(GLOW.bulb);
    baseColors.push(c);
    speeds.push(range(rng, TREE.lightTwinkleSpeedMin, TREE.lightTwinkleSpeedMax));
    phases.push(rng() * Math.PI * 2);
    bulbs.setColorAt(i, c);
  });
  group.add(bulbs);

  // 꼭대기 별
  const star = addMesh(
    group,
    createStarGeometry(TREE.starOuter, TREE.starInner, TREE.starDepth),
    new THREE.MeshStandardMaterial({ color: COLORS.treeStar, emissive: COLORS.treeStar, emissiveIntensity: GLOW.star, metalness: 0.3, roughness: 0.4 }),
    [0, TREE.starY, 0],
  );
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  halo.scale.setScalar(TREE.starHalo);
  halo.position.set(0, TREE.starY, 0);
  group.add(halo);

  // 금색 장식줄: 아래에서 위로 감아 올라간다
  const top = TREE.tiers[TREE.tiers.length - 1];
  const yMin = TREE.tiers[0].y + 0.4;
  const yMax = top.y + top.height * 0.7;
  const spiral: THREE.Vector3[] = [];
  for (let i = 0; i <= 240; i++) {
    const f = i / 240;
    const y = yMin + (yMax - yMin) * f;
    const a = f * TREE.garlandTurns * Math.PI * 2;
    const r = outerRadiusAt(y) * 0.93 + 0.08;
    spiral.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  addMesh(
    group,
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spiral), 480, TREE.garlandRadius, 6),
    stdMat(COLORS.garland, { metalness: 0.6, roughness: 0.35, emissive: COLORS.garland, emissiveIntensity: 0.25 }),
    [0, 0, 0],
    { cast: false },
  );

  // 트리 아래 따뜻한 빛
  group.add(createLightPool(LIGHT_POOL.treeRadius, LIGHT_POOL.treeStrength));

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
    occluders: tierMeshes as THREE.Object3D[],
    update(t: number) {
      star.rotation.y = t * TREE.starSpin;
      for (let i = 0; i < baseColors.length; i++) {
        const k = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * speeds[i] + phases[i]));
        bulbs.setColorAt(i, tmp.copy(baseColors[i]).multiplyScalar(k));
      }
      if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
    },
  };
}
