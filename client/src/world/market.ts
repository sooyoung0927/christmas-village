import * as THREE from 'three';
import { COLORS, GLOW, LAMPS, LIGHT_POOL, MARKET, MINI_TREES, PINES } from '../constants';
import type { CircleCollider } from '../core/collision';
import { addMesh, stdMat } from '../utils/materials';
import { createLightPool, createStringLights, type StringSpan } from './lightFx';
import { getPineGeometry, getPineMaterial } from './pines';

function signTexture(text: string, bg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 96);
  g.strokeStyle = '#f0c77e';
  g.lineWidth = 6;
  g.strokeRect(5, 5, 502, 86);
  g.fillStyle = '#fff3dc';
  g.font = '54px Jua, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 52);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 노점 하나 (로컬: 정면 +Z, 바닥 중심 원점) */
function buildStall(i: number, spans: StringSpan[]): { group: THREE.Group; light: THREE.PointLight } {
  const S = MARKET;
  const g = new THREE.Group();
  const wood = stdMat(S.woodColors[i % S.woodColors.length]);
  const dark = stdMat(0x3a2418);
  const W = S.width;
  const D = S.depth;
  const H = S.height;

  addMesh(g, new THREE.BoxGeometry(W, 0.15, D), dark, [0, 0.075, 0], { receive: true });
  addMesh(g, new THREE.BoxGeometry(W, H, 0.12), wood, [0, H / 2, -D / 2 + 0.06]);
  for (const s of [-1, 1]) addMesh(g, new THREE.BoxGeometry(0.12, H, D), wood, [(s * (W - 0.12)) / 2, H / 2, 0]);
  addMesh(g, new THREE.BoxGeometry(W, S.counterHeight, 0.3), wood, [0, S.counterHeight / 2, D / 2 - 0.15]);
  addMesh(g, new THREE.BoxGeometry(W + 0.1, 0.08, 0.45), dark, [0, S.counterHeight + 0.04, D / 2 - 0.15]);

  // 안쪽이 따뜻하게 빛나는 뒷벽
  const inside = new THREE.MeshBasicMaterial({ color: new THREE.Color(S.insideColor).multiplyScalar(GLOW.stallInside) });
  addMesh(g, new THREE.PlaneGeometry(W - 0.3, H - 0.5), inside, [0, H / 2 + 0.15, -D / 2 + 0.13], { cast: false });

  // 진열대 위 머그잔·과자
  const goods = [0xc8202f, 0xf3d9a0, 0x2f7a46, 0xe8b84a];
  for (let k = 0; k < 5; k++) {
    addMesh(g, new THREE.CylinderGeometry(0.09, 0.08, 0.18, 8), stdMat(goods[(k + i) % goods.length]), [-W / 2 + 0.45 + k * 0.5, S.counterHeight + 0.17, D / 2 - 0.15]);
  }

  // 지붕 (앞뒤로 기운 박공) + 눈
  const run = D / 2 + S.roofOverhang;
  const slope = Math.atan2(S.roofRise, run);
  const len = Math.hypot(run, S.roofRise);
  for (const side of [1, -1]) {
    const zMid = (side * run) / 2;
    const slab = addMesh(g, new THREE.BoxGeometry(W + 0.5, 0.14, len), stdMat(S.roofColor), [0, H + S.roofRise / 2, zMid]);
    slab.rotation.x = side * slope;
    const snow = addMesh(g, new THREE.BoxGeometry(W + 0.55, 0.12, len + 0.04), stdMat(COLORS.snowbank), [0, H + S.roofRise / 2 + 0.12, zMid + side * Math.sin(slope) * 0.12], { receive: true });
    snow.rotation.x = side * slope;
  }

  // 간판 (처마 아래)
  const tex = signTexture(S.signs[i % S.signs.length], S.awningColors[i % S.awningColors.length]);
  const signMat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.45 });
  addMesh(g, new THREE.BoxGeometry(W * 0.86, 0.48, 0.06), [dark, dark, dark, dark, signMat, dark], [0, H - 0.25, D / 2 + 0.05], { cast: false });

  // 뒷면: 덧창 달린 불 켜진 창 + 화환 (광장 어느 쪽에서 봐도 따뜻하게)
  const B = S.backWindow;
  const backZ = -D / 2 - 0.01;
  addMesh(g, new THREE.BoxGeometry(B.width + 0.16, B.height + 0.16, 0.05), dark, [0, B.y, backZ - 0.01], { cast: false });
  const pane = addMesh(g, new THREE.PlaneGeometry(B.width, B.height), new THREE.MeshBasicMaterial({ color: new THREE.Color(S.insideColor).multiplyScalar(GLOW.window) }), [0, B.y, backZ - 0.04], { cast: false });
  pane.rotation.y = Math.PI;
  for (const s of [-1, 1]) {
    addMesh(g, new THREE.BoxGeometry(B.width * 0.42, B.height + 0.1, 0.04), stdMat(i % 2 === 0 ? 0x2f6b3a : 0xa8303a), [s * (B.width / 2 + B.width * 0.23), B.y, backZ - 0.03], { cast: false });
  }
  const wreath = addMesh(g, new THREE.TorusGeometry(S.wreathRadius, 0.08, 6, 16), stdMat(0x2a6638, { flat: true }), [W / 2 - 0.45, H - 0.55, backZ - 0.05], { cast: false });
  wreath.rotation.y = Math.PI;
  addMesh(g, new THREE.SphereGeometry(0.07, 6, 4), stdMat(0xc8202f), [W / 2 - 0.45, H - 0.55 - S.wreathRadius, backZ - 0.1], { cast: false });

  // 처마 전구줄 (앞·뒤)
  for (const side of [1, -1]) {
    const z = side * (D / 2 + S.roofOverhang * 0.7);
    spans.push({ from: new THREE.Vector3(-W / 2 - 0.2, H - 0.02, z), to: new THREE.Vector3(W / 2 + 0.2, H - 0.02, z), sag: 0.06 });
  }

  const light = new THREE.PointLight(S.insideColor, S.lightIntensity, S.lightDistance, 1.6);
  light.position.set(0, 1.9, D / 2 + 0.7);
  g.add(light);

  const pool = createLightPool(LIGHT_POOL.stallRadius, LIGHT_POOL.stallStrength);
  pool.position.set(0, 0.04, D / 2 + 1.6);
  g.add(pool);
  return { group: g, light };
}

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
  const pool = createLightPool(LIGHT_POOL.lampRadius, LIGHT_POOL.lampStrength);
  g.add(pool);
  return { group: g, top: L.poleHeight + hs * 0.9 };
}

