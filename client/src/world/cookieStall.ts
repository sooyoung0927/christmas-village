import { CANVAS_FONT, t } from '../i18n';
import * as THREE from 'three';
import { COOKIE_STALL, GLOW, LIGHT_POOL } from '../constants';
import type { CircleCollider } from '../core/collision';
import { addMesh, stdMat } from '../utils/materials';
import { createLightPool } from './lightFx';

/** 간판 글씨 텍스처 */
function signTexture(): THREE.CanvasTexture {
  const S = COOKIE_STALL.sign;
  const c = document.createElement('canvas');
  c.width = S.canvasWidth;
  c.height = S.canvasHeight;
  const g = c.getContext('2d')!;
  const draw = () => {
    g.fillStyle = COOKIE_STALL.colors.signBg;
    g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = COOKIE_STALL.colors.signText;
    g.lineWidth = 6;
    g.strokeRect(6, 6, c.width - 12, c.height - 12);
    g.fillStyle = COOKIE_STALL.colors.signText;
    // 테두리 안쪽에 다 들어가도록 글자 크기를 줄여 맞춤 (이모지·글꼴 폭이 기기마다 다름)
    const maxWidth = c.width - S.textPadding * 2;
    let size = Math.round(c.height * 0.46);
    g.font = `${size}px ${CANVAS_FONT}`;
    while (size > 12 && g.measureText(t('sign.cookie')).width > maxWidth) {
      size -= 2;
      g.font = `${size}px ${CANVAS_FONT}`;
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(t('sign.cookie'), c.width / 2, c.height / 2 + 2);
  };
  draw();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  document.fonts?.load('40px Jua').then(() => {
    draw();
    tex.needsUpdate = true;
  });
  return tex;
}

/** 카운터 위에 눕혀 둔 진저브레드 사람 쿠키 (위에서 보면 사람 모양) */
function gingerbreadMan(dough: THREE.Material, icing: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const t = 0.03;
  addMesh(g, new THREE.CylinderGeometry(0.06, 0.06, t, 12), dough, [0, 0, -0.1], { cast: false });
  addMesh(g, new THREE.BoxGeometry(0.11, t, 0.13), dough, [0, 0, 0.01], { cast: false });
  for (const s of [-1, 1]) {
    addMesh(g, new THREE.BoxGeometry(0.08, t, 0.04), dough, [s * 0.085, 0, -0.03], { cast: false, rotation: [0, s * 0.4, 0] });
    addMesh(g, new THREE.BoxGeometry(0.045, t, 0.1), dough, [s * 0.035, 0, 0.11], { cast: false, rotation: [0, -s * 0.25, 0] });
  }
  // 하얀 아이싱 단추
  for (const z of [-0.02, 0.03]) addMesh(g, new THREE.CylinderGeometry(0.012, 0.012, t + 0.008, 6), icing, [0, 0, z], { cast: false });
  return g;
}

/**
 * 광장 서쪽 앞 진저브레드 쿠키 공방: 나무 카운터 + 줄무늬 지붕(눈 덮임) + 빛나는 간판 + 진열된 쿠키·병.
 * 로컬 +Z(가게 앞)가 광장 가운데(트리)를 본다.
 */
export function createCookieStall() {
  const S = COOKIE_STALL;
  const C = S.colors;
  const group = new THREE.Group();
  const x = Math.cos(S.angle) * S.radius;
  const z = Math.sin(S.angle) * S.radius;
  group.position.set(x, 0, z);
  group.rotation.y = Math.atan2(-x, -z);
  group.scale.setScalar(S.scale);

  const wood = stdMat(C.wood);
  const woodDark = stdMat(C.woodDark);
  const K = S.counter;

  // 카운터 + 상판
  addMesh(group, new THREE.BoxGeometry(K.width, K.height, K.depth), wood, [0, K.height / 2, 0], { receive: true });
  addMesh(group, new THREE.BoxGeometry(K.width + 0.2, 0.08, K.depth + 0.2), stdMat(C.plank), [0, K.height + 0.04, 0], { receive: true });
  // 앞판 세로 널빤지 줄
  for (let i = -3; i <= 3; i++) addMesh(group, new THREE.BoxGeometry(0.04, K.height * 0.9, 0.02), woodDark, [(i * K.width) / 8, K.height * 0.47, K.depth / 2 + 0.01], { cast: false });

  // 기둥 4개 + 뒷벽 + 선반
  const hw = K.width / 2;
  for (const sx of [-1, 1]) {
    for (const sz of [S.backWall.z, K.depth / 2]) {
      addMesh(group, new THREE.CylinderGeometry(S.postRadius, S.postRadius, S.postHeight, 6), woodDark, [sx * hw, S.postHeight / 2, sz]);
    }
  }
  addMesh(group, new THREE.BoxGeometry(K.width, S.backWall.height, 0.08), woodDark, [0, S.backWall.height / 2, S.backWall.z - 0.05], { receive: true });
  const shelfMat = stdMat(C.plank);
  const jarMat = new THREE.MeshStandardMaterial({ color: C.jar, transparent: true, opacity: 0.55, roughness: 0.15 });
  const doughMat = stdMat(C.cookie);
  const icingMat = stdMat(C.icing);
  for (const [i, h] of [1.45, 1.95].entries()) {
    addMesh(group, new THREE.BoxGeometry(K.width - 0.2, 0.05, 0.3), shelfMat, [0, h, S.backWall.z + 0.12]);
    for (let k = -2; k <= 2; k++) {
      const jx = k * 0.6 + (i ? 0.3 : 0);
      if (Math.abs(jx) > hw - 0.2) continue;
      addMesh(group, new THREE.CylinderGeometry(0.11, 0.11, 0.26, 10), jarMat, [jx, h + 0.16, S.backWall.z + 0.12], { cast: false });
      addMesh(group, new THREE.CylinderGeometry(0.08, 0.08, 0.05, 10), doughMat, [jx, h + 0.08, S.backWall.z + 0.12], { cast: false });
      addMesh(group, new THREE.CylinderGeometry(0.12, 0.12, 0.04, 10), stdMat(k % 2 ? C.stripeA : C.stripeB), [jx, h + 0.31, S.backWall.z + 0.12], { cast: false });
    }
  }

  // 진열된 쿠키 (카운터 위)
  for (let i = 0; i < 5; i++) {
    const man = gingerbreadMan(doughMat, icingMat);
    man.position.set(-1.2 + i * 0.6, K.height + 0.1, 0.12 + (i % 2) * 0.12);
    man.rotation.y = (i - 2) * 0.25;
    group.add(man);
  }
  // 쟁반 위 동그란 쿠키
  addMesh(group, new THREE.CylinderGeometry(0.3, 0.3, 0.02, 16), stdMat(0xe9e2d6), [1.15, K.height + 0.09, -0.2], { cast: false });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    addMesh(group, new THREE.CylinderGeometry(0.07, 0.07, 0.025, 10), i % 2 ? doughMat : icingMat, [1.15 + Math.cos(a) * 0.17, K.height + 0.11, -0.2 + Math.sin(a) * 0.17], { cast: false });
  }

  // 줄무늬 지붕 (앞으로 기울어짐) + 눈
  const R = S.roof;
  const roof = new THREE.Group();
  roof.position.set(0, S.postHeight + 0.05, (S.backWall.z + K.depth / 2) / 2);
  roof.rotation.x = R.tilt;
  const sw = R.width / R.stripes;
  for (let i = 0; i < R.stripes; i++) {
    addMesh(roof, new THREE.BoxGeometry(sw, R.thickness, R.depth), stdMat(i % 2 ? C.stripeB : C.stripeA), [-R.width / 2 + sw * (i + 0.5), 0, 0]);
  }
  addMesh(roof, new THREE.BoxGeometry(R.width + 0.04, 0.09, R.depth - 0.1), stdMat(C.snow), [0, R.thickness / 2 + 0.04, -0.05], { cast: false, receive: true });
  group.add(roof);

  // 간판 (지붕 앞 위)
  const sign = addMesh(
    group,
    new THREE.PlaneGeometry(S.sign.width, S.sign.height),
    new THREE.MeshBasicMaterial({ map: signTexture(), color: new THREE.Color(1, 1, 1).multiplyScalar(1.25) }),
    [0, S.postHeight + 0.75, K.depth / 2 + 0.25],
    { cast: false },
  );
  sign.rotation.x = -0.12;

  // 앞 기둥에 매단 등불 두 개 + 바닥 빛 웅덩이
  const lantern = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc067).multiplyScalar(GLOW.lantern) });
  for (const sx of [-1, 1]) addMesh(group, new THREE.SphereGeometry(0.11, 10, 8), lantern, [sx * (hw + 0.05), S.postHeight - 0.35, K.depth / 2 + 0.12], { cast: false });
  const pool = createLightPool(LIGHT_POOL.lampRadius, LIGHT_POOL.lampStrength);
  pool.position.z = K.depth / 2 + 1.2; // 높이(y)는 createLightPool이 땅 위로 띄워 둔 값 그대로 (0이면 땅과 겹쳐 지직거린다)
  group.add(pool);

  group.updateMatrixWorld(true);
  const toWorld = (lx: number, lz: number) => new THREE.Vector3(lx, 0, lz).applyMatrix4(group.matrixWorld);
  const colliders: CircleCollider[] = [];
  for (let lx = -hw + 0.3; lx <= hw - 0.3 + 1e-3; lx += 0.65) {
    for (const lz of [S.backWall.z + 0.1, 0.05]) {
      const w = toWorld(lx, lz);
      colliders.push({ x: w.x, z: w.z, radius: S.colliderRadius * S.scale });
    }
  }

  const front = toWorld(0, S.frontZ);
  return {
    object: group,
    colliders,
    /** 카운터 앞 (버튼 기준·도착 지점) */
    front,
    /** 카운터 앞에서 가게를 바라보는 방향 */
    facingStall: group.rotation.y + Math.PI,
  };
}

export type CookieStall = ReturnType<typeof createCookieStall>;
