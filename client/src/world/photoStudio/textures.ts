import { CANVAS_FONT, fitFont, t } from '../../i18n';
import * as THREE from 'three';
import { PHOTO_STUDIO } from '../../constants';

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** 네온 간판: 짙은 청록 바탕 + 세로 골 + 민트 네온 테두리 + 분홍 네온 글씨 */
export function neonSignTexture(): THREE.CanvasTexture {
  const S = PHOTO_STUDIO.sign;
  return canvasTexture(S.canvasWidth, S.canvasHeight, (g) => {
    const W = S.canvasWidth;
    const H = S.canvasHeight;
    g.fillStyle = '#1b3a3a';
    g.fillRect(0, 0, W, H);
    // 골진 패널
    for (let x = 0; x < W; x += 10) {
      g.fillStyle = x % 20 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
      g.fillRect(x, 0, 5, H);
    }
    // 민트 네온 테두리 (번짐 → 심지 순서로 두 번)
    for (const [blur, width, color] of [
      [28, 14, 'rgba(110,255,220,0.55)'],
      [6, 6, '#d8fff4'],
    ] as const) {
      g.shadowColor = '#5effd2';
      g.shadowBlur = blur;
      g.lineWidth = width;
      g.strokeStyle = color;
      roundRect(g, 22, 20, W - 44, H - 40, 46);
      g.stroke();
    }
    // 분홍 네온 글씨
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const title = t('sign.studioNeon');
    fitFont(g, title, W - 140, Math.round(H * 0.44));
    g.shadowColor = '#ff4fd0';
    g.shadowBlur = 30;
    g.fillStyle = '#ff9fe6';
    g.fillText(title, W / 2, H * 0.44);
    g.shadowBlur = 8;
    g.fillStyle = '#ffe6fa';
    g.fillText(title, W / 2, H * 0.44);
    // SELF STUDIO
    g.shadowBlur = 0;
    g.font = `bold ${Math.round(H * 0.1)}px sans-serif`;
    g.fillStyle = '#e8fff8';
    g.fillText(S.subtitle.split('').join(' '), W / 2, H * 0.78);
  });
}

/** 빨강/흰색 세로 줄무늬 차양 */
export function awningTexture(): THREE.CanvasTexture {
  const n = PHOTO_STUDIO.awning.stripes;
  return canvasTexture(n * 32, 64, (g) => {
    for (let i = 0; i < n; i++) {
      g.fillStyle = i % 2 === 0 ? '#d8303a' : '#fdf3ea';
      g.fillRect(i * 32, 0, 32, 64);
    }
    // 아래쪽 그늘
    const grad = g.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.12)');
    g.fillStyle = grad;
    g.fillRect(0, 0, n * 32, 64);
  });
}

/** 크림·빨강 체크 바닥 */
export function floorTexture(tiles: number): THREE.CanvasTexture {
  const C = PHOTO_STUDIO.colors;
  const cell = 32;
  const tex = canvasTexture(cell * 2, cell * 2, (g) => {
    g.fillStyle = C.floorA;
    g.fillRect(0, 0, cell * 2, cell * 2);
    g.fillStyle = C.floorB;
    g.fillRect(0, 0, cell, cell);
    g.fillRect(cell, cell, cell, cell);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(tiles / 2, tiles / 2);
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

/** 사진 기기 화면: "터치해서 촬영" */
export function kioskScreenTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 320, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 320);
    grad.addColorStop(0, PHOTO_STUDIO.colors.kioskScreenTop);
    grad.addColorStop(1, PHOTO_STUDIO.colors.kioskScreenBottom);
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 320);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '88px sans-serif';
    g.fillText('📸', 128, 120);
    g.fillStyle = '#ffffff';
    g.font = `40px ${CANVAS_FONT}`;
    g.shadowColor = 'rgba(80, 40, 90, 0.5)';
    g.shadowBlur = 6;
    g.fillText('TOUCH!', 128, 230);
    fitFont(g, t('sign.photoMachine'), 230, 26);
    g.fillText(t('sign.photoMachine'), 128, 276);
  });
}

/** 기기 위 머리 간판 */
export function kioskHeaderTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 64, (g) => {
    g.fillStyle = '#' + PHOTO_STUDIO.colors.kioskTrim.toString(16).padStart(6, '0');
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 34px sans-serif';
    g.fillText('PHOTO', 128, 34);
  });
}
