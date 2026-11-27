import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { COLORS, GLOW, VILLAGE } from '../constants';
import { createRng, pick, range } from '../utils/random';
import { createStringLights, type StringSpan } from './lightFx';

/** 지오메트리에 정점 색을 칠한다. scale > 1 이면 번짐 대상(HDR) 색 */
function paint(geo: THREE.BufferGeometry, color: number, scale = 1): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(color).multiplyScalar(scale);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute('uv');
  return g;
}

interface HouseParts {
  body: THREE.BufferGeometry[];
  lit: THREE.BufferGeometry[];
  eaves: StringSpan[];
}

/**
 * 반목조 집 한 채 (로컬: 정면 +Z, 바닥 중심 원점). 정면은 박공(삼각 지붕면)이 보이는 유럽식.
 * 결과는 parts에 쌓고, 나중에 마을 전체를 한 번에 합친다.
 */
function buildHouse(rng: () => number, M: THREE.Matrix4, parts: HouseParts): void {
  const V = VILLAGE;
  const W = range(rng, V.widthMin, V.widthMax);
  const D = range(rng, V.depthMin, V.depthMax);
  const floors = Math.floor(range(rng, V.floorsMin, V.floorsMax + 0.999));
  const H = floors * V.floorHeight;
  const rise = (W / 2) * V.roofPitch;
  const ov = V.roofOverhang;
  const wall = pick(rng, V.walls);
  const roof = pick(rng, V.roofColors);
  const T = V.timber;
  const zF = D / 2;

  const add = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, rotZ = 0, rotX = 0, rotY = 0) => {
    geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rotX, rotY, rotZ)));
    geo.translate(x, y, z);
    geo.applyMatrix4(M);
    parts.body.push(paint(geo, color));
  };
  const addLit = (geo: THREE.BufferGeometry, color: number, scale: number, x: number, y: number, z: number, rotY = 0) => {
    geo.rotateY(rotY);
    geo.translate(x, y, z);
    geo.applyMatrix4(M);
    parts.lit.push(paint(geo, color, scale));
  };

  // 벽 + 다락(박공 삼각기둥)
  add(new THREE.BoxGeometry(W, H, D), wall, 0, H / 2, 0);
  const tri = new THREE.Shape();
  tri.moveTo(-W / 2, 0);
  tri.lineTo(W / 2, 0);
  tri.lineTo(0, rise);
  tri.closePath();
  const attic = new THREE.ExtrudeGeometry(tri, { depth: D, bevelEnabled: false });
  add(attic, wall, 0, H, -D / 2);

  // 지붕 두 장 + 눈
  const slope = Math.atan2(rise, W / 2);
  const slabLen = Math.hypot(W / 2 + ov, rise + ov * Math.tan(slope));
  for (const s of [-1, 1]) {
    // 용마루(0, H+rise) ~ 처마(s·(W/2+ov), H−ov·tanθ)의 가운데
    const cx = (s * (W / 2 + ov)) / 2;
    const cy = H + (rise - ov * Math.tan(slope)) / 2;
    add(new THREE.BoxGeometry(slabLen, 0.2, D + ov * 2), roof, cx, cy, 0, -s * slope);
    // 눈은 지붕면 법선(s·sinθ, cosθ) 쪽으로 살짝 띄운다
    const lift = 0.18;
    add(new THREE.BoxGeometry(slabLen + 0.04, 0.16, D + ov * 2 + 0.06), COLORS.snowbank, cx + s * Math.sin(slope) * lift, cy + Math.cos(slope) * lift, 0, -s * slope);
  }

  // 굴뚝
  if (rng() < V.chimneyChance) {
    const cx = range(rng, -W / 4, W / 4);
    const top = H + rise * (1 - Math.abs(cx) / (W / 2)) + 0.9;
    add(new THREE.BoxGeometry(0.55, 1.6, 0.55), 0x7a4038, cx, top - 0.8, range(rng, -D / 4, D / 4));
    add(new THREE.BoxGeometry(0.7, 0.18, 0.7), COLORS.snowbank, cx, top + 0.05, 0);
  }

  // 정면 반목조 나무 보/기둥 (층마다 가로, 양끝·사이 세로)
  const tb = V.timberColor;
  for (let f = 0; f <= floors; f++) add(new THREE.BoxGeometry(W, T, 0.08), tb, 0, Math.min(f * V.floorHeight, H - T / 2) + (f === 0 ? T / 2 : 0), zF + 0.04);
  const cols = Math.max(2, Math.round(W / 1.7));
  for (let i = 0; i <= cols; i++) {
    const x = -W / 2 + (W * i) / cols;
    add(new THREE.BoxGeometry(T, H, 0.08), tb, THREE.MathUtils.clamp(x, -W / 2 + T / 2, W / 2 - T / 2), H / 2, zF + 0.04);
  }
  // 박공 테두리 보
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(Math.hypot(W / 2, rise), T, 0.08), tb, (s * W) / 4, H + rise / 2, zF + 0.04, -s * slope);
  }

  // 창문: 정면은 칸마다, 옆면은 층마다 1~2개. 불 켜진 창은 발광 메시로
  const window = (x: number, y: number, z: number, rotY: number) => {
    const frame = new THREE.BoxGeometry(V.windowW + 0.16, V.windowH + 0.16, 0.05);
    frame.rotateY(rotY);
    add(frame, V.frameColor, x, y, z);
    const pane = new THREE.BoxGeometry(V.windowW, V.windowH, 0.06);
    const off = 0.02;
    const px = x + Math.sin(rotY) * off;
    const pz = z + Math.cos(rotY) * off;
    if (rng() < V.litChance) addLit(pane, V.windowLit, GLOW.window * range(rng, 0.75, 1.1), px, y, pz, rotY);
    else {
      pane.rotateY(rotY);
      add(pane, V.windowDark, px, y, pz);
    }
  };
  for (let f = 0; f < floors; f++) {
    const y = f * V.floorHeight + V.floorHeight * 0.55;
    for (let i = 0; i < cols; i++) {
      const x = -W / 2 + (W * (i + 0.5)) / cols;
      // 1층 가운데 칸은 문
      if (f === 0 && i === Math.floor(cols / 2)) {
        add(new THREE.BoxGeometry(1.05, 2.05, 0.08), V.doorColor, x, 1.03, zF + 0.05);
        addLit(new THREE.BoxGeometry(0.22, 0.3, 0.22), VILLAGE.windowLit, GLOW.lantern, x + 0.75, 2.2, zF + 0.2);
        continue;
      }
      window(x, y, zF + 0.03, 0);
    }
    for (const s of [-1, 1]) {
      const n = D > 7 ? 2 : 1;
      for (let k = 0; k < n; k++) window((s * W) / 2 + s * 0.03, y, -D / 2 + (D * (k + 1)) / (n + 1), (s * Math.PI) / 2);
    }
  }
  // 다락 창
  window(0, H + rise * 0.38, zF + 0.03, 0);

  // 처마 전구줄 (정면 박공 두 변)
  const eaveZ = zF + ov * 0.6;
  const lowL = new THREE.Vector3(-W / 2 - ov * 0.5, H - 0.05, eaveZ).applyMatrix4(M);
  const lowR = new THREE.Vector3(W / 2 + ov * 0.5, H - 0.05, eaveZ).applyMatrix4(M);
  const peak = new THREE.Vector3(0, H + rise + 0.05, eaveZ).applyMatrix4(M);
  parts.eaves.push({ from: lowL, to: peak, sag: 0.02 }, { from: peak, to: lowR, sag: 0.02 });
}

