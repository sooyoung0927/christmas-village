import * as THREE from 'three';
import { FERRIS, GLOW } from '../../constants';
import type { CircleCollider } from '../../core/collision';
import { addMesh, stdMat } from '../../utils/materials';

const TAU = Math.PI * 2;

/** 두 점을 잇는 원기둥 (다리·바퀴살) */
function strut(parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, radius: number, mat: THREE.Material): THREE.Mesh {
  const len = a.distanceTo(b);
  const m = addMesh(parent, new THREE.CylinderGeometry(radius, radius, len, 6), mat, [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2]);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}

/**
 * 위가 뚫린 곤돌라 한 칸 (원점 = 매다는 피벗, 바닥은 hang 만큼 아래).
 * upper = 눈높이를 지나가는 기둥·지붕 (1인칭으로 탄 곤돌라에선 숨긴다)
 */
function createGondola(color: number): { group: THREE.Group; upper: THREE.Object3D[] } {
  const G = FERRIS.gondola;
  const g = new THREE.Group();
  const body = stdMat(color);
  const trim = stdMat(FERRIS.colors.frame);
  const floorY = -G.hang;
  const hw = G.width / 2;
  const hd = G.depth / 2;

  const upper: THREE.Object3D[] = [];
  // 매다는 막대
  upper.push(addMesh(g, new THREE.CylinderGeometry(0.05, 0.05, G.hang - G.height, 5), trim, [0, -(G.hang - G.height) / 2, 0]));
  // 바닥 + 낮은 벽 (앞뒤·좌우) + 모서리 기둥 + 지붕
  addMesh(g, new THREE.BoxGeometry(G.width, 0.12, G.depth), body, [0, floorY + 0.06, 0], { receive: true });
  const wh = G.wallHeight;
  addMesh(g, new THREE.BoxGeometry(G.width, wh, 0.06), body, [0, floorY + wh / 2, hd]);
  addMesh(g, new THREE.BoxGeometry(G.width, wh, 0.06), body, [0, floorY + wh / 2, -hd]);
  addMesh(g, new THREE.BoxGeometry(0.06, wh, G.depth), body, [hw, floorY + wh / 2, 0]);
  addMesh(g, new THREE.BoxGeometry(0.06, wh, G.depth), body, [-hw, floorY + wh / 2, 0]);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      upper.push(addMesh(g, new THREE.CylinderGeometry(G.postRadius, G.postRadius, G.height, 5), trim, [sx * hw, floorY + G.height / 2, sz * hd]));
    }
  }
  const roofTop = floorY + G.height;
  upper.push(addMesh(g, new THREE.BoxGeometry(G.width + 0.16, 0.1, G.depth + 0.16), body, [0, roofTop, 0]));
  const roof = addMesh(g, new THREE.ConeGeometry(Math.hypot(hw, hd) + 0.1, G.roofHeight, 4), body, [0, roofTop + G.roofHeight / 2, 0]);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1, 1, G.depth / G.width);
  upper.push(roof);
  // 지붕 밑 작은 등
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(FERRIS.bulbs.color).multiplyScalar(GLOW.lantern) });
  upper.push(addMesh(g, new THREE.SphereGeometry(0.1, 8, 6), lamp, [0, roofTop - 0.12, 0], { cast: false }));
  return { group: g, upper };
}

/**
 * 대관람차: A자 다리 2쌍 + 앞뒤 테(전구) + 바퀴살 + 곤돌라 8개 + 승강장.
 * 바퀴는 Date.now() 기준으로 돌아서 모든 사람에게 같은 곤돌라가 같은 자리에 있다.
 */
