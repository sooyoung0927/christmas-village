import * as THREE from 'three';
import { SLIDE } from '../../constants';
import type { CircleCollider } from '../../core/collision';
import { addMesh, stdMat } from '../../utils/materials';

const smooth = (e0: number, e1: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

/** 로컬 좌표의 미끄럼 경로: 탑 위 → 나선 → 직선 착지 구간 */
function buildPathPoints(): THREE.Vector3[] {
  const S = SLIDE.spiral;
  const H = SLIDE.towerHeight;
  const pts: THREE.Vector3[] = [];
  const dir = (a: number) => new THREE.Vector3(Math.sin(a), 0, Math.cos(a));

  // 탑 위 출발점 (가장자리 안쪽)
  pts.push(dir(S.startAngle).multiplyScalar(SLIDE.platformRadius * 0.75).setY(H));

  const n = 48;
  let last = new THREE.Vector3();
  let lastAngle = S.startAngle;
  for (let k = 0; k <= n; k++) {
    const f = k / n;
    const a = S.startAngle + f * S.turns * Math.PI * 2;
    const r = THREE.MathUtils.lerp(S.innerRadius, S.radius, smooth(0, S.flare, f));
    const y = THREE.MathUtils.lerp(H - S.startDrop, S.endY, f);
    last = dir(a).multiplyScalar(r).setY(y);
    lastAngle = a;
    pts.push(last);
  }

  // 원의 접선 방향으로 뻗는 착지 구간 (점점 평평해진다)
  const tangent = new THREE.Vector3(Math.cos(lastAngle), 0, -Math.sin(lastAngle));
  const R = SLIDE.runout;
  for (let k = 1; k <= 6; k++) {
    const f = k / 6;
    const y = THREE.MathUtils.lerp(S.endY, R.endY, 1 - (1 - f) * (1 - f));
    pts.push(last.clone().addScaledVector(tangent, R.length * f).setY(y));
  }
  return pts;
}

/** 곡선을 따라 U자 홈 단면을 쓸어 만든 미끄럼판 */
function buildTrough(curve: THREE.Curve<THREE.Vector3>): { geometry: THREE.BufferGeometry; rims: [THREE.Vector3[], THREE.Vector3[]] } {
  const T = SLIDE.trough;
  const N = SLIDE.samples;
  const seg = T.segments;
  const depth = T.radius * 0.55;
  const pos: number[] = [];
  const idx: number[] = [];
  const rims: [THREE.Vector3[], THREE.Vector3[]] = [[], []];
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const p = new THREE.Vector3();

  for (let i = 0; i <= N; i++) {
    const u = i / N;
    curve.getPointAt(u, p);
    const t = curve.getTangentAt(u);
    side.crossVectors(t, up).normalize();
    nrm.crossVectors(side, t).normalize();
    for (let j = 0; j <= seg; j++) {
      const phi = (Math.PI * j) / seg;
      const v = p
        .clone()
        .addScaledVector(side, Math.cos(phi) * T.radius)
        .addScaledVector(nrm, depth - Math.sin(phi) * depth);
      pos.push(v.x, v.y, v.z);
      if (j === 0) rims[0].push(v);
      if (j === seg) rims[1].push(v);
    }
  }
  const row = seg + 1;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * row + j;
      const b = a + row;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  return { geometry, rims };
}

/**
 * 트리 뒤쪽 나선형 미끄럼틀: 가운데 기둥 + 둥근 전망대 + 계단 + 탑을 감아 내려오는 미끄럼판.
 * 로컬 +Z가 광장 중앙(계단 쪽)을 바라본다.
 */
export function createSlide() {
  const S = SLIDE;
  const H = S.towerHeight;
  const C = S.colors;
  const group = new THREE.Group();
  group.position.set(S.position.x, 0, S.position.z);
  group.rotation.y = Math.atan2(-S.position.x, -S.position.z);

  // 기둥 + 전망대
  const wood = stdMat(C.tower);
  addMesh(group, new THREE.CylinderGeometry(0.5, 0.6, H, 10), wood, [0, H / 2, 0]);
  for (let i = 0; i < S.postCount; i++) {
    const a = (i / S.postCount) * Math.PI * 2;
    const r = S.platformRadius * 0.82;
    addMesh(group, new THREE.CylinderGeometry(S.postRadius, S.postRadius, H, 6), wood, [Math.sin(a) * r, H / 2, Math.cos(a) * r]);
  }
  addMesh(group, new THREE.CylinderGeometry(S.platformRadius, S.platformRadius, S.platformThickness, 24), stdMat(C.platform), [0, H - S.platformThickness / 2, 0], { receive: true });

  // 난간: 계단 입구와 미끄럼틀 입구는 비워 둔다
  const railMat = stdMat(C.rail);
  const gap = (a: number, center: number) => Math.abs(Math.atan2(Math.sin(a - center), Math.cos(a - center))) < 0.42;
  const railPts: THREE.Vector3[] = [];
  for (let i = 0; i < S.railPostCount; i++) {
    const a = (i / S.railPostCount) * Math.PI * 2;
    if (gap(a, 0) || gap(a, S.spiral.startAngle)) {
      railPts.push(new THREE.Vector3(NaN, 0, 0));
      continue;
    }
    const p = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(S.platformRadius * 0.95).setY(H);
    addMesh(group, new THREE.CylinderGeometry(0.04, 0.04, S.railHeight, 5), railMat, [p.x, H + S.railHeight / 2, p.z]);
    railPts.push(p);
  }
  for (let i = 0; i < railPts.length; i++) {
    const a = railPts[i];
    const b = railPts[(i + 1) % railPts.length];
    if (Number.isNaN(a.x) || Number.isNaN(b.x)) continue;
    const len = a.distanceTo(b);
    const m = addMesh(group, new THREE.BoxGeometry(len, 0.06, 0.06), railMat, [(a.x + b.x) / 2, H + S.railHeight, (a.z + b.z) / 2]);
    m.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
  }

  // 계단 (아래 → 위)
  const St = S.stairs;
  const stepMat = stdMat(C.stairs);
  const snowMat = stdMat(C.platform);
  const zTop = S.platformRadius;
  const run = St.length / St.steps;
  for (let i = 0; i < St.steps; i++) {
    const top = (H * (i + 1)) / St.steps;
    const z = zTop + St.length - (i + 0.5) * run;
    addMesh(group, new THREE.BoxGeometry(St.width, St.stepDepth * 0.5, run), stepMat, [0, top - St.stepDepth * 0.25, z], { receive: true });
    addMesh(group, new THREE.BoxGeometry(St.width * 0.96, 0.05, run * 0.9), snowMat, [0, top + 0.02, z], { cast: false });
  }
  // 계단 옆판 (기울어진 판 두 장)
  const slopeLen = Math.hypot(St.length, H);
  const slopeAngle = Math.atan2(H, St.length);
  for (const sx of [-1, 1]) {
    const m = addMesh(group, new THREE.BoxGeometry(0.1, 0.5, slopeLen), stepMat, [(sx * (St.width + 0.1)) / 2, H / 2, zTop + St.length / 2]);
    m.rotation.x = slopeAngle;
  }

  // 미끄럼판
  const pathLocal = buildPathPoints();
  const curveLocal = new THREE.CatmullRomCurve3(pathLocal, false, 'centripetal');
  const { geometry, rims } = buildTrough(curveLocal);
  const slideMat = new THREE.MeshStandardMaterial({ color: C.slide, roughness: 0.35, metalness: 0.05, side: THREE.DoubleSide, emissive: C.slide, emissiveIntensity: 0.12 });
  const trough = new THREE.Mesh(geometry, slideMat);
  trough.castShadow = true;
  trough.receiveShadow = true;
  group.add(trough);
  for (const rim of rims) {
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim), S.samples, S.trough.rim, 6);
    addMesh(group, tube, stdMat(C.slideRim));
  }

  // 받침 기둥 (높이 있는 구간)
  const len = curveLocal.getLength();
  const supMat = stdMat(C.tower);
  for (let d = S.supportSpacing; d < len - 0.5; d += S.supportSpacing) {
    const p = curveLocal.getPointAt(d / len);
    if (p.y < 0.5) continue;
    const h = p.y - 0.05;
    addMesh(group, new THREE.CylinderGeometry(S.supportRadius, S.supportRadius, h, 6), supMat, [p.x, h / 2, p.z]);
  }

  // 월드 좌표 정보
  group.updateMatrixWorld(true);
  const M = group.matrixWorld;
  const toWorld = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(M);
  const curve = new THREE.CatmullRomCurve3(
    pathLocal.map((p) => p.clone().applyMatrix4(M)),
    false,
    'centripetal',
  );

  const colliders: CircleCollider[] = [];
  const add = (x: number, z: number, radius: number) => {
    const w = toWorld(x, 0, z);
    colliders.push({ x: w.x, z: w.z, radius });
  };
  add(0, 0, S.platformRadius + 0.1);
  for (let z = zTop; z <= zTop + St.length - 0.4; z += 0.8) add(0, z, St.width / 2 + 0.1);
  for (let d = 0; d <= len; d += 0.8) {
    const p = curveLocal.getPointAt(Math.min(1, d / len));
    if (p.y < S.lowColliderY) add(p.x, p.z, S.colliderRadius);
  }

  return {
    object: group,
    colliders,
    /** 미끄럼 경로 (월드) */
    curve,
    /** 계단 앞 (버튼·출발 위치) */
    stairBottom: toWorld(0, 0, zTop + St.length + 0.6),
    /** 계단 맨 위 */
    stairTop: toWorld(0, H, zTop + 0.1),
    /** 계단을 오를 때 바라보는 방향 (계단이 올라가는 -Z) */
    climbFacing: group.rotation.y + Math.PI,
  };
}

export type Slide = ReturnType<typeof createSlide>;