/**
 * 광장의 크리스마스 마켓: 둥글게 선 노점들 + 가로등 + 가로등끼리 잇는 전구줄.
 * 노점마다 작은 조명이 하나씩 있고, 화질 'low'에서는 끌 수 있다.
 */
export function createMarket() {
  const S = MARKET;
  const L = LAMPS;
  const group = new THREE.Group();
  const colliders: CircleCollider[] = [];
  const spans: StringSpan[] = [];
  const lights: THREE.PointLight[] = [];
  const up = new THREE.Vector3(0, 1, 0);

  S.angles.forEach((a, i) => {
    const x = Math.cos(a) * S.radius;
    const z = Math.sin(a) * S.radius;
    const stallSpans: StringSpan[] = [];
    const { group: stall, light } = buildStall(i, stallSpans);
    stall.position.set(x, 0, z);
    stall.rotation.y = Math.atan2(-x, -z);
    stall.updateMatrixWorld(true);
    for (const sp of stallSpans) spans.push({ ...sp, from: sp.from.applyMatrix4(stall.matrixWorld), to: sp.to.applyMatrix4(stall.matrixWorld) });
    group.add(stall);
    lights.push(light);
    colliders.push({ x, z, radius: S.colliderRadius });
  });

  // 가로등 (출입로 방향은 비움) + 이웃 가로등끼리 전구줄
  const tops: THREE.Vector3[] = [];
  for (let k = 0; k < L.count; k++) {
    const a = (k / L.count) * Math.PI * 2 + Math.PI / L.count;
    if (L.skip.some((s) => Math.abs(Math.atan2(Math.sin(a - s), Math.cos(a - s))) < 0.3)) {
      tops.push(new THREE.Vector3(NaN, 0, 0));
      continue;
    }
    const x = Math.cos(a) * L.radius;
    const z = Math.sin(a) * L.radius;
    const { group: lamp, top } = buildLamp();
    lamp.position.set(x, 0, z);
    lamp.quaternion.setFromAxisAngle(up, a);
    group.add(lamp);
    tops.push(new THREE.Vector3(x, top, z));
    colliders.push({ x, z, radius: L.colliderRadius });
  }
  for (let k = 0; k < tops.length; k++) {
    const p = tops[k];
    const q = tops[(k + 1) % tops.length];
    if (!Number.isNaN(p.x) && !Number.isNaN(q.x)) spans.push({ from: p, to: q, sag: 0.07 });
  }

  // 전구를 감은 작은 전나무
  const M = MINI_TREES;
  const pineH = (PINES.tiers[PINES.tiers.length - 1].y + PINES.tiers[PINES.tiers.length - 1].height) * M.scale;
  const baseR = PINES.tiers[0].radius * M.scale;
  for (const a of M.angles) {
    const x = Math.cos(a) * M.radius;
    const z = Math.sin(a) * M.radius;
    const pine = new THREE.Mesh(getPineGeometry(), getPineMaterial());
    pine.position.set(x, 0, z);
    pine.scale.setScalar(M.scale);
    pine.castShadow = true;
    group.add(pine);
    // 아래에서 위로 감아 올라가는 나선 전구줄
    const turns = 3.2;
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 36; k++) {
      const f = k / 36;
      const y = 0.55 + f * (pineH - 0.9);
      const r = baseR * (1 - f * 0.92) + 0.08;
      const t = f * turns * Math.PI * 2 + a;
      pts.push(new THREE.Vector3(x + Math.cos(t) * r, y, z + Math.sin(t) * r));
    }
    for (let k = 0; k < pts.length - 1; k++) spans.push({ from: pts[k], to: pts[k + 1], sag: 0 });
    colliders.push({ x, z, radius: M.colliderRadius });
  }

  const strings = createStringLights(spans, 11);
  group.add(strings.object);

  return {
    object: group,
    colliders,
    setLightsEnabled(on: boolean) {
      for (const l of lights) l.visible = on;
    },
    update: strings.update,
  };
}
