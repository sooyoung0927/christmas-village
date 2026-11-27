import * as THREE from 'three';
import { BENCHES, BURN, CAMPFIRE, COLORS } from '../constants';
import type { CircleCollider } from '../core/collision';
import { addMesh, stdMat } from '../utils/materials';
import { createRng, range } from '../utils/random';
import { createLightPool } from './lightFx';

let emberTex: THREE.CanvasTexture | null = null;
function emberTexture(): THREE.CanvasTexture {
  if (emberTex) return emberTex;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.6)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  emberTex = new THREE.CanvasTexture(c);
  return emberTex;
}

/** 벤치 하나 (로컬: 앉는 쪽이 +Z를 본다, 바닥 중심 원점) */
export function createBench(): THREE.Group {
  const B = BENCHES;
  const g = new THREE.Group();
  const wood = stdMat(B.wood);
  const iron = stdMat(B.iron, { roughness: 0.5, metalness: 0.4 });
  // 좌판 널빤지 3장
  for (let i = 0; i < 3; i++) {
    addMesh(g, new THREE.BoxGeometry(B.width, 0.05, B.depth / 3 - 0.02), wood, [0, B.seatHeight, -B.depth / 3 + (i * B.depth) / 3], { receive: true });
  }
  // 등받이 널빤지 2장 (살짝 뒤로 기울임)
  for (let i = 0; i < 2; i++) {
    const m = addMesh(g, new THREE.BoxGeometry(B.width, 0.12, 0.04), wood, [0, B.seatHeight + 0.2 + i * 0.2, -B.depth / 2 - 0.04 - i * 0.03]);
    m.rotation.x = -0.18;
  }
  // 무쇠 다리
  for (const sx of [-1, 1]) {
    addMesh(g, new THREE.BoxGeometry(0.06, B.seatHeight, B.depth), iron, [sx * (B.width / 2 - 0.15), B.seatHeight / 2, 0]);
    addMesh(g, new THREE.BoxGeometry(0.06, B.backHeight, 0.06), iron, [sx * (B.width / 2 - 0.15), B.seatHeight + B.backHeight / 2, -B.depth / 2 - 0.03]);
  }
  // 좌판 위 살짝 쌓인 눈
  addMesh(g, new THREE.BoxGeometry(B.width * 0.5, 0.03, 0.12), stdMat(COLORS.snowbank), [B.width * 0.22, B.seatHeight + 0.04, -B.depth / 3], { cast: false });
  return g;
}

/**
 * 광장 캠프파이어: 돌 테두리 + 장작 + 일렁이는 불꽃(발광 원뿔) + 솟아오르는 불티 + 주황 조명.
 * flare()로 쪽지를 태울 때 불이 확 일어난다.
 */
