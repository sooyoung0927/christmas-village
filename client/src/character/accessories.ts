import * as THREE from 'three';
import { ACCESSORY, COLORS } from '../constants';
import { addMesh, stdMat } from '../utils/materials';

export type Accessory = 'none' | 'scarf' | 'santaHat' | 'tie';
export const ACCESSORIES: readonly Accessory[] = ['none', 'scarf', 'santaHat', 'tie'];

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

/** 장식을 parent에 추가하고, 머리 꼭대기 위로 추가된 높이를 반환한다. */
export function addAccessory(kind: Accessory, parent: THREE.Object3D, layout: SnowmanLayout): number {
  switch (kind) {
    case 'scarf':
      return addScarf(parent, layout);
    case 'santaHat':
      return addSantaHat(parent, layout);
    case 'tie':
      return addTie(parent, layout);
    case 'none':
      return 0;
  }
}
