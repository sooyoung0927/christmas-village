import * as THREE from 'three';
import { CANVAS_FONT, t } from '../i18n';
import { COLORS, WISH_BOARD, WISH_PAPER } from '../constants';
import type { CircleCollider } from '../core/collision';
import { drawTextCentered } from '../utils/canvasText';
import { addMesh, stdMat } from '../utils/materials';

const CANVAS_W = 512;
const CANVAS_H = 324;

/** 판자 앞면: 나무 결 + 제목 + 핀으로 꽂은 작은 메모들 (장식) */
function boardTexture(): THREE.CanvasTexture {
  const B = WISH_BOARD;
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const g = canvas.getContext('2d')!;
  const papers = Object.values(WISH_PAPER).map((p) => p.css);
  const text = t('sign.wishBoard');

  const draw = () => {
    // 가로 판자 네 장
    const planks = 4;
    const ph = CANVAS_H / planks;
    for (let i = 0; i < planks; i++) {
      g.fillStyle = B.plank;
      g.fillRect(0, i * ph, CANVAS_W, ph);
      g.fillStyle = 'rgba(0, 0, 0, 0.08)';
      for (let k = 0; k < 3; k++) g.fillRect(0, i * ph + 12 + k * 22 + (i % 2) * 6, CANVAS_W, 2);
      g.fillStyle = B.plankDark;
      g.fillRect(0, (i + 1) * ph - 4, CANVAS_W, 4);
    }
    // 제목 띠
    g.fillStyle = 'rgba(58, 32, 18, 0.85)';
    g.fillRect(24, 14, CANVAS_W - 48, 70);
    drawTextCentered(g, text, `44px ${CANVAS_FONT}`, '#fff3dc', CANVAS_W / 2, 50, CANVAS_W - 80, 44);
    // 작은 메모 (3 × 2), 살짝 기울여서
    const cols = 3;
    for (let i = 0; i < B.notes; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = 70 + col * 150 + Math.sin(i * 2.3) * 10;
      const y = 140 + row * 92 + Math.cos(i * 1.7) * 6;
      g.save();
      g.translate(x + 50, y + 34);
      g.rotate(Math.sin(i * 1.9) * 0.12);
      g.fillStyle = 'rgba(0, 0, 0, 0.18)';
      g.fillRect(-48, -30, 100, 68);
      g.fillStyle = papers[i % papers.length];
      g.fillRect(-50, -34, 100, 68);
      g.fillStyle = 'rgba(90, 58, 34, 0.45)';
      for (let l = 0; l < 3; l++) g.fillRect(-38, -14 + l * 14, l === 2 ? 46 : 76, 4);
      g.fillStyle = '#c8202f';
      g.beginPath();
      g.arc(0, -28, 6, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  };
  draw();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  // 글꼴이 늦게 오면 그 글꼴로 다시 (booth.ts와 같은 이유)
  document.fonts?.load(`40px ${CANVAS_FONT}`, text).then(() => {
    draw();
    tex.needsUpdate = true;
  });
  return tex;
}

/**
 * 트리 앞 오른쪽 작은 소원 게시판: 두 다리 위 판자 + 눈 쌓인 윗면.
 * 누르면 소원 목록 (wish/wishFeature.ts), 로컬 +Z가 앞.
 */
export function createWishBoard() {
  const B = WISH_BOARD;
  const group = new THREE.Group();
  group.position.set(B.position.x, 0, B.position.z);
  group.rotation.y = B.facing;

  const wood = stdMat(B.wood);
  const half = B.width / 2;
  for (const sx of [-1, 1]) addMesh(group, new THREE.BoxGeometry(0.1, B.postHeight, 0.1), wood, [sx * (half - 0.08), B.postHeight / 2, -0.04]);
  // 테두리 + 앞면 그림
  addMesh(group, new THREE.BoxGeometry(B.width + 0.12, B.height + 0.12, 0.06), wood, [0, B.y, -0.02]);
  const tex = boardTexture();
  const face = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.9 });
  addMesh(group, new THREE.PlaneGeometry(B.width, B.height), face, [0, B.y, 0.015], { cast: false });
  // 윗면에 쌓인 눈
  addMesh(group, new THREE.BoxGeometry(B.width + 0.2, 0.07, 0.16), stdMat(COLORS.snowbank), [0, B.y + B.height / 2 + 0.09, -0.02], { cast: false });

  group.updateMatrixWorld(true);
  const pick = group.children.filter((o) => (o as THREE.Mesh).isMesh) as THREE.Mesh[];
  const toWorld = (x: number, z: number) => new THREE.Vector3(x, 0, z).applyMatrix4(group.matrixWorld);
  const colliders: CircleCollider[] = [-1, 1].map((sx) => {
    const p = toWorld(sx * (half - 0.08), -0.04);
    return { x: p.x, z: p.z, radius: B.colliderRadius };
  });
  const mid = toWorld(0, -0.04);
  colliders.push({ x: mid.x, z: mid.z, radius: B.colliderRadius });

  return {
    object: group,
    colliders,
    /** 누르면 목록이 열리는 메시들 */
    pick,
    /** 버튼 거리 계산용 (월드, 바닥) */
    position: new THREE.Vector3(B.position.x, 0, B.position.z),
  };
}

export type WishBoardSign = ReturnType<typeof createWishBoard>;
