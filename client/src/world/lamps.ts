import * as THREE from 'three';
import { GLOW, LAMPS, LIGHT_POOL, VENDING } from '../constants';
import type { CircleCollider } from '../core/collision';
import { addMesh, stdMat } from '../utils/materials';
import { createLightPool, createStringLights, type StringSpan } from './lightFx';

/** 가로등 하나 (로컬 원점 = 바닥). 등불 높이를 돌려준다 */
function buildLamp(): { group: THREE.Group; top: number } {
  const L = LAMPS;
  const g = new THREE.Group();
  const iron = stdMat(L.color, { roughness: 0.5, metalness: 0.4 });
  addMesh(g, new THREE.CylinderGeometry(0.16, 0.2, 0.3, 8), iron, [0, 0.15, 0]);
  addMesh(g, new THREE.CylinderGeometry(L.poleRadius, L.poleRadius * 1.3, L.poleHeight, 8), iron, [0, L.poleHeight / 2, 0]);
  const hs = L.headSize;
  const glass = new THREE.MeshBasicMaterial({ color: new THREE.Color(L.lanternColor).multiplyScalar(GLOW.lantern) });
  addMesh(g, new THREE.BoxGeometry(hs, hs * 1.3, hs), glass, [0, L.poleHeight + hs * 0.65, 0], { cast: false });
  const cap = new THREE.ConeGeometry(hs * 0.85, hs * 0.6, 4);
  cap.rotateY(Math.PI / 4);
  addMesh(g, cap, iron, [0, L.poleHeight + hs * 1.6, 0]);
  addMesh(g, new THREE.SphereGeometry(0.05, 6, 4), iron, [0, L.poleHeight + hs * 2, 0]);
  g.add(createLightPool(LIGHT_POOL.lampRadius, LIGHT_POOL.lampStrength));
  return { group: g, top: L.poleHeight + hs * 0.9 };
}

/** 광장을 둥글게 두른 가로등 + 이웃 가로등끼리 잇는 전구줄 (구역 입구 앞은 비움) */
export function createLamps() {
  const L = LAMPS;
  const group = new THREE.Group();
  const colliders: CircleCollider[] = [];
  const spans: StringSpan[] = [];
  const up = new THREE.Vector3(0, 1, 0);

  const tops: (THREE.Vector3 | null)[] = [];
  for (let k = 0; k < L.count; k++) {
    const a = (k / L.count) * Math.PI * 2 + Math.PI / L.count;
    if (L.skip.some((s) => Math.abs(Math.atan2(Math.sin(a - s), Math.cos(a - s))) < 0.3)) {
      tops.push(null);
      continue;
    }
    // 자판기 뒤로 옮겨 세운 가로등 하나 (같은 방향 기준으로 세워야 등이 바깥을 향한다)
    const moved = k === VENDING.lampIndex;
    const la = moved ? VENDING.angle : a;
    const lr = moved ? VENDING.radius + VENDING.lampBehind : L.radius;
    const x = Math.cos(la) * lr;
    const z = Math.sin(la) * lr;
    const { group: lamp, top } = buildLamp();
    lamp.position.set(x, 0, z);
    lamp.quaternion.setFromAxisAngle(up, la);
    group.add(lamp);
    tops.push(new THREE.Vector3(x, top, z));
    colliders.push({ x, z, radius: L.colliderRadius });
  }
  for (let k = 0; k < tops.length; k++) {
    const p = tops[k];
    const q = tops[(k + 1) % tops.length];
    if (p && q && !L.noStringAfter.includes(k)) spans.push({ from: p, to: q, sag: 0.07 });
  }

  const strings = createStringLights(spans, 11);
  group.add(strings.object);
  return { object: group, colliders, update: strings.update };
}