/**
 * 광장을 둘러싼 크리스마스 마켓 마을. 집 수십 채를 메시 두 개(벽·지붕 / 불 켜진 창)와 전구줄 하나로 그린다.
 * 집은 걸을 수 있는 반경 바깥에 있어 충돌체가 필요 없다.
 */
export function createVillage() {
  const V = VILLAGE;
  const rng = createRng(V.seed);
  const parts: HouseParts = { body: [], lit: [], eaves: [] };
  const inGap = (a: number) =>
    V.gaps.some((g) => Math.abs(Math.atan2(Math.sin(a - g.angle), Math.cos(a - g.angle))) < g.half);

  let a = 0;
  const end = Math.PI * 2 - 0.05;
  while (a < end) {
    const w = range(rng, V.widthMin, V.widthMax);
    const step = (w + V.gap) / V.frontRadius;
    const mid = a + step / 2;
    a += step;
    if (inGap(mid)) continue;
    const d = range(rng, V.depthMin, V.depthMax);
    const r = V.frontRadius + d / 2;
    const x = Math.cos(mid) * r;
    const z = Math.sin(mid) * r;
    const M = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-x, -z)), new THREE.Vector3(1, 1, 1));
    buildHouse(rng, M, parts);
  }

  const group = new THREE.Group();
  const body = new THREE.Mesh(mergeGeometries(parts.body), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 }));
  body.castShadow = body.receiveShadow = true;
  const lit = new THREE.Mesh(mergeGeometries(parts.lit), new THREE.MeshBasicMaterial({ vertexColors: true }));
  const strings = createStringLights(parts.eaves, V.seed + 1);
  group.add(body, lit, strings.object);

  return {
    object: group,
    /** 카메라 가림 검사 대상 (벽·지붕) */
    occluder: body,
    update: strings.update,
  };
}