export function createFerrisWheel() {
  const F = FERRIS;
  const C = F.colors;
  const R = F.radius;
  const H = F.hubHeight;
  const group = new THREE.Group();
  group.position.set(F.position.x, 0, F.position.z);
  group.rotation.y = Math.atan2(-F.position.x, -F.position.z);

  /** 광장 쪽(로컬 +z) 테·바퀴살·전구·다리: 1인칭으로 타면 앞을 가려서 숨긴다 */
  const front: THREE.Object3D[] = [];
  const keepFront = (sz: number, o: THREE.Object3D) => {
    if (sz > 0) front.push(o);
  };

  // 다리 (앞뒤 A자) + 축
  const legMat = stdMat(C.leg);
  const hubMat = stdMat(C.hub);
  for (const sz of [-1, 1]) {
    const top = new THREE.Vector3(0, H, sz * F.leg.halfDepth);
    for (const sx of [-1, 1]) keepFront(sz, strut(group, new THREE.Vector3(sx * F.leg.spread, 0, sz * F.leg.halfDepth), top, F.leg.radius, legMat));
    // 다리 가로대
    keepFront(sz, strut(group, new THREE.Vector3(-F.leg.spread * 0.55, H * 0.45, sz * F.leg.halfDepth), new THREE.Vector3(F.leg.spread * 0.55, H * 0.45, sz * F.leg.halfDepth), F.leg.radius * 0.6, legMat));
  }
  strut(group, new THREE.Vector3(0, H, -F.leg.halfDepth - 0.2), new THREE.Vector3(0, H, F.leg.halfDepth + 0.2), F.axleRadius, hubMat);

  // 도는 부분 (축 중심, 로컬 XY 면)
  const wheel = new THREE.Group();
  wheel.position.set(0, H, 0);
  group.add(wheel);
  const frame = stdMat(C.frame);
  for (const sz of [-1, 1]) {
    const z = sz * F.rimHalfGap;
    const rim = addMesh(wheel, new THREE.TorusGeometry(R, F.rimTube, 6, 72), frame, [0, 0, z]);
    rim.castShadow = false;
    keepFront(sz, rim);
    keepFront(sz, addMesh(wheel, new THREE.TorusGeometry(R * F.innerRimRatio, F.rimTube * 0.7, 6, 48), frame, [0, 0, z], { cast: false }));
    keepFront(sz, addMesh(wheel, new THREE.CylinderGeometry(F.hubRadius, F.hubRadius, 0.3, 12), hubMat, [0, 0, z], { rotation: [Math.PI / 2, 0, 0] }));
    for (let i = 0; i < F.spokeCount; i++) {
      const a = (i / F.spokeCount) * TAU;
      keepFront(sz, strut(wheel, new THREE.Vector3(Math.sin(a) * F.hubRadius, -Math.cos(a) * F.hubRadius, z), new THREE.Vector3(Math.sin(a) * R, -Math.cos(a) * R, z), F.spokeRadius, frame));
    }
  }

  // 테 전구 (앞뒤 테 + 바퀴살 중간). 앞쪽만 숨길 수 있게 앞뒤를 따로 만든다
  const B = F.bulbs;
  const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(B.color).multiplyScalar(GLOW.bulb) });
  const bulbGeo = new THREE.SphereGeometry(B.radius, 6, 4);
  const m4 = new THREE.Matrix4();
  for (const sz of [-1, 1]) {
    const bulbPts: THREE.Vector3[] = [];
    const z = sz * (F.rimHalfGap + F.rimTube);
    for (let i = 0; i < B.perRim; i++) {
      const a = (i / B.perRim) * TAU;
      bulbPts.push(new THREE.Vector3(Math.sin(a) * R, -Math.cos(a) * R, z));
    }
    for (let i = 0; i < F.spokeCount; i += B.spokeEvery) {
      const a = (i / F.spokeCount) * TAU;
      for (const f of [0.3, 0.5, 0.75]) bulbPts.push(new THREE.Vector3(Math.sin(a) * R * f, -Math.cos(a) * R * f, z));
    }
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbPts.length);
    bulbPts.forEach((p, i) => bulbs.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z)));
    wheel.add(bulbs);
    keepFront(sz, bulbs);
  }

  // 곤돌라: 테 사이 막대에 매달려 있고 늘 똑바로 선다 (바퀴 그룹 밖에서 위치만 따라간다)
  const gondolas: THREE.Group[] = [];
  const gondolaUpper: THREE.Object3D[][] = [];
  for (let i = 0; i < F.gondolaCount; i++) {
    const a = (i / F.gondolaCount) * TAU;
    strut(wheel, new THREE.Vector3(Math.sin(a) * R, -Math.cos(a) * R, -F.rimHalfGap), new THREE.Vector3(Math.sin(a) * R, -Math.cos(a) * R, F.rimHalfGap), 0.06, hubMat);
    const { group: g, upper } = createGondola(F.gondola.colors[i % F.gondola.colors.length]);
    group.add(g);
    gondolas.push(g);
    gondolaUpper.push(upper);
  }

  // 승강장
  const D = F.deck;
  const deckLen = D.zTo - D.zFrom;
  addMesh(group, new THREE.BoxGeometry(D.halfWidth * 2, D.height, deckLen), stdMat(D.color), [0, D.height / 2 - 0.02, (D.zFrom + D.zTo) / 2], { receive: true });
  addMesh(group, new THREE.BoxGeometry(D.halfWidth * 2 - 0.2, 0.03, deckLen - 0.2), stdMat(D.snow), [0, D.height, (D.zFrom + D.zTo) / 2], { cast: false, receive: true });

  /** 지금 바퀴 각도 (모든 기기 공통 시계) */
  const angleNow = () => ((Date.now() / 1000 / F.period) % 1) * TAU;
  /** 곤돌라 i 의 지금 각도 θ (0 = 맨 아래) */
  const gondolaAngle = (i: number, wheelAngle = angleNow()) => wheelAngle + (i / F.gondolaCount) * TAU;
  const pivotLocal = (theta: number, out: THREE.Vector3) => out.set(Math.sin(theta) * R, H - Math.cos(theta) * R, 0);

  const place = (wheelAngle: number) => {
    wheel.rotation.z = wheelAngle;
    gondolas.forEach((g, i) => pivotLocal(gondolaAngle(i, wheelAngle), g.position));
  };
  place(angleNow());

  group.updateMatrixWorld(true);
  const M = group.matrixWorld.clone();
  const toWorld = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(M);

  const colliders: CircleCollider[] = [];
  const add = (x: number, z: number, radius: number) => {
    const w = toWorld(x, 0, z);
    colliders.push({ x: w.x, z: w.z, radius });
  };
  const L = F.lowCollider;
  for (let x = -L.halfWidth; x <= L.halfWidth + 1e-3; x += L.spacing) add(x, 0, L.radius);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(sx * F.leg.spread, sz * F.leg.halfDepth, F.legColliderRadius);

  const waitSlots = F.waitSlots.map(([x, z]) => toWorld(x, 0, z));
  const exitSlots = F.exitSlots.map(([x, z]) => toWorld(x, 0, z));

  const tmp = new THREE.Vector3();
  let riderGondola: number | null = null;

  return {
    object: group,
    colliders,
    gondolaCount: F.gondolaCount,
    /** 승강장 가운데 (버튼 기준점) */
    waitSpot: toWorld(0, 0, F.waitZ),
    /** 곤돌라 i 를 기다리는 자리 (승강장 왼쪽) */
    waitSlot(i: number): THREE.Vector3 {
      return waitSlots[i % waitSlots.length];
    },
    /** 곤돌라 i 에서 내려서 서는 자리 (승강장 오른쪽) */
    exitSlot(i: number): THREE.Vector3 {
      return exitSlots[i % exitSlots.length];
    },
    /** 승강장에서 바퀴를 바라보는 방향 */
    facingWheel: group.rotation.y + Math.PI,
    /** 곤돌라에서 광장을 바라보는 방향 */
    facingPlaza: group.rotation.y,
    /** 곤돌라 i 가 맨 아래에 오기까지 남은 시간(초) */
    secondsToBottom(i: number): number {
      const theta = gondolaAngle(i) % TAU;
      return (((TAU - theta) % TAU) / TAU) * F.period;
    },
    /** 곤돌라 i 바닥 가운데 (월드) */
    floorPoint(i: number, out: THREE.Vector3): THREE.Vector3 {
      pivotLocal(gondolaAngle(i), tmp);
      tmp.y -= F.gondola.hang;
      return out.copy(tmp).applyMatrix4(M);
    },
    update(): void {
      place(angleNow());
    },
    /**
     * 1인칭으로 곤돌라 i 에 탔을 때 시야를 가리는 것(바퀴 앞쪽 테·바퀴살·전구·다리, 내 곤돌라 기둥·지붕)을 숨긴다.
     * null 이면 다시 다 보인다. 내 기기 화면에서만 바뀐다
     */
    setRiderView(i: number | null): void {
      if (i === riderGondola) return;
      riderGondola = i;
      for (const o of front) o.visible = i === null;
      gondolaUpper.forEach((parts, gi) => parts.forEach((o) => (o.visible = gi !== i)));
    },
  };
}

export type FerrisWheel = ReturnType<typeof createFerrisWheel>;