export function createCampfire() {
  const C = CAMPFIRE;
  const rng = createRng(31);
  const group = new THREE.Group();
  group.position.set(C.position.x, 0, C.position.z);

  // 돌 테두리
  const stoneGeo = new THREE.DodecahedronGeometry(C.stoneSize, 0);
  const stoneMat = stdMat(0x6b6672, { flat: true, roughness: 1 });
  for (let i = 0; i < C.stoneCount; i++) {
    const a = (i / C.stoneCount) * Math.PI * 2;
    const s = range(rng, 0.8, 1.2);
    addMesh(group, stoneGeo, stoneMat, [Math.cos(a) * C.stoneRingRadius, C.stoneSize * 0.5, Math.sin(a) * C.stoneRingRadius], { scale: [s * 1.2, s * 0.8, s], rotation: [rng(), rng(), rng()] });
  }
  // 장작 (원뿔 모양으로 기대 세움)
  const logMat = stdMat(0x4a2e1c);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const log = addMesh(group, new THREE.CylinderGeometry(C.logRadius, C.logRadius * 1.1, C.logLength, 7), logMat, [Math.cos(a) * 0.3, 0.35, Math.sin(a) * 0.3]);
    log.rotation.set(0, -a, 0);
    log.rotateZ(0.9);
  }
  // 숯불 바닥
  addMesh(group, new THREE.CircleGeometry(0.55, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6a20).multiplyScalar(1.8) }), [0, 0.06, 0], { rotation: [-Math.PI / 2, 0, 0], cast: false });

  // 불꽃 (더하기 혼합 원뿔들, 매 프레임 높이·폭이 일렁인다)
  const flames = C.flames.map((f, i) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(f.color).multiplyScalar(f.glow),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const geo = new THREE.ConeGeometry(f.radius, f.height, 9, 1, true);
    geo.translate(0, f.height / 2, 0);
    const m = addMesh(group, geo, mat, [0, 0.12, 0], { cast: false });
    m.rotation.y = i * 0.7;
    return m;
  });

  // 불티 (위로 솟다 사라지는 점들)
  const E = C.embers;
  const pos = new Float32Array(E.count * 3);
  const age = new Float32Array(E.count);
  const vel: THREE.Vector3[] = [];
  const respawn = (i: number, burst = 1) => {
    pos.set([range(rng, -0.25, 0.25), 0.5, range(rng, -0.25, 0.25)], i * 3);
    vel[i] = new THREE.Vector3(range(rng, -E.spread, E.spread), E.rise * range(rng, 0.7, 1.3) * burst, range(rng, -E.spread, E.spread));
  };
  for (let i = 0; i < E.count; i++) {
    respawn(i);
    age[i] = rng() * E.life;
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const embers = new THREE.Points(
    emberGeo,
    new THREE.PointsMaterial({ size: E.size, map: emberTexture(), color: new THREE.Color(E.color).multiplyScalar(E.glow), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  embers.frustumCulled = false;
  group.add(embers);

  const light = new THREE.PointLight(C.light.color, C.light.intensity, C.light.distance, 1.5);
  light.position.y = C.light.height;
  group.add(light);
  group.add(createLightPool(C.poolRadius, C.poolStrength));

  const colliders: CircleCollider[] = [{ x: C.position.x, z: C.position.z, radius: C.colliderRadius }];
  let flare = 0;
  let burst = 1;

  return {
    object: group,
    colliders,
    /** 불꽃 중심 (월드) */
    center: new THREE.Vector3(C.position.x, 0.6, C.position.z),
    /** 쪽지가 타들어갈 때 불이 확 일어난다 */
    flare() {
      flare = 1;
      burst = BURN.emberBurst;
    },
    update(t: number, dt: number) {
      flare = Math.max(0, flare - dt / BURN.flareTime);
      burst = 1 + (burst - 1) * Math.exp(-dt * 2);
      const boost = 1 + flare * BURN.flareScale;
      flames.forEach((m, i) => {
        const n = Math.sin(t * C.flickerSpeed + i * 2.1) * 0.5 + Math.sin(t * C.flickerSpeed * 1.7 + i) * 0.5;
        const h = (1 + n * C.flickerAmount) * boost;
        const w = (1 - n * C.flickerAmount * 0.5) * (1 + flare * 0.3);
        m.scale.set(w, h, w);
        m.rotation.y += dt * (0.6 + i * 0.3);
      });
      light.intensity = C.light.intensity * (1 + Math.sin(t * 13) * C.light.flicker * 0.5 + Math.sin(t * 7.3) * C.light.flicker * 0.5) * (1 + flare);
      for (let i = 0; i < E.count; i++) {
        age[i] += dt;
        if (age[i] > E.life) {
          age[i] = 0;
          respawn(i, burst);
        }
        const v = vel[i];
        pos[i * 3] += v.x * dt;
        pos[i * 3 + 1] += v.y * dt;
        pos[i * 3 + 2] += v.z * dt;
        v.x += Math.sin(t * 3 + i) * dt * 0.4;
      }
      emberGeo.attributes.position.needsUpdate = true;
    },
  };
}

export type Campfire = ReturnType<typeof createCampfire>;

/** 벤치 배치 정보: 위치·방향(앉아서 보는 쪽)·무엇을 보는지 */
export interface BenchSpot {
  kind: 'fire' | 'tree';
  /** 앉는 자리 (월드, 바닥 높이 0) */
  seat: THREE.Vector3;
  /** 앉아서 바라보는 방향 (Y축 회전) */
  facing: number;
  /** 바라보는 대상 중심 (월드) */
  target: THREE.Vector3;
}

/** 불 주변 + 트리 앞 벤치들. 앉는 쪽이 대상을 향한다 */
export function createBenches(fireCenter: THREE.Vector3, treeCenter: THREE.Vector3) {
  const B = BENCHES;
  const group = new THREE.Group();
  const spots: BenchSpot[] = [];
  const colliders: CircleCollider[] = [];

  const place = (kind: 'fire' | 'tree', center: THREE.Vector3, angle: number, dist: number) => {
    const x = center.x + Math.cos(angle) * dist;
    const z = center.z + Math.sin(angle) * dist;
    const facing = Math.atan2(center.x - x, center.z - z);
    const bench = createBench();
    bench.position.set(x, 0, z);
    bench.rotation.y = facing;
    group.add(bench);
    spots.push({ kind, seat: new THREE.Vector3(x, 0, z), facing, target: center.clone() });
    // 등받이 쪽에만 충돌체 (앞쪽은 다가가서 앉을 수 있게)
    colliders.push({ x: x - Math.sin(facing) * 0.25, z: z - Math.cos(facing) * 0.25, radius: B.colliderRadius });
  };

  const outward = Math.atan2(fireCenter.z, fireCenter.x);
  for (const off of B.fireAngles) place('fire', fireCenter, outward + off, B.fireDistance);
  for (const a of B.treeAngles) place('tree', treeCenter, a, B.treeDistance);

  return { object: group, spots, colliders };
}
