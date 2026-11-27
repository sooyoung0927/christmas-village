import * as THREE from 'three';
import { COLORS, PHOTO_STUDIO, PINES } from '../../constants';
import type { CircleCollider } from '../../core/collision';
import { addMesh, stdMat } from '../../utils/materials';
import { createStringLights, type StringSpan } from '../lightFx';
import { getPineGeometry, getPineMaterial, pineLightSpans } from '../pines';
import { awningTexture, floorTexture, kioskHeaderTexture, kioskScreenTexture, neonSignTexture } from './textures';

/** BoxGeometry 면 순서: +X, -X, +Y, -Y, +Z, -Z */
const FACE = { px: 0, nx: 1, py: 2, ny: 3, pz: 4, nz: 5 } as const;

function faceMaterials(base: THREE.Material, overrides: Partial<Record<number, THREE.Material>>): THREE.Material[] {
  return [0, 1, 2, 3, 4, 5].map((i) => overrides[i] ?? base);
}

/** 사진 기기 (인생네컷 부스 같은 키오스크). 화면이 로컬 +Z를 본다. */
function createKiosk(): { group: THREE.Group; pick: THREE.Mesh[] } {
  const K = PHOTO_STUDIO.kiosk;
  const C = PHOTO_STUDIO.colors;
  const g = new THREE.Group();
  const body = stdMat(C.kioskBody, { roughness: 0.5 });
  const trim = stdMat(C.kioskTrim, { roughness: 0.5 });
  const pick: THREE.Mesh[] = [];

  pick.push(addMesh(g, new THREE.BoxGeometry(K.width, K.height, K.depth), body, [0, K.height / 2, 0]));
  pick.push(addMesh(g, new THREE.BoxGeometry(K.width + 0.06, 0.16, K.depth + 0.06), trim, [0, 0.08, 0]));
  for (const sx of [-1, 1]) addMesh(g, new THREE.BoxGeometry(0.05, K.height * 0.8, K.depth + 0.02), trim, [(sx * K.width) / 2, K.height * 0.5, 0]);

  const screenTex = kioskScreenTexture();
  const screen = addMesh(
    g,
    new THREE.PlaneGeometry(0.6, 0.75),
    new THREE.MeshStandardMaterial({ map: screenTex, emissiveMap: screenTex, emissive: 0xffffff, emissiveIntensity: 0.75, roughness: 0.3 }),
    [0, 1.05, K.depth / 2 + 0.006],
    { cast: false },
  );
  pick.push(screen);
  // 카메라 렌즈
  const lens = new THREE.CylinderGeometry(0.075, 0.075, 0.06, 20);
  lens.rotateX(Math.PI / 2);
  addMesh(g, lens, stdMat(0x222222, { roughness: 0.2, metalness: 0.4 }), [0, 1.6, K.depth / 2 + 0.03], { cast: false });
  addMesh(g, new THREE.TorusGeometry(0.09, 0.015, 8, 24), trim, [0, 1.6, K.depth / 2 + 0.05], { cast: false });
  // 머리 간판
  const headTex = kioskHeaderTexture();
  const header = addMesh(
    g,
    new THREE.BoxGeometry(K.width + 0.1, 0.26, 0.22),
    faceMaterials(trim, { [FACE.pz]: new THREE.MeshStandardMaterial({ map: headTex, emissiveMap: headTex, emissive: 0xffffff, emissiveIntensity: 0.5 }) }),
    [0, K.height + 0.13, K.depth / 2 - 0.11],
  );
  pick.push(header);
  return { group: g, pick };
}

/**
 * 인생사진관: 네온 간판 + 줄무늬 차양 + 반목조 외벽 + 눈 덮인 박공지붕.
 * 안은 분홍 벽, 체크 바닥, 촬영 배경판, 링 조명, 사진 기기.
 * 로컬 +Z가 광장 중앙, 앞벽 z=0, 뒷벽 z=-depth.
 */
