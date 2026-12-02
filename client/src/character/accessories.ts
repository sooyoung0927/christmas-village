import * as THREE from 'three';
import { ACCESSORY, COLORS } from '../constants';
import { addMesh, stdMat } from '../utils/materials';

import type { Accessory } from '../../../shared/appearance';

// 장식 목록은 서버(멀티플레이 검증)와 함께 쓰는 shared/appearance.ts에 있다
export { ACCESSORIES, type Accessory } from '../../../shared/appearance';

/** 눈사람 몸 구조 (아래 → 위 구의 중심 높이/반지름) */
export interface SnowmanLayout {
  centers: number[];
  radii: number[];
}

/** 구 표면 위의 점. yaw = 좌우(0 = 정면 +Z), pitch = 상하 */
export function onSphere(center: number, r: number, yaw: number, pitch: number): [number, number, number] {
  return [Math.sin(yaw) * Math.cos(pitch) * r, center + Math.sin(pitch) * r, Math.cos(yaw) * Math.cos(pitch) * r];
}

function addScarf(parent: THREE.Object3D, L: SnowmanLayout): number {
  const S = ACCESSORY.scarf;
  const last = L.radii.length - 1;
  const hc = L.centers[last];
  const hr = L.radii[last];
  const drop = (last === 0 ? S.neckDropSingle : S.neckDrop) * hr;
  const neckY = hc - drop;
  // 그 높이에서 머리 구의 단면 반지름 + 두께 약간
  const ringR = Math.sqrt(Math.max(hr * hr - drop * drop, 0)) + hr * S.tube * 0.5;
  const tube = hr * S.tube;
  const red = stdMat(COLORS.scarf);

  addMesh(parent, new THREE.TorusGeometry(ringR, tube, 10, 28), red, [0, neckY, 0], { rotation: [Math.PI / 2, 0, 0] });
  addMesh(parent, new THREE.TorusGeometry(ringR, tube * 0.35, 6, 28), stdMat(COLORS.scarfStripe), [0, neckY, 0], { rotation: [Math.PI / 2, 0, 0], scale: [1.04, 1.04, 1], cast: false });

  // 늘어진 꼬리
  const tail = new THREE.BoxGeometry(hr * S.tailWidth, hr * S.tailLength, hr * S.tailDepth);
  tail.translate(0, (-hr * S.tailLength) / 2, 0);
  addMesh(parent, tail, red, [ringR * 0.45, neckY, ringR * 0.85], { rotation: [0.35, 0, 0.18] });
  return 0;
}

function addSantaHat(parent: THREE.Object3D, L: SnowmanLayout): number {
  const H = ACCESSORY.santaHat;
  const last = L.radii.length - 1;
  const hc = L.centers[last];
  const hr = L.radii[last];
  const rise = H.brimRise * hr;
  const brimR = Math.sqrt(hr * hr - rise * rise) + hr * H.brimTube * 0.4;

  const hat = new THREE.Group();
  hat.position.set(0, hc + rise, 0);
  hat.rotation.set(H.tiltBack, 0, H.tilt);
  addMesh(hat, new THREE.TorusGeometry(brimR, hr * H.brimTube, 10, 28), stdMat(COLORS.fur), [0, 0, 0], { rotation: [Math.PI / 2, 0, 0] });
  const coneH = hr * H.coneHeight;
  addMesh(hat, new THREE.ConeGeometry(brimR * 0.95, coneH, 20), stdMat(COLORS.santaRed), [0, coneH / 2, 0]);
  addMesh(hat, new THREE.SphereGeometry(hr * H.pompom, 12, 10), stdMat(COLORS.fur), [0, coneH, 0]);
  parent.add(hat);
  // 머리 꼭대기 위로 솟은 높이 (이름표 위치용, 기울기 무시한 근사)
  return rise + coneH + hr * H.pompom - hr;
}

function addTie(parent: THREE.Object3D, L: SnowmanLayout): number {
  const T = ACCESSORY.tie;
  const last = L.radii.length - 1;
  // 2·3단: 머리 바로 아래 구, 1단: 머리 아래쪽
  const idx = Math.max(0, last - 1);
  const c = L.centers[idx];
  const r = L.radii[idx];
  const knotPitch = last === 0 ? -0.55 : T.knotPitch;
  const bladePitch = last === 0 ? -0.85 : T.bladePitch;
  const s = r / 0.55; // 기준 몸통 반지름 대비 크기

  const knot = addMesh(parent, new THREE.BoxGeometry(T.knotSize * s, T.knotSize * s, T.knotSize * s * 0.6), stdMat(COLORS.tieKnot), onSphere(c, r * 1.01, 0, knotPitch));
  knot.rotation.x = -knotPitch;

  // 4각 원기둥을 납작하게 = 마름모꼴 넥타이
  const blade = new THREE.CylinderGeometry(T.bladeTop * s, T.bladeBottom * s, T.bladeLength * s, 4, 1);
  blade.rotateY(Math.PI / 4);
  blade.scale(1, 1, 0.25);
  addMesh(parent, blade, stdMat(COLORS.tie), onSphere(c, r * 1.02, 0, bladePitch), { rotation: [-bladePitch, 0, 0] }); // 표면 접선 방향으로 기울임
  return 0;
}

