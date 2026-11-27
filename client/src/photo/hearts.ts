import * as THREE from 'three';
import { HEART_FX } from '../constants';

function heartTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ff5f8a';
  g.strokeStyle = '#fff';
  g.lineWidth = 4;
  // 하트: 원 두 개 + 아래 꼭짓점
  g.beginPath();
  g.moveTo(32, 56);
  g.bezierCurveTo(6, 38, 4, 14, 20, 10);
  g.bezierCurveTo(28, 8, 32, 16, 32, 20);
  g.bezierCurveTo(32, 16, 36, 8, 44, 10);
  g.bezierCurveTo(60, 14, 58, 38, 32, 56);
  g.closePath();
  g.fill();
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 하트 포즈 때 머리 위로 몽글몽글 떠오르는 하트들 */
export class Hearts {
  readonly object = new THREE.Group();
  private readonly sprites: THREE.Sprite[] = [];
  private t = 0;

  constructor() {
    const mat = new THREE.SpriteMaterial({ map: heartTexture(), transparent: true, depthWrite: false });
    for (let i = 0; i < HEART_FX.count; i++) {
      const s = new THREE.Sprite(mat);
      s.scale.setScalar(HEART_FX.size * (i === 1 ? 1.25 : 0.85));
      this.sprites.push(s);
      this.object.add(s);
    }
    this.object.visible = false;
  }

  /** 눈사람 머리 꼭대기 높이에 맞춰 보이기/숨기기 */
  show(on: boolean, headTop = 0): void {
    this.object.visible = on;
    this.object.position.y = headTop + HEART_FX.above;
    this.t = 0;
  }

  update(dt: number): void {
    if (!this.object.visible) return;
    this.t += dt;
    const H = HEART_FX;
    this.sprites.forEach((s, i) => {
      const k = i - (H.count - 1) / 2;
      const ph = this.t * H.bobSpeed + i * 1.7;
      s.position.set(k * H.spread, Math.abs(k) === 0 ? H.rise : Math.sin(ph) * 0.08, 0);
      s.position.y += Math.sin(ph) * 0.06;
    });
  }
}
