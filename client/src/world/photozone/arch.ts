import * as THREE from 'three';
import { COLORS, PHOTO_ZONE } from '../../constants';
import { addMesh, stdMat } from '../../utils/materials';

const SIGN_TEXT = 'Merry Christmas';
const SIGN_FONT_FAMILY = "'Jua', 'Comic Sans MS', sans-serif";
const SIGN_CANVAS = { width: 1024, height: 256, border: 14, radius: 40, fontSize: 132 };

function hex(c: number): string {
  return `#${c.toString(16).padStart(6, '0')}`;
}

function drawSign(ctx: CanvasRenderingContext2D): void {
  const { width: w, height: h, border: b, radius: r, fontSize } = SIGN_CANVAS;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = hex(COLORS.signRed);
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = hex(COLORS.signGold);
  ctx.lineWidth = b;
  ctx.beginPath();
  ctx.roundRect(b, b, w - b * 2, h - b * 2, r);
  ctx.stroke();

  ctx.font = `${fontSize}px ${SIGN_FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillText(SIGN_TEXT, w / 2 + 5, h / 2 + 9);
  ctx.fillStyle = '#fff6e6';
  ctx.fillText(SIGN_TEXT, w / 2, h / 2 + 4);
}

function createSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = SIGN_CANVAS.width;
  canvas.height = SIGN_CANVAS.height;
  const ctx = canvas.getContext('2d')!;
  drawSign(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  // 웹폰트 로드 후 다시 그림
  document.fonts?.load(`${SIGN_CANVAS.fontSize}px Jua`).then(() => {
    drawSign(ctx);
    tex.needsUpdate = true;
  });
  return tex;
}

/** 줄무늬 기둥 + 초록 아치 + 전구 + Merry Christmas 간판. 그룹 원점 = 아치 바닥 중심. */
export function createArch() {
  const A = PHOTO_ZONE.arch;
  const g = new THREE.Group();
  const poleHeight = A.stripeHeight * A.stripeCount;
  const stripeGeo = new THREE.CylinderGeometry(A.poleRadius, A.poleRadius, A.stripeHeight, 14);
  const red = stdMat(COLORS.poleRed);
  const white = stdMat(COLORS.poleWhite);

  for (const side of [-1, 1]) {
    for (let i = 0; i < A.stripeCount; i++) {
      addMesh(g, stripeGeo, i % 2 === 0 ? red : white, [side * A.halfWidth, A.stripeHeight * (i + 0.5), 0]);
    }
    addMesh(g, new THREE.SphereGeometry(A.poleRadius * 1.15, 12, 10), white, [side * A.halfWidth, poleHeight, 0]);
  }

  // 반원 아치 (세로로 납작하게)
  const arc = addMesh(g, new THREE.TorusGeometry(A.halfWidth, A.tubeRadius, 8, 40, Math.PI), stdMat(COLORS.archGreen, { flat: true }), [0, poleHeight, 0]);
  arc.scale.set(1, A.arcScaleY, 1);

  // 전구
  const bulbGeo = new THREE.SphereGeometry(A.bulbRadius, 10, 8);
  for (let k = 1; k < A.bulbCount; k++) {
    const a = (Math.PI * k) / A.bulbCount;
    const color = COLORS.archBulbs[k % COLORS.archBulbs.length];
    addMesh(g, bulbGeo, stdMat(color, { emissive: color, emissiveIntensity: 1.2 }), [Math.cos(a) * A.halfWidth, poleHeight + Math.sin(a) * A.halfWidth * A.arcScaleY + A.tubeRadius * 0.8, 0.05], { cast: false });
  }

  // 간판 (앞면만 텍스처)
  const signRed = stdMat(COLORS.signRed);
  const signFront = new THREE.MeshStandardMaterial({ map: createSignTexture(), roughness: 0.7 });
  const signY = poleHeight + A.halfWidth * A.arcScaleY - A.signHeight * 0.15;
  addMesh(g, new THREE.BoxGeometry(A.signWidth, A.signHeight, A.signDepth), [signRed, signRed, signRed, signRed, signFront, signRed], [0, signY, A.tubeRadius + A.signDepth / 2]);

  return { object: g, poleHeight };
}
