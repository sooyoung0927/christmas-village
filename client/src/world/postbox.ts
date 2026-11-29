import { fitFont, t } from '../i18n';
import * as THREE from 'three';
import { COLORS, GLOW, POSTBOX } from '../constants';
import type { CircleCollider } from '../core/collision';
import { addMesh, stdMat } from '../utils/materials';

function boardTitleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const g = c.getContext('2d')!;
  g.fillStyle = '#4a2c1a';
  g.fillRect(0, 0, 512, 96);
  g.fillStyle = '#fff3dc';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const text = t('sign.postbox');
  fitFont(g, text, 480, 52);
  g.fillText(text, 256, 52);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 빨간 우체통 + 봉투가 꽂힌 나무 게시판. 로컬 +Z가 광장 중앙을 본다.
 * 우체통을 누르면 편지 쓰기, 게시판을 누르면 내 편지함.
 */
export function createPostbox() {
  const P = POSTBOX;
  const group = new THREE.Group();
  group.position.set(P.position.x, 0, P.position.z);
  group.rotation.y = Math.atan2(-P.position.x, -P.position.z);

  // ── 우체통 (원통 + 둥근 지붕 + 투입구)
  const B = P.box;
  const red = stdMat(B.color, { roughness: 0.45, metalness: 0.1 });
  const box = new THREE.Group();
  addMesh(box, new THREE.CylinderGeometry(B.radius * 1.15, B.radius * 1.2, 0.12, 20), stdMat(B.capColor), [0, 0.06, 0]);
  addMesh(box, new THREE.CylinderGeometry(B.radius, B.radius, B.height, 20), red, [0, 0.12 + B.height / 2, 0]);
  const dome = new THREE.SphereGeometry(B.radius * 1.08, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  addMesh(box, dome, stdMat(B.capColor, { roughness: 0.4 }), [0, 0.12 + B.height, 0]);
  addMesh(box, new THREE.BoxGeometry(B.radius * 1.1, 0.06, 0.08), stdMat(0x1a1a1a), [0, 0.12 + B.height * 0.78, B.radius - 0.01], { cast: false });
  // 금색 띠 + 위에 쌓인 눈
  addMesh(box, new THREE.TorusGeometry(B.radius + 0.005, 0.025, 6, 24), stdMat(COLORS.gold, { metalness: 0.5, roughness: 0.4 }), [0, 0.12 + B.height * 0.55, 0], { rotation: [Math.PI / 2, 0, 0], cast: false });
  addMesh(box, new THREE.SphereGeometry(B.radius * 0.9, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), stdMat(COLORS.snowbank), [0, 0.12 + B.height + 0.12, 0], { scale: [1, 0.45, 1], cast: false });
  group.add(box);
  const boxPick = box.children.filter((o) => (o as THREE.Mesh).isMesh) as THREE.Mesh[];

  // ── 나무 게시판 (지붕 달린 두 기둥 + 코르크판 + 꽂힌 봉투들)
  const Bd = P.board;
  const wood = stdMat(Bd.wood);
  const board = new THREE.Group();
  board.position.x = Bd.x;
  for (const sx of [-1, 1]) addMesh(board, new THREE.BoxGeometry(0.12, Bd.postHeight, 0.12), wood, [(sx * (Bd.width + 0.15)) / 2, Bd.postHeight / 2, 0]);
  addMesh(board, new THREE.BoxGeometry(Bd.width + 0.2, Bd.height + 0.2, 0.08), wood, [0, Bd.y, 0]);
  const cork = addMesh(board, new THREE.BoxGeometry(Bd.width, Bd.height, 0.1), stdMat(Bd.cork, { roughness: 1 }), [0, Bd.y, 0.01]);
  // 작은 지붕 + 눈
  const roof = addMesh(board, new THREE.BoxGeometry(Bd.width + 0.6, 0.1, 0.7), stdMat(0x5a2e24), [0, Bd.postHeight + 0.02, 0.05]);
  roof.rotation.x = 0.25;
  addMesh(board, new THREE.BoxGeometry(Bd.width + 0.62, 0.08, 0.72), stdMat(COLORS.snowbank), [0, Bd.postHeight + 0.1, 0.03], { rotation: [0.25, 0, 0], cast: false });
  // 제목 판
  const titleTex = boardTitleTexture();
  addMesh(
    board,
    new THREE.BoxGeometry(Bd.width * 0.8, 0.32, 0.05),
    [wood, wood, wood, wood, new THREE.MeshStandardMaterial({ map: titleTex, emissiveMap: titleTex, emissive: 0xffffff, emissiveIntensity: 0.4 }), wood],
    [0, Bd.y + Bd.height / 2 + 0.3, 0.04],
    { cast: false },
  );
  // 꽂힌 봉투들 (장식) + 빨간 핀
  const envColors = [0xfff3dc, 0xffd9d9, 0xdcecff, 0xfff0c4];
  const pin = stdMat(0xc8202f);
  for (let i = 0; i < 9; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = -Bd.width / 2 + 0.45 + col * ((Bd.width - 0.9) / 2) + Math.sin(i * 3.1) * 0.08;
    const y = Bd.y + Bd.height / 2 - 0.35 - row * 0.45;
    const env = addMesh(board, new THREE.PlaneGeometry(0.46, 0.3), stdMat(envColors[i % envColors.length], { roughness: 0.9 }), [x, y, 0.07], { cast: false });
    env.rotation.z = Math.sin(i * 1.7) * 0.15;
    addMesh(board, new THREE.SphereGeometry(0.03, 6, 4), pin, [x, y + 0.11, 0.08], { cast: false });
  }
  // 게시판을 비추는 작은 등
  addMesh(board, new THREE.BoxGeometry(0.14, 0.18, 0.14), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc067).multiplyScalar(GLOW.lantern) }), [Bd.width / 2 + 0.08, Bd.postHeight - 0.25, 0.16], { cast: false });
  group.add(board);
  const boardPick = board.children.filter((o) => (o as THREE.Mesh).isMesh) as THREE.Mesh[];

  group.updateMatrixWorld(true);
  const toWorld = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(group.matrixWorld);
  const boxW = toWorld(0, 0, 0);
  // 지도 도착 자리: 정면이 아니라 비스듬히 옆에서 (등 뒤 카메라가 광장 가운데 트리 속으로 들어가지 않게)
  const arrivalLocal = new THREE.Vector3(Bd.x / 2 + 2.6, 0, 2.4);
  const arrival = arrivalLocal.clone().applyMatrix4(group.matrixWorld);
  const arrivalFacing = group.rotation.y + Math.atan2(Bd.x / 2 - arrivalLocal.x, 0 - arrivalLocal.z);
  const boardW = toWorld(Bd.x, 0, 0);
  const colliders: CircleCollider[] = [
    { x: boxW.x, z: boxW.z, radius: P.colliderRadius },
    { x: toWorld(Bd.x - Bd.width / 2, 0, 0).x, z: toWorld(Bd.x - Bd.width / 2, 0, 0).z, radius: 0.35 },
    { x: toWorld(Bd.x + Bd.width / 2, 0, 0).x, z: toWorld(Bd.x + Bd.width / 2, 0, 0).z, radius: 0.35 },
    { x: boardW.x, z: boardW.z, radius: 0.5 },
  ];

  return {
    object: group,
    colliders,
    boxPick,
    boardPick: [...boardPick, cork],
    /** 우체통·게시판 위치 (월드, 버튼 거리 계산용) */
    boxPosition: boxW,
    boardPosition: boardW,
    /** 편지가 들어가는 투입구 (월드) */
    slot: toWorld(0, 0.12 + B.height * 0.78, B.radius + 0.05),
    /** 지도로 올 때 서는 자리와 방향 (우체통·게시판 앞) */
    arrival: { x: arrival.x, z: arrival.z, facing: arrivalFacing },
  };
}

export type Postbox = ReturnType<typeof createPostbox>;