/** 귀마개: 머리 위를 넘는 머리띠 + 양옆 털공. 모자·왕관을 같이 쓰면 머리띠는 그 속에 숨은 셈이라 털공만 */
function addEarmuffs(parent: THREE.Object3D, L: SnowmanLayout, band = true): number {
  const E = ACCESSORY.earmuffs;
  const last = L.radii.length - 1;
  const hc = L.centers[last];
  const hr = L.radii[last];
  // 반원 머리띠 (좌우 귀를 잇는 아치)
  if (band) addMesh(parent, new THREE.TorusGeometry(hr * 1.02, hr * E.band, 8, 24, Math.PI), stdMat(E.bandColor), [0, hc, 0], { cast: false });
  const puff = new THREE.SphereGeometry(hr * E.puff, 14, 10);
  for (const s of [-1, 1]) addMesh(parent, puff, stdMat(E.color, { roughness: 1 }), [s * hr * 1.0, hc, 0], { scale: [0.7, 1, 1] });
  return band ? hr * (0.02 + E.band) : 0;
}

/** 루돌프 뿔: 머리 위 좌우로 갈라진 가지 + 빨간 코 */
function addAntlers(parent: THREE.Object3D, L: SnowmanLayout): number {
  const A = ACCESSORY.antlers;
  const last = L.radii.length - 1;
  const hc = L.centers[last];
  const hr = L.radii[last];
  const mat = stdMat(A.color);
  const len = hr * A.length;
  const branch = (len2: number, r: number) => {
    const g = new THREE.CylinderGeometry(r * 0.7, r, len2, 6);
    g.translate(0, len2 / 2, 0);
    return g;
  };
  for (const s of [-1, 1]) {
    const root = new THREE.Group();
    root.position.set(...onSphere(hc, hr * 0.92, s * A.spread, 1.0));
    root.rotation.z = -s * 0.45;
    addMesh(root, branch(len, hr * A.radius), mat);
    // 곁가지 두 개
    addMesh(root, branch(len * 0.45, hr * A.radius * 0.8), mat, [0, len * 0.45, 0], { rotation: [0, 0, s * 0.9] });
    addMesh(root, branch(len * 0.35, hr * A.radius * 0.7), mat, [0, len * 0.75, 0], { rotation: [0, 0, -s * 0.8] });
    parent.add(root);
  }
  // 당근 코 위에 씌우는 빨간 코
  addMesh(parent, new THREE.SphereGeometry(hr * 0.15, 12, 10), stdMat(A.nose, { emissive: A.nose, emissiveIntensity: 0.6 }), [0, hc - hr * 0.03, hr * 1.12], { cast: false });
  return len * 0.85 - hr * 0.08;
}

/** 금빛 왕관: 뾰족한 테두리 + 보석 */
function addCrown(parent: THREE.Object3D, L: SnowmanLayout): number {
  const C = ACCESSORY.crown;
  const last = L.radii.length - 1;
  const hc = L.centers[last];
  const hr = L.radii[last];
  const r = hr * C.radius;
  const h = hr * C.height;
  const y = hc + Math.sqrt(Math.max(hr * hr - r * r, 0)) - h * 0.1;
  const gold = stdMat(C.color, { metalness: 0.6, roughness: 0.3, emissive: C.color, emissiveIntensity: 0.15 });
  addMesh(parent, new THREE.CylinderGeometry(r, r * 1.02, h * 0.45, 20, 1, true), gold, [0, y + h * 0.22, 0]);
  for (let i = 0; i < C.points; i++) {
    const a = (i / C.points) * Math.PI * 2;
    addMesh(parent, new THREE.ConeGeometry(hr * 0.1, h * 0.6, 6), gold, [Math.sin(a) * r, y + h * 0.75, Math.cos(a) * r]);
    addMesh(parent, new THREE.SphereGeometry(hr * 0.06, 8, 6), stdMat(C.gems[i % C.gems.length], { metalness: 0.2, roughness: 0.2 }), [Math.sin(a) * r * 1.02, y + h * 0.22, Math.cos(a) * r * 1.02], { cast: false });
  }
  return y + h - (hc + hr);
}

/** 장식들을 parent에 추가하고, 머리 꼭대기 위로 가장 높이 솟은 높이를 반환한다. */
export function addAccessories(list: readonly Accessory[], parent: THREE.Object3D, layout: SnowmanLayout): number {
  const covered = list.includes('santaHat') || list.includes('crown');
  let top = 0;
  for (const a of list) top = Math.max(top, a === 'earmuffs' ? addEarmuffs(parent, layout, !covered) : addAccessory(a, parent, layout));
  return top;
}

function addAccessory(kind: Accessory, parent: THREE.Object3D, layout: SnowmanLayout): number {
  switch (kind) {
    case 'scarf':
      return addScarf(parent, layout);
    case 'santaHat':
      return addSantaHat(parent, layout);
    case 'tie':
      return addTie(parent, layout);
    case 'earmuffs':
      return addEarmuffs(parent, layout);
    case 'antlers':
      return addAntlers(parent, layout);
    case 'crown':
      return addCrown(parent, layout);
  }
}
