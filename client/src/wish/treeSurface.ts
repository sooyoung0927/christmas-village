import * as THREE from 'three';
import { WISH_Y_MAX, WISH_Y_MIN } from '../../../shared/wish';
import { TREE, WISH_PLACE, WISH_TREE } from '../constants';

/** 높이 y에서 트리 바깥 표면 반지름과 그 단의 기울기(반지름 변화 / 높이). 겹친 단 중 가장 바깥 것. */
export function surfaceAt(y: number): { radius: number; slope: number } {
  let radius = 0;
  let slope = 0;
  for (const t of TREE.tiers) {
    if (y < t.y || y > t.y + t.height) continue;
    const r = t.radius * (1 - (y - t.y) / t.height);
    if (r > radius) {
      radius = r;
      slope = t.radius / t.height;
    }
  }
  return { radius: radius * WISH_PLACE.surfaceInset, slope };
}

export interface SurfacePlacement {
  position: THREE.Vector3;
  outward: THREE.Vector3;
  /** 표면 기울기에 맞춰 메모 윗부분을 트리 쪽으로 눕히는 각도 */
  tilt: number;
}

/** 바로 위에 튀어나온 윗단이 있으면 그 단 가지 끝 반지름 (메모가 가지 그늘에 가려지는 구간) */
function overhangAbove(y: number): number {
  let r = 0;
  for (const t of TREE.tiers) {
    const above = t.y - y;
    if (above > 0 && above <= WISH_PLACE.overhangZone) r = Math.max(r, t.radius * WISH_TREE.edgeInset);
  }
  return r;
}

/**
 * 트리 중심 기준 각도·높이 → 메모 위치.
 * 보통은 표면에 기울여 붙이고, 윗단 가지 바로 아래라면 가려지지 않게 그 가지 끝에 똑바로 매단다.
 */
export function placementOnSurface(angle: number, y: number): SurfacePlacement {
  const yy = THREE.MathUtils.clamp(y, WISH_Y_MIN, WISH_Y_MAX);
  const { radius, slope } = surfaceAt(yy);
  const hangR = overhangAbove(yy);
  if (hangR > radius) {
    const outward = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
    const position = new THREE.Vector3(TREE.position.x + outward.x * hangR, yy, TREE.position.z + outward.z * hangR);
    return { position, outward, tilt: 0 };
  }
  const tilt = Math.min(Math.atan(slope), WISH_PLACE.maxTilt);
  const outward = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
  // 눕힌 면의 법선 방향으로 띄운다
  const r = radius + WISH_PLACE.surfaceOffset * Math.cos(tilt);
  const position = new THREE.Vector3(TREE.position.x + outward.x * r, yy + WISH_PLACE.surfaceOffset * Math.sin(tilt), TREE.position.z + outward.z * r);
  return { position, outward, tilt };
}

/** 레이캐스트용 보이지 않는 원뿔들 (트리와 같은 모양, 씬에 넣지 않는다) */
export function createPickCones(): THREE.Mesh[] {
  const mat = new THREE.MeshBasicMaterial({ side: THREE.FrontSide });
  return TREE.tiers.map((t) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(t.radius, t.height, TREE.radialSegments, 1, true), mat);
    m.position.set(TREE.position.x, t.y + t.height / 2, TREE.position.z);
    m.updateMatrixWorld(true);
    return m;
  });
}

/** 레이가 트리에 닿은 곳의 각도·높이 */
export function pickOnTree(raycaster: THREE.Raycaster, cones: THREE.Mesh[]): { angle: number; y: number } | null {
  const hit = raycaster.intersectObjects(cones, false)[0];
  if (!hit) return null;
  const p = hit.point;
  return { angle: Math.atan2(p.x - TREE.position.x, p.z - TREE.position.z), y: THREE.MathUtils.clamp(p.y, WISH_Y_MIN, WISH_Y_MAX) };
}