export function createPhotoStudio() {
  const S = PHOTO_STUDIO;
  const C = S.colors;
  const W = S.width;
  const D = S.depth;
  const H = S.wallHeight;
  const t = S.wallThickness;
  const hw = S.door.halfWidth;

  const group = new THREE.Group();
  group.position.set(S.position.x, 0, S.position.z);
  group.rotation.y = Math.atan2(-S.position.x, -S.position.z);

  const plaster = stdMat(C.plaster);
  const inner = stdMat(C.interior, { roughness: 0.9 });
  const timber = stdMat(C.timber);

  // ── 벽 (안쪽 면만 분홍)
  addMesh(group, new THREE.BoxGeometry(W, H, t), faceMaterials(plaster, { [FACE.pz]: inner }), [0, H / 2, -D + t / 2], { receive: true });
  addMesh(group, new THREE.BoxGeometry(t, H, D), faceMaterials(plaster, { [FACE.px]: inner }), [-W / 2 + t / 2, H / 2, -D / 2], { receive: true });
  addMesh(group, new THREE.BoxGeometry(t, H, D), faceMaterials(plaster, { [FACE.nx]: inner }), [W / 2 - t / 2, H / 2, -D / 2], { receive: true });
  const pw = W / 2 - hw;
  for (const sx of [-1, 1]) {
    addMesh(group, new THREE.BoxGeometry(pw, H, t), faceMaterials(plaster, { [FACE.nz]: inner }), [sx * (hw + pw / 2), H / 2, -t / 2], { receive: true });
  }
  addMesh(group, new THREE.BoxGeometry(hw * 2, H - S.door.height, t), faceMaterials(plaster, { [FACE.nz]: inner }), [0, (H + S.door.height) / 2, -t / 2]);

  // ── 박공 (옆벽 위 삼각형)
  const R = S.roof;
  const gable = new THREE.Shape();
  gable.moveTo(0, H);
  gable.lineTo(-D, H);
  gable.lineTo(-D / 2, H + R.rise);
  gable.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gable, { depth: t, bevelEnabled: false });
  gableGeo.rotateY(-Math.PI / 2); // 모양의 x → 로컬 z
  for (const sx of [-1, 1]) {
    const m = addMesh(group, gableGeo, plaster, [sx < 0 ? -W / 2 + t : W / 2, 0, 0]);
    m.receiveShadow = true;
  }

  // ── 지붕 (앞뒤 경사면) + 눈
  const run = D / 2 + R.overhang;
  const slope = Math.atan2(R.rise, run);
  const len = Math.hypot(run, R.rise);
  const roofMat = stdMat(C.roof);
  const snowMat = stdMat(COLORS.snowbank);
  for (const side of [1, -1]) {
    // side=1: 앞쪽 경사 (z: +overhang → -D/2), side=-1: 뒤쪽
    const zMid = side > 0 ? (R.overhang - D / 2) / 2 : (-D / 2 - D - R.overhang) / 2;
    const slab = addMesh(group, new THREE.BoxGeometry(W + R.overhang * 2, R.thickness, len), roofMat, [0, H + R.rise / 2, zMid]);
    slab.rotation.x = side * slope;
    const n = new THREE.Vector3(0, Math.cos(slope), side * Math.sin(slope));
    const snow = addMesh(group, new THREE.BoxGeometry(W + R.overhang * 2 + 0.05, R.snow, len + 0.04), snowMat, [0, H + R.rise / 2, zMid], { receive: true });
    snow.rotation.x = side * slope;
    snow.position.addScaledVector(n, (R.thickness + R.snow) / 2);
  }

  // ── 반목조 나무 기둥/보 (정면)
  const T = S.timber;
  for (const x of [-W / 2 + T / 2, -hw - T / 2, hw + T / 2, W / 2 - T / 2]) {
    addMesh(group, new THREE.BoxGeometry(T, H, 0.08), timber, [x, H / 2, 0.04]);
  }
  addMesh(group, new THREE.BoxGeometry(W, T, 0.08), timber, [0, S.door.height + T / 2, 0.04]);
  addMesh(group, new THREE.BoxGeometry(W, T, 0.08), timber, [0, H - T / 2, 0.04]);

  // ── 정면 창문 (따뜻한 불빛) + 나무 창살
  const Wn = S.window;
  const glow = stdMat(C.windowGlow, { emissive: C.windowGlow, emissiveIntensity: 0.9 });
  for (const sx of [-1, 1]) {
    const x = sx * (hw + pw / 2);
    addMesh(group, new THREE.BoxGeometry(Wn.width, Wn.height, 0.05), glow, [x, Wn.y, 0.03], { cast: false });
    addMesh(group, new THREE.BoxGeometry(0.06, Wn.height, 0.09), timber, [x, Wn.y, 0.06], { cast: false });
    addMesh(group, new THREE.BoxGeometry(Wn.width, 0.06, 0.09), timber, [x, Wn.y, 0.06], { cast: false });
    addMesh(group, new THREE.BoxGeometry(Wn.width + 0.2, 0.08, 0.2), timber, [x, Wn.y - Wn.height / 2 - 0.04, 0.1]);
  }

  // ── 줄무늬 차양
  const A = S.awning;
  const aTex = awningTexture();
  const stripe = new THREE.MeshStandardMaterial({ map: aTex, roughness: 0.8, side: THREE.DoubleSide });
  const red = stdMat(0xd8303a);
  const aLen = Math.hypot(A.depth, A.drop);
  const awning = addMesh(group, new THREE.BoxGeometry(A.width, 0.06, aLen), faceMaterials(red, { [FACE.py]: stripe, [FACE.ny]: stripe }), [0, A.y - A.drop / 2, A.depth / 2 + 0.05]);
  awning.rotation.x = Math.atan2(A.drop, A.depth);
  addMesh(group, new THREE.BoxGeometry(A.width, A.valance, 0.04), faceMaterials(red, { [FACE.pz]: stripe, [FACE.nz]: stripe }), [0, A.y - A.drop - A.valance / 2, A.depth + 0.05]);

  // ── 네온 간판 (지붕 앞 처마 바로 앞)
  const Sg = S.sign;
  const signTex = neonSignTexture();
  const signFront = new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: 0xffffff, emissiveIntensity: 1.0, roughness: 0.6 });
  const signZ = R.overhang + Sg.depth / 2 + 0.05;
  const sign = addMesh(group, new THREE.BoxGeometry(Sg.width, Sg.height, Sg.depth), faceMaterials(stdMat(0x173232), { [FACE.pz]: signFront }), [0, Sg.y, signZ]);
  sign.castShadow = false;
  const signLight = new THREE.PointLight(C.signLight, 14, 9, 1.6);
  signLight.position.set(0, Sg.y - 0.9, signZ + 1.6);
  group.add(signLight);

  // ── 실내 바닥
  const floor = addMesh(group, new THREE.PlaneGeometry(W - 2 * t, D - t), new THREE.MeshStandardMaterial({ map: floorTexture(12), roughness: 0.8 }), [0, 0.015, -D / 2 - t / 2], {
    rotation: [-Math.PI / 2, 0, 0],
    receive: true,
    cast: false,
  });

  // ── 촬영 배경판 + 꼬마전구 + 링 조명
  const B = S.backdrop;
  const backZ = -D + t + B.inset;
  addMesh(group, new THREE.BoxGeometry(B.width + 0.2, B.height + 0.2, 0.06), stdMat(COLORS.gold, { roughness: 0.4, metalness: 0.3 }), [0, 0.1 + B.height / 2, backZ + 0.03], { cast: false });
  addMesh(group, new THREE.BoxGeometry(B.width, B.height, 0.06), stdMat(C.backdrop, { roughness: 0.95 }), [0, 0.1 + B.height / 2, backZ + 0.06], { cast: false, receive: true });
  const backdropFront = backZ + 0.09;
  const bulbGeo = new THREE.SphereGeometry(0.05, 8, 6);
  const bulbColors = [0xfff1c4, 0xffc7d8, 0xc8f0ff];
  for (let i = 0; i < 15; i++) {
    const f = i / 14;
    const x = (f - 0.5) * (B.width - 0.4);
    const y = 0.1 + B.height - 0.25 - Math.sin(f * Math.PI) * 0.25;
    const col = bulbColors[i % bulbColors.length];
    addMesh(group, bulbGeo, stdMat(col, { emissive: col, emissiveIntensity: 1.4 }), [x, y, backdropFront + 0.03], { cast: false });
  }
  const ring = stdMat(C.ringLight, { emissive: C.ringLight, emissiveIntensity: 0.8 });
  for (const rl of S.ringLights) {
    addMesh(group, new THREE.CylinderGeometry(0.03, 0.04, 1.75, 6), stdMat(0x333333), [rl.x, 0.875, rl.z]);
    const torus = addMesh(group, new THREE.TorusGeometry(0.34, 0.05, 10, 32), ring, [rl.x, 2.05, rl.z], { cast: false });
    // 촬영 자리 쪽으로 반쯤 돌린다
    torus.rotation.y = Math.atan2(S.photoSpot.x - rl.x, S.photoSpot.z - rl.z) * 0.5;
  }
  const snowTextAnchor = new THREE.Group();
  snowTextAnchor.position.set(0, 0, backdropFront);
  group.add(snowTextAnchor);

  // ── 실내 조명
  const room = new THREE.PointLight(C.roomLight, 30, 11, 1.5);
  room.position.set(0, H - 0.6, -D / 2 - 0.5);
  group.add(room);

  // ── 사진 기기
  const K = S.kiosk;
  const kiosk = createKiosk();
  kiosk.group.position.set(K.x, 0, K.z);
  // 출입구 쪽을 보면서 살짝 방 안쪽으로
  kiosk.group.rotation.y = 0.35;
  group.add(kiosk.group);

  // ── 양옆 전나무 (전구를 나선으로 감았다)
  const pineSpans: StringSpan[] = [];
  for (const [i, fp] of S.flankPines.entries()) {
    pineSpans.push(...pineLightSpans(new THREE.Vector3(fp.x, 0, fp.z), fp.scale, i * 1.7));
    const pine = new THREE.Mesh(getPineGeometry(), getPineMaterial());
    pine.position.set(fp.x, 0, fp.z);
    pine.scale.setScalar(fp.scale);
    pine.castShadow = pine.receiveShadow = true;
    group.add(pine);
  }
  const pineBulbs = createStringLights(pineSpans, 23);
  group.add(pineBulbs.object);

  // ── 월드 좌표 정보 / 충돌
  group.updateMatrixWorld(true);
  const M = group.matrixWorld;
  const toWorld = (x: number, z: number) => new THREE.Vector3(x, 0, z).applyMatrix4(M);
  const colliders: CircleCollider[] = [];
  const blockLine = (x0: number, z0: number, x1: number, z1: number) => {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / S.blockerSpacing));
    for (let i = 0; i <= n; i++) {
      const w = toWorld(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n);
      colliders.push({ x: w.x, z: w.z, radius: S.blockerRadius });
    }
  };
  blockLine(-W / 2, -D + t / 2, W / 2, -D + t / 2);
  blockLine(-W / 2 + t / 2, 0, -W / 2 + t / 2, -D);
  blockLine(W / 2 - t / 2, 0, W / 2 - t / 2, -D);
  blockLine(-W / 2, -t / 2, -hw, -t / 2);
  blockLine(hw, -t / 2, W / 2, -t / 2);
  const kw = toWorld(K.x, K.z);
  colliders.push({ x: kw.x, z: kw.z, radius: Math.max(K.width, K.depth) * 0.65 });
  for (const rl of S.ringLights) {
    const w = toWorld(rl.x, rl.z);
    colliders.push({ x: w.x, z: w.z, radius: 0.25 });
  }
  for (const fp of S.flankPines) {
    const w = toWorld(fp.x, fp.z);
    colliders.push({ x: w.x, z: w.z, radius: PINES.colliderRadius * fp.scale });
  }

  return {
    object: group,
    colliders,
    raycastTargets: [floor] as THREE.Object3D[],
    /** 사진 찍을 때 서는 자리 (월드) */
    photoSpot: toWorld(S.photoSpot.x, S.photoSpot.z),
    /** 출입구(카메라) 쪽을 바라보는 방향 */
    facing: group.rotation.y,
    /** 눈 글씨를 붙일 배경판 앞면 기준점 (로컬 원점 = 배경판 가운데 바닥) */
    snowTextAnchor,
    /** 탭으로 고르는 사진 기기 메시들 */
    kioskMeshes: kiosk.pick,
    kioskPosition: kw,
    /** 출입구 앞 (지도·초대 도착 자리)과 건물을 바라보는 방향 */
    entrance: toWorld(0, S.entranceOut),
    entranceFacing: group.rotation.y + Math.PI,
    update: pineBulbs.update,
  };
}

export type PhotoStudio = ReturnType<typeof createPhotoStudio>;
