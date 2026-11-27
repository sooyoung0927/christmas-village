import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { COLORS, PHOTO_STUDIO, PINES, WORLD } from '../constants';
import type { CircleCollider } from '../core/collision';
import type { StringSpan } from './lightFx';
import { paintGeometry } from '../utils/materials';
import { createRng, range } from '../utils/random';

let sharedGeometry: THREE.BufferGeometry | null = null;
let sharedMaterial: THREE.MeshStandardMaterial | null = null;

/** 침엽수 1그루 지오메트리 (기둥 + 3단 원뿔 + 눈 모자), 높이 약 5.3m, 바닥 중심 기준 */
export function getPineGeometry(): THREE.BufferGeometry {
  if (sharedGeometry) return sharedGeometry;
  const seg = PINES.radialSegments;
  const parts: THREE.BufferGeometry[] = [];

  const t = PINES.trunk;
  const trunk = new THREE.CylinderGeometry(t.radiusTop, t.radiusBottom, t.height, 6);
  trunk.translate(0, t.height / 2, 0);
  parts.push(paintGeometry(trunk, COLORS.trunk));

  for (const tier of PINES.tiers) {
    const cone = new THREE.ConeGeometry(tier.radius, tier.height, seg, 1);
    cone.translate(0, tier.y + tier.height / 2, 0);
    parts.push(paintGeometry(cone, COLORS.pine));
  }

  // 맨 위 단 꼭대기에 같은 비율의 흰 원뿔을 살짝 크게 씌운다
  const top = PINES.tiers[PINES.tiers.length - 1];
  const capH = PINES.snowCapHeight;
  const capR = (top.radius * capH) / top.height;
  const cap = new THREE.ConeGeometry(capR * 1.08, capH * 1.04, seg, 1);
  cap.translate(0, top.y + top.height - (capH * 1.04) / 2 + 0.02, 0);
  parts.push(paintGeometry(cap, COLORS.pineSnow));

  sharedGeometry = mergeGeometries(parts);
  return sharedGeometry;
}

export function getPineMaterial(): THREE.MeshStandardMaterial {
  sharedMaterial ??= new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 });
  return sharedMaterial;
}

/** 마을을 둘러싼 숲. InstancedMesh 하나로 그린다. */
export function createPines(seed: number) {
  const rng = createRng(seed);
  const mesh = new THREE.InstancedMesh(getPineGeometry(), getPineMaterial(), PINES.count);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const colliders: CircleCollider[] = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const zone = PHOTO_STUDIO.position;
  let placed = 0;
  let guard = 0;

  while (placed < PINES.count && guard++ < PINES.count * 20) {
    const a = rng() * Math.PI * 2;
    // 안쪽에 더 촘촘하도록 sqrt 대신 선형 분포
    const r = range(rng, PINES.innerRadius, PINES.outerRadius);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (Math.hypot(x - zone.x, z - zone.z) < PINES.studioClearance) continue;

    const s = range(rng, PINES.scaleMin, PINES.scaleMax);
    q.setFromAxisAngle(up, rng() * Math.PI * 2);
    m.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s * range(rng, 0.9, 1.15), s));
    mesh.setMatrixAt(placed++, m);

    if (r - PINES.colliderRadius * s < WORLD.walkRadius) colliders.push({ x, z, radius: PINES.colliderRadius * s });
  }
  mesh.count = placed;

  return { object: mesh, colliders };
}

/**
 * 전나무(getPineGeometry)를 아래에서 위로 감아 올라가는 나선 전구줄 구간들.
 * center는 나무 밑동 (전구줄과 같은 좌표계), scale은 나무 배율.
 */
export function pineLightSpans(center: THREE.Vector3, scale: number, phase = 0): StringSpan[] {
  const top = PINES.tiers[PINES.tiers.length - 1];
  const height = (top.y + top.height) * scale;
  const baseR = PINES.tiers[0].radius * scale;
  const turns = PINES.lightTurns;
  const n = 40;
  const pts: THREE.Vector3[] = [];
  for (let k = 0; k <= n; k++) {
    const f = k / n;
    const y = PINES.lightStart * scale + f * (height - PINES.lightTopGap * scale);
    const r = baseR * (1 - f * 0.92) + 0.08;
    const t = f * turns * Math.PI * 2 + phase;
    pts.push(new THREE.Vector3(center.x + Math.cos(t) * r, center.y + y, center.z + Math.sin(t) * r));
  }
  const spans: StringSpan[] = [];
  for (let k = 0; k < n; k++) spans.push({ from: pts[k], to: pts[k + 1], sag: 0 });
  return spans;
}
