import { CANVAS_FONT, t } from '../i18n';
import * as THREE from 'three';
import { GLOW, LIGHT_POOL, VENDING } from '../constants';
import type { CircleCollider } from '../core/collision';
import { addMesh, stdMat } from '../utils/materials';
import { createLightPool } from './lightFx';

const V = VENDING;

function signTexture(): THREE.CanvasTexture {
  const S = V.sign;
  const c = document.createElement('canvas');
  c.width = S.canvasWidth;
  c.height = S.canvasHeight;
  const g = c.getContext('2d')!;
  const draw = () => {
    g.fillStyle = '#fff6e2';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#c8202f';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = 46;
    g.font = `${size}px ${CANVAS_FONT}`;
    while (size > 14 && g.measureText(t('sign.vending')).width > c.width - 30) {
      size -= 2;
      g.font = `${size}px ${CANVAS_FONT}`;
    }
    g.fillText(t('sign.vending'), c.width / 2, c.height / 2 + 2);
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

/**
 * 따뜻한 음료 자판기: 빨간 몸통 + 불 켜진 진열창(음료 4칸) + 간판 + 버튼 + 컵 나오는 곳.
 * 로컬 +z가 앞면(광장 가운데 쪽).
 */
export function createVendingMachine() {
  const B = V.body;
  const x = Math.cos(V.angle) * V.radius;
  const z = Math.sin(V.angle) * V.radius;
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = Math.atan2(-x, -z);
  const front = B.depth / 2;

  // 몸통 + 지붕 눈
  const body = addMesh(group, new THREE.BoxGeometry(B.width, B.height, B.depth), stdMat(B.color, { roughness: 0.5 }), [0, B.height / 2, 0], { receive: true });
  addMesh(group, new THREE.BoxGeometry(B.width + 0.06, 0.08, B.depth + 0.06), stdMat(0xf4f7ff, { roughness: 1 }), [0, B.height + 0.04, 0], { cast: false });

  // 진열창: 은은하게 빛나는 판 + 음료 4개 (컵·캔 모양)
  const Wn = V.window;
  addMesh(group, new THREE.BoxGeometry(Wn.width + 0.08, Wn.height + 0.08, 0.04), stdMat(B.trim, { roughness: 0.4 }), [0, Wn.y, front + 0.01], { cast: false });
  addMesh(group, new THREE.PlaneGeometry(Wn.width, Wn.height), new THREE.MeshBasicMaterial({ color: new THREE.Color(Wn.glow).multiplyScalar(0.9) }), [0, Wn.y, front + 0.035], { cast: false });
  const shelfY = [Wn.y + Wn.height * 0.18, Wn.y - Wn.height * 0.26];
  V.drinks.forEach((d, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const px = (col - 0.5) * Wn.width * 0.48;
    const py = shelfY[row];
    const can = addMesh(group, new THREE.CylinderGeometry(0.075, 0.075, 0.24, 12), stdMat(new THREE.Color(d.color).getHex(), { roughness: 0.35, metalness: 0.2 }), [px, py, front + 0.09], { cast: false });
    addMesh(can, new THREE.CylinderGeometry(0.077, 0.077, 0.06, 12), stdMat(0xf3efe6), [0, 0.05, 0], { cast: false });
    // 가격표 대신 작은 빨간 버튼
    addMesh(group, new THREE.BoxGeometry(0.1, 0.05, 0.03), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6b6b).multiplyScalar(GLOW.lantern * 0.6) }), [px, py - 0.18, front + 0.05], { cast: false });
  });

  // 간판 (빛남)
  const S = V.sign;
  addMesh(group, new THREE.PlaneGeometry(S.width, S.height), new THREE.MeshBasicMaterial({ map: signTexture(), color: new THREE.Color(1, 1, 1).multiplyScalar(1.3) }), [0, S.y, front + 0.012], { cast: false });

  // 동전 넣는 곳 + 컵 나오는 곳
  addMesh(group, new THREE.BoxGeometry(0.16, 0.22, 0.03), stdMat(0x2a2a30, { roughness: 0.4, metalness: 0.4 }), [Wn.width * 0.36, 0.82, front + 0.015], { cast: false });
  const Sl = V.slot;
  addMesh(group, new THREE.BoxGeometry(Sl.width + 0.08, Sl.height + 0.08, 0.03), stdMat(B.trim), [0, Sl.y, front + 0.01], { cast: false });
  addMesh(group, new THREE.BoxGeometry(Sl.width, Sl.height, 0.04), stdMat(0x18151c, { roughness: 0.9 }), [0, Sl.y, front + 0.015], { cast: false });

  // 뽑은 컵이 나오는 자리 (연출 중에만 보인다)
  const cup = new THREE.Group();
  addMesh(cup, new THREE.CylinderGeometry(0.06, 0.045, 0.13, 10), stdMat(0xfdf8ef, { roughness: 0.7 }), [0, 0.065, 0], { cast: false });
  addMesh(cup, new THREE.CylinderGeometry(0.058, 0.05, 0.04, 10), stdMat(0xc8202f), [0, 0.06, 0], { cast: false });
  cup.position.set(0, Sl.y - Sl.height / 2 + 0.02, front + 0.06);
  cup.visible = false;
  group.add(cup);

  // 발밑 빛 웅덩이 (진열창 불빛)
  const pool = createLightPool(LIGHT_POOL.lampRadius * 0.45, LIGHT_POOL.lampStrength * 0.8);
  pool.position.z = front + 0.9; // 높이(y)는 createLightPool 값 그대로 (0이면 땅과 겹쳐 지직거린다)
  group.add(pool);

  group.updateMatrixWorld(true);
  const toWorld = (lx: number, lz: number) => new THREE.Vector3(lx, 0, lz).applyMatrix4(group.matrixWorld);
  const colliders: CircleCollider[] = [{ x, z, radius: V.colliderRadius }];

  return {
    object: group,
    colliders,
    /** 카메라가 뒤로 숨지 않게 당겨 주는 몸통 */
    occluder: body,
    /** 버튼 기준점 (앞면 가운데 바닥) */
    frontCenter: toWorld(0, front),
    /** 뽑을 때 서는 곳들 (가운데부터, 여럿이면 옆자리로) */
    standSpots: V.standSlots.map((sx) => toWorld(sx, front + V.standOut)),
    /** 서서 자판기를 바라보는 방향 */
    facingMachine: group.rotation.y + Math.PI,
    /** 컵이 나오는 연출 (true = 컵 보임) */
    showCup(on: boolean): void {
      cup.visible = on;
    },
  };
}

export type VendingMachine = ReturnType<typeof createVendingMachine>;
