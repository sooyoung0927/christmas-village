import { CANVAS_FONT, t } from '../../i18n';
import * as THREE from 'three';
import { COLORS, LIGHTS, SNOWBALL_BOOTH } from '../../constants';
import type { CircleCollider } from '../../core/collision';
import { addMesh, stdMat } from '../../utils/materials';
import { drawTextCentered } from '../../utils/canvasText';
import { Target } from './target';

function makeSignTexture(): THREE.CanvasTexture {
  const S = SNOWBALL_BOOTH.sign;
  const canvas = document.createElement('canvas');
  canvas.width = S.canvasWidth;
  canvas.height = S.canvasHeight;
  const g = canvas.getContext('2d')!;
  const draw = () => {
    g.fillStyle = '#8c1020';
    g.fillRect(0, 0, S.canvasWidth, S.canvasHeight);
    g.strokeStyle = '#e8b84a';
    g.lineWidth = 8;
    g.strokeRect(6, 6, S.canvasWidth - 12, S.canvasHeight - 12);
    // 아이폰 Safari는 글자 폭을 좁게 재서 오른쪽이 잘렸다: 실제로 그려진 범위로 맞춘다 (utils/canvasText.ts)
    const size = Math.round(S.canvasHeight * 0.5);
    drawTextCentered(g, text, `${size}px ${CANVAS_FONT}`, '#fff6e0', S.canvasWidth / 2, S.canvasHeight / 2 + 2, S.canvasWidth - 70, size);
  };
  const text = t('sign.snowball');
  draw();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  // 글꼴(Jua)이 늦게 오면 그 글꼴로 다시 그린다. 웹 글꼴은 글자 범위별로 나뉘어 있어 이 문구의 글자로 불러야 한글 조각까지 온다
  document.fonts?.load(`40px ${CANVAS_FONT}`, text).then(() => {
    draw();
    tex.needsUpdate = true;
  });
  return tex;
}

/**
 * 눈덩이 던지기 부스: 뒷벽 + 간판 + 울타리 + 카운터 + 레일 위 과녁 3개.
 * 로컬 +Z가 광장 중앙을 바라보고, 플레이어는 울타리 앞 throwSpot에서 던진다.
 */
