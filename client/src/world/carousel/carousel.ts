import * as THREE from 'three';
import { CAROUSEL, GLOW, LIGHT_POOL } from '../../constants';
import type { CircleCollider } from '../../core/collision';
import { addMesh, stdMat } from '../../utils/materials';
import { createLightPool } from '../lightFx';

const C = CAROUSEL;
const TAU = Math.PI * 2;

/** 두 점을 잇는 원기둥 */
function strut(parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, radius: number, mat: THREE.Material): THREE.Mesh {
  const m = addMesh(parent, new THREE.CylinderGeometry(radius, radius * 0.8, a.distanceTo(b), 6), mat, [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2]);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}

/** 원뿔·띠를 둘레 조각마다 두 색으로 번갈아 칠한다 (vertex color) */
function stripe(geo: THREE.BufferGeometry, segments: number, a: number, b: number): THREE.BufferGeometry {
  const g = geo.toNonIndexed();
  const pos = g.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  for (let t = 0; t < pos.count; t += 3) {
    let x = 0;
    let z = 0;
    for (let k = 0; k < 3; k++) {
      x += pos.getX(t + k);
      z += pos.getZ(t + k);
    }
    const ang = (Math.atan2(z, x) + TAU) % TAU;
    const c = Math.floor((ang / TAU) * segments) % 2 ? cb : ca;
    for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (t + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

/** 회전목마 말 (앞 = +z). seat = 안장 위 앉는 자리 */
function createHorse(i: number): { group: THREE.Group; seat: THREE.Object3D } {
  const H = C.horse;
  const g = new THREE.Group();
  const coat = stdMat(H.colors[i % H.colors.length], { roughness: 0.45 });
  const gold = stdMat(H.mane, { roughness: 0.35, metalness: 0.4 });
  const saddle = stdMat(H.saddles[i % H.saddles.length], { roughness: 0.5 });
  const y = H.bodyY;
  // 몸통·목·머리
  addMesh(g, new THREE.SphereGeometry(0.5, 14, 10), coat, [0, y, 0], { scale: [0.48, 0.62, 1.5] });
  strut(g, new THREE.Vector3(0, y + 0.15, 0.5), new THREE.Vector3(0, y + 0.72, 0.85), 0.16, coat);
  const head = addMesh(g, new THREE.BoxGeometry(0.26, 0.28, 0.55), coat, [0, y + 0.8, 1.05], { rotation: [0.55, 0, 0] });
  addMesh(head, new THREE.BoxGeometry(0.2, 0.2, 0.12), stdMat(0x3a2a22), [0, -0.05, 0.27], { cast: false });
  for (const s of [-1, 1]) {
    addMesh(g, new THREE.ConeGeometry(0.05, 0.16, 5), coat, [s * 0.09, y + 1.0, 0.86], { cast: false });
    addMesh(g, new THREE.SphereGeometry(0.035, 6, 4), stdMat(0x1b1b22), [s * 0.13, y + 0.88, 1.02], { cast: false });
  }
  // 갈기 (금색) + 꼬리
  for (let k = 0; k < 4; k++) addMesh(g, new THREE.BoxGeometry(0.08, 0.16, 0.14), gold, [0, y + 0.42 + k * 0.14, 0.52 + k * 0.1], { cast: false, rotation: [0.5, 0, 0] });
  addMesh(g, new THREE.ConeGeometry(0.1, 0.6, 6), gold, [0, y - 0.05, -0.85], { rotation: [-2.4, 0, 0] });
  // 다리: 앞다리는 접어 올리고 뒷다리는 뒤로 뻗어 뛰는 모양
  const legPairs: [number, number, number][] = [
    [0.45, -0.25, 1.1],
    [0.45, 0.25, 0.7],
    [-0.45, -0.25, -0.45],
    [-0.45, 0.25, -0.2],
  ];
  for (const [z, x, tilt] of legPairs) {
    const top = new THREE.Vector3(x * 0.6, y - 0.15, z);
    const foot = new THREE.Vector3(x * 0.6, y - 0.85, z).sub(top).applyAxisAngle(new THREE.Vector3(1, 0, 0), tilt).add(top);
    strut(g, top, foot, 0.06, coat);
    addMesh(g, new THREE.CylinderGeometry(0.065, 0.065, 0.08, 6), gold, [foot.x, foot.y, foot.z], { cast: false });
  }
  // 안장 + 안장 깔개
  addMesh(g, new THREE.BoxGeometry(0.62, 0.04, 0.7), gold, [0, y + 0.27, -0.05], { cast: false });
  addMesh(g, new THREE.BoxGeometry(0.5, 0.08, 0.5), saddle, [0, y + 0.31, -0.05], { cast: false });
  const seat = new THREE.Object3D();
  seat.position.set(0, C.seatY.horse, -0.05);
  g.add(seat);
  return { group: g, seat };
}

/** 두 자리 크리스마스 썰매 (앞 = +z). 자리는 좌우(x)로 둘 */
function createSleigh(): { group: THREE.Group; seats: THREE.Object3D[] } {
  const S = C.sleigh;
  const g = new THREE.Group();
  const red = stdMat(S.color, { roughness: 0.45 });
  const gold = stdMat(S.trim, { roughness: 0.35, metalness: 0.45 });
  const w = C.sleighSeatGap + 0.75;
  addMesh(g, new THREE.BoxGeometry(w, 0.4, 1.5), red, [0, 0.45, 0]);
  addMesh(g, new THREE.BoxGeometry(w, 0.95, 0.18), red, [0, 0.9, -0.68]);
  for (const s of [-1, 1]) {
    addMesh(g, new THREE.BoxGeometry(0.1, 0.55, 1.5), red, [s * (w / 2 - 0.05), 0.75, 0]);
    addMesh(g, new THREE.BoxGeometry(0.12, 0.06, 1.55), gold, [s * (w / 2 - 0.05), 1.04, 0], { cast: false });
    // 썰매 발 (앞이 말려 올라간 금색 날)
    addMesh(g, new THREE.BoxGeometry(0.07, 0.07, 1.8), gold, [s * (w / 2 - 0.15), 0.12, 0], { cast: false });
    addMesh(g, new THREE.TorusGeometry(0.24, 0.035, 6, 12, Math.PI), gold, [s * (w / 2 - 0.15), 0.36, 0.9], { rotation: [0, Math.PI / 2, 0], cast: false });
  }
  // 앞쪽 말린 장식
  addMesh(g, new THREE.TorusGeometry(0.32, 0.09, 8, 14, Math.PI * 1.2), red, [0, 0.75, 0.72], { rotation: [0, Math.PI / 2, 0.3] });
  addMesh(g, new THREE.BoxGeometry(w - 0.2, 0.12, 0.7), stdMat(S.seat, { roughness: 0.8 }), [0, 0.72, -0.25], { cast: false });
  const seats = [-1, 1].map((s) => {
    const o = new THREE.Object3D();
    o.position.set((s * C.sleighSeatGap) / 2, C.seatY.sleigh, -0.2);
    g.add(o);
    return o;
  });
  return { group: g, seats };
}

/**
 * 회전목마: 둥근 판 + 거울 기둥 + 줄무늬 지붕(전구) + 말 6·썰매 2.
 * 판 위 전체가 Date.now() 기준으로 돌아 모든 기기에서 같은 자리, 말은 기둥을 따라 오르내린다.
 * 자리 번호: 탈 것 순서대로 말 1자리, 썰매 2자리.
 */
export function createCarousel() {
  const x = Math.cos(C.angle) * C.radius;
  const z = Math.sin(C.angle) * C.radius;
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  const rotor = new THREE.Group();
  group.add(rotor);
  const P = C.platform;
  const top = P.height;

  // 판
  addMesh(rotor, new THREE.CylinderGeometry(P.radius, P.radius + 0.1, P.height, 40), stdMat(P.wood, { roughness: 0.8 }), [0, P.height / 2, 0], { receive: true });
  addMesh(rotor, stripe(new THREE.CylinderGeometry(P.radius - 0.15, P.radius - 0.15, 0.03, 32, 1), 16, P.top, P.stripe), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), [0, top + 0.015, 0], { cast: false, receive: true });
  addMesh(rotor, new THREE.TorusGeometry(P.radius + 0.02, 0.06, 6, 48), stdMat(P.trim, { metalness: 0.4, roughness: 0.4 }), [0, top, 0], { rotation: [Math.PI / 2, 0, 0], cast: false });

  // 가운데 기둥 + 빛나는 거울판
  const Cn = C.canopy;
  const colH = Cn.y - top;
  const column = addMesh(rotor, new THREE.CylinderGeometry(C.column.radius, C.column.radius, colH, 16), stdMat(C.column.color, { roughness: 0.5 }), [0, top + colH / 2, 0]);
  const mirror = new THREE.MeshBasicMaterial({ color: new THREE.Color(C.column.mirror).multiplyScalar(GLOW.lantern * C.column.mirrorGlow) });
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    const m = addMesh(rotor, new THREE.BoxGeometry(0.42, colH * 0.55, 0.04), mirror, [Math.sin(a) * (C.column.radius + 0.01), top + colH * 0.5, Math.cos(a) * (C.column.radius + 0.01)], { cast: false });
    m.rotation.y = a;
  }

  // 지붕: 줄무늬 원뿔 + 아래 줄무늬 띠 + 안쪽 천장 + 꼭대기 장식
  const stripeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
  addMesh(rotor, stripe(new THREE.ConeGeometry(Cn.radius, Cn.height, Cn.segments * 2, 1, true), Cn.segments * 2, Cn.colorA, Cn.colorB), stripeMat, [0, Cn.y + Cn.height / 2, 0]);
  addMesh(rotor, stripe(new THREE.CylinderGeometry(Cn.radius, Cn.radius, Cn.valance, Cn.segments * 2, 1, true), Cn.segments * 2, Cn.colorB, Cn.colorA), stripeMat, [0, Cn.y - Cn.valance / 2, 0], { cast: false });
  addMesh(rotor, new THREE.CircleGeometry(Cn.radius, 32), stdMat(0xf6ead2, { roughness: 0.8 }), [0, Cn.y - 0.01, 0], { rotation: [Math.PI / 2, 0, 0], cast: false });
  addMesh(rotor, new THREE.SphereGeometry(C.finial.radius, 12, 8), stdMat(C.finial.color, { metalness: 0.5, roughness: 0.3 }), [0, Cn.y + Cn.height + 0.15, 0]);

  // 전구: 지붕 띠 아래 둘레 + 지붕 줄무늬를 따라
  const B = C.bulbs;
  const bulbPts: THREE.Vector3[] = [];
  for (let k = 0; k < B.count; k++) {
    const a = (k / B.count) * TAU;
    bulbPts.push(new THREE.Vector3(Math.sin(a) * (Cn.radius + 0.03), Cn.y - Cn.valance, Math.cos(a) * (Cn.radius + 0.03)));
  }
  for (let k = 0; k < Cn.segments; k++) {
    const a = ((k + 0.5) / Cn.segments) * TAU;
    for (const f of [0.25, 0.5, 0.75]) bulbPts.push(new THREE.Vector3(Math.sin(a) * Cn.radius * (1 - f) * 1.01, Cn.y + Cn.height * f + 0.03, Math.cos(a) * Cn.radius * (1 - f) * 1.01));
  }
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(B.radius, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(B.color).multiplyScalar(GLOW.bulb) }), bulbPts.length);
  const m4 = new THREE.Matrix4();
  bulbPts.forEach((p, k) => bulbs.setMatrixAt(k, m4.makeTranslation(p.x, p.y, p.z)));
  rotor.add(bulbs);

  // 탈 것: 금색 기둥(판~지붕)에 말이 꿰여 오르내린다. 썰매는 판에 고정
  const poleMat = stdMat(C.pole.color, { metalness: 0.5, roughness: 0.3 });
  const bobbers: { obj: THREE.Object3D; phase: number }[] = [];
  const seats: THREE.Object3D[] = [];
  const seatRide: number[] = [];
  /** 탈 것마다 금색 기둥 (썰매는 없음) — 1인칭으로 탄 말의 기둥은 시야를 가려서 숨긴다 */
  const poles: (THREE.Mesh | null)[] = [];
  C.rides.forEach((kind, i) => {
    const phi = (i / C.rides.length) * TAU;
    const holder = new THREE.Group();
    holder.position.set(Math.sin(phi) * C.rideRadius, top, Math.cos(phi) * C.rideRadius);
    holder.rotation.y = phi + Math.PI / 2; // 돌아가는 방향(접선)을 본다
    rotor.add(holder);
    if (kind === 'horse') {
      poles.push(addMesh(holder, new THREE.CylinderGeometry(C.pole.radius, C.pole.radius, Cn.y - Cn.valance - top, 8), poleMat, [0, (Cn.y - Cn.valance - top) / 2, 0], { cast: false }));
      const h = createHorse(i);
      holder.add(h.group);
      bobbers.push({ obj: h.group, phase: i * 1.7 });
      seats.push(h.seat);
      seatRide.push(i);
    } else {
      poles.push(null);
      const s = createSleigh();
      holder.add(s.group);
      for (const seat of s.seats) {
        seats.push(seat);
        seatRide.push(i);
      }
    }
  });

  // 발밑 따뜻한 빛
  const pool = createLightPool(C.platform.radius + 3, LIGHT_POOL.lampStrength);
  group.add(pool);

  const toCenter = new THREE.Vector3(-x, 0, -z).normalize();
  const entrance = new THREE.Vector3(x, 0, z).addScaledVector(toCenter, C.platform.radius + C.entranceOut);
  const colliders: CircleCollider[] = [{ x, z, radius: C.colliderRadius }];

  /** 지금 회전 각도 (모든 기기 공통 시계) */
  const angleNow = () => ((Date.now() / 1000 / C.period) % 1) * TAU;
  const place = (w: number) => {
    rotor.rotation.y = w;
    for (const b of bobbers) b.obj.position.y = C.bob.amount * (0.5 + 0.5 * Math.sin(w * C.bob.cycles + b.phase));
    group.updateMatrixWorld(true);
  };
  place(angleNow());

  return {
    object: group,
    colliders,
    /** 카메라가 가운데 기둥 뒤로 숨지 않게 */
    occluder: column,
    seatCount: seats.length,
    /** 타는 곳 (광장 쪽 판 앞) */
    entrance,
    /** 타는 곳에서 회전목마를 보는 방향 */
    facingCarousel: Math.atan2(x - entrance.x, z - entrance.z),
    center: new THREE.Vector3(x, 0, z),
    /** 지금 회전 각도 */
    get angle(): number {
      return rotor.rotation.y;
    },
    /** 자리 s 의 지금 월드 위치를 out 에, 돌아가는 방향(바라보는 방향)을 돌려준다 */
    seat(s: number, out: THREE.Vector3): number {
      seats[s].getWorldPosition(out);
      const phi = (seatRide[s] / C.rides.length) * TAU;
      return rotor.rotation.y + phi + Math.PI / 2;
    },
    update(): void {
      place(angleNow());
    },
    /** 1인칭으로 자리 s 에 탔을 때 그 말의 기둥을 숨긴다 (null 이면 다 보이게). 내 화면에서만 */
    setRiderSeat(s: number | null): void {
      poles.forEach((p, i) => {
        if (p) p.visible = s === null || seatRide[s] !== i;
      });
    },
  };
}

export type Carousel = ReturnType<typeof createCarousel>;