export function createSnowballBooth() {
  const B = SNOWBALL_BOOTH;
  const group = new THREE.Group();
  group.position.set(B.position.x, 0, B.position.z);
  group.rotation.y = Math.atan2(-B.position.x, -B.position.z);
  group.scale.setScalar(B.scale);

  const wood = stdMat(COLORS.boothWood);
  const woodDark = stdMat(COLORS.boothWoodDark);

  // 뒷벽 + 기둥 + 간판
  const W = B.backWall;
  addMesh(group, new THREE.BoxGeometry(W.width, W.height, W.depth), wood, [0, W.height / 2, W.z], { receive: true });
  for (const sx of [-1, 1]) {
    addMesh(group, new THREE.CylinderGeometry(B.post.radius, B.post.radius, B.post.height, 8), woodDark, [(sx * W.width) / 2, B.post.height / 2, W.z + W.depth]);
  }
  // 밤에도 읽히도록 간판 글씨 자체 발광
  const signTex = makeSignTexture();
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.4, roughness: 0.8 });
  const sign = addMesh(group, new THREE.BoxGeometry(B.sign.width, B.sign.height, 0.2), [woodDark, woodDark, woodDark, woodDark, signMat, woodDark], [0, B.sign.y, W.z + W.depth]);
  sign.castShadow = false;
  // 간판 위 빨간 지붕 띠
  addMesh(group, new THREE.BoxGeometry(W.width + 0.6, 0.3, 1.2), stdMat(COLORS.boothRoof), [0, B.post.height, W.z + 0.3]);

  // 과녁 레일 + 과녁
  const targets: Target[] = [];
  for (const lane of B.targets) {
    addMesh(group, new THREE.BoxGeometry(B.railHalfLength * 2, B.railHeight, B.railWidth), woodDark, [0, B.railHeight / 2, lane.z], { receive: true });
    const t = new Target(lane);
    group.add(t.object);
    targets.push(t);
  }

  // 울타리 (앞줄 + 좌우)
  const F = B.fence;
  const postGeo = new THREE.BoxGeometry(F.postSize, F.height, F.postSize);
  const addFenceLine = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(len / F.postSpacing));
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      addMesh(group, postGeo, wood, [x0 + (x1 - x0) * k, F.height / 2, z0 + (z1 - z0) * k]);
    }
    const bar = new THREE.BoxGeometry(len, F.barHeight, F.postSize * 0.7);
    for (const h of [F.height * 0.45, F.height * 0.9]) {
      const m = addMesh(group, bar, wood, [(x0 + x1) / 2, h, (z0 + z1) / 2]);
      m.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    }
  };
  const halfCounter = B.counter.width / 2;
  addFenceLine(-F.sideX, F.z, -halfCounter, F.z);
  addFenceLine(halfCounter, F.z, F.sideX, F.z);
  addFenceLine(-F.sideX, F.z, -F.sideX, W.z);
  addFenceLine(F.sideX, F.z, F.sideX, W.z);

  // 가운데 카운터 + 눈덩이 더미
  const C = B.counter;
  addMesh(group, new THREE.BoxGeometry(C.width, C.height, C.depth), woodDark, [0, C.height / 2, F.z], { receive: true });
  addMesh(group, new THREE.BoxGeometry(C.width + 0.2, 0.08, C.depth + 0.2), wood, [0, C.height + 0.04, F.z]);
  const ballGeo = new THREE.SphereGeometry(1, 12, 8);
  const snowMat = stdMat(COLORS.snowball);
  for (let i = 0; i < 5; i++) {
    const r = 0.13;
    addMesh(group, ballGeo, snowMat, [-0.9 + i * 0.45, C.height + 0.08 + r, F.z], { scale: [r, r, r] });
  }
  for (const p of B.snowPiles) {
    addMesh(group, ballGeo, stdMat(COLORS.snowbank), [p.x, 0, p.z], { scale: [p.r * 1.5, p.r, p.r * 1.3], receive: true });
  }

  // 조명
  const light = new THREE.PointLight(LIGHTS.stageLightColor, LIGHTS.stageLightIntensity, LIGHTS.stageLightDistance, LIGHTS.stageLightDecay);
  light.position.set(0, B.post.height - 0.6, 1.5);
  group.add(light);

  // 충돌체 (월드 좌표): 울타리, 카운터, 뒷벽
  group.updateMatrixWorld(true);
  const colliders: CircleCollider[] = [];
  const blockLine = (x0: number, z0: number, x1: number, z1: number) => {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / B.blockerSpacing));
    for (let i = 0; i <= n; i++) {
      const w = new THREE.Vector3(x0 + ((x1 - x0) * i) / n, 0, z0 + ((z1 - z0) * i) / n).applyMatrix4(group.matrixWorld);
      colliders.push({ x: w.x, z: w.z, radius: B.blockerRadius });
    }
  };
  blockLine(-F.sideX, F.z, F.sideX, F.z);
  blockLine(-F.sideX, F.z, -F.sideX, W.z);
  blockLine(F.sideX, F.z, F.sideX, W.z);
  blockLine(-W.width / 2, W.z, W.width / 2, W.z);

  const toWorld = (x: number, z: number) => new THREE.Vector3(x, 0, z).applyMatrix4(group.matrixWorld);

  return {
    object: group,
    colliders,
    targets,
    /** 던지는 자리 (월드) */
    throwSpot: toWorld(B.throwSpot.x, B.throwSpot.z),
    /** 과녁을 바라보는 방향 (캐릭터 facing, 0 = +Z) */
    facing: group.rotation.y + Math.PI,
    /** 던지는 자리 뒤에서 과녁을 보는 카메라 yaw */
    cameraYaw: group.rotation.y,
    /** 월드 → 부스 로컬 변환 */
    worldToLocal: group.matrixWorld.clone().invert(),
    localToWorld: group.matrixWorld.clone(),
    backWallZ: W.z + W.depth / 2,
  };
}

export type SnowballBooth = ReturnType<typeof createSnowballBooth>;
