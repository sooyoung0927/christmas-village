import { CANVAS_FONT } from '../i18n';
import * as THREE from 'three';
import { SNOW_TEXT } from '../constants';

/** 둥근 눈송이 텍스처 */
function flakeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(240,246,255,0.9)');
  grad.addColorStop(1, 'rgba(220,232,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

/** 글자 모양을 캔버스에 그려 픽셀을 샘플링 → 로컬 좌표 점들 */
function sampleText(text: string): { x: number; y: number }[] {
  const S = SNOW_TEXT;
  const c = document.createElement('canvas');
  c.width = S.canvasWidth;
  c.height = S.canvasHeight;
  const g = c.getContext('2d')!;
  let size = S.fontSize;
  g.font = `${size}px ${CANVAS_FONT}`;
  // 길면 글자 크기를 줄여 폭에 맞춘다
  const w = g.measureText(text).width;
  const maxW = S.canvasWidth * 0.94;
  if (w > maxW) size = Math.floor((size * maxW) / w);
  g.font = `${size}px ${CANVAS_FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  g.fillText(text, S.canvasWidth / 2, S.canvasHeight / 2 + size * 0.04);

  const data = g.getImageData(0, 0, S.canvasWidth, S.canvasHeight).data;
  const pts: { x: number; y: number }[] = [];
  const step = S.sampleStep;
  for (let py = 0; py < S.canvasHeight; py += step) {
    for (let px = 0; px < S.canvasWidth; px += step) {
      if (data[(py * S.canvasWidth + px) * 4 + 3] > 128) {
        pts.push({ x: (px / S.canvasWidth - 0.5) * S.width, y: (0.5 - py / S.canvasHeight) * S.height });
      }
    }
  }
  return pts;
}

/**
 * 촬영 배경판에 눈송이로 쓰는 글씨. 왼쪽부터 눈이 내려앉으며 글자가 완성된다.
 * object는 배경판 앞면 기준점에 붙인다 (로컬 +Z가 카메라 쪽).
 */
export class SnowText {
  readonly object = new THREE.Group();
  private points: THREE.Points | null = null;
  private targets = new Float32Array(0);
  private starts = new Float32Array(0);
  private delays = new Float32Array(0);
  private t = 0;
  private animating = false;
  private readonly material: THREE.PointsMaterial;

  constructor() {
    this.object.position.set(0, SNOW_TEXT.y, SNOW_TEXT.z);
    this.material = new THREE.PointsMaterial({
      size: SNOW_TEXT.pointSize,
      map: flakeTexture(),
      transparent: true,
      depthWrite: false,
      color: 0xffffff,
      fog: false,
    });
  }

  /** 빈 문자열이면 지운다 */
  setText(text: string): void {
    this.clear();
    const trimmed = text.trim();
    if (!trimmed) return;
    const S = SNOW_TEXT;
    const pts = sampleText(trimmed);
    const n = pts.length;
    this.targets = new Float32Array(n * 3);
    this.starts = new Float32Array(n * 3);
    this.delays = new Float32Array(n);
    const pos = new Float32Array(n * 3);
    pts.forEach((p, i) => {
      const j = (Math.random() - 0.5) * S.jitter;
      this.targets.set([p.x, p.y, j * 0.4], i * 3);
      this.starts.set([p.x + (Math.random() - 0.5) * 1.5, p.y + S.fallHeight * (0.7 + Math.random() * 0.6), j * 3], i * 3);
      this.delays[i] = ((p.x / S.width + 0.5) * S.sweepTime + Math.random() * 0.35);
      pos.set(this.starts.subarray(i * 3, i * 3 + 3), i * 3);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.object.add(this.points);
    this.t = 0;
    this.animating = true;
  }

  clear(): void {
    if (!this.points) return;
    this.object.remove(this.points);
    this.points.geometry.dispose();
    this.points = null;
    this.animating = false;
  }

  update(dt: number): void {
    if (!this.points || !this.animating) return;
    this.t += dt;
    const attr = this.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    let done = true;
    for (let i = 0; i < this.delays.length; i++) {
      const k = Math.min(1, Math.max(0, (this.t - this.delays[i]) / SNOW_TEXT.fallTime));
      if (k < 1) done = false;
      // 살랑이며 내려앉는다
      const e = 1 - (1 - k) * (1 - k) * (1 - k);
      const sway = Math.sin(k * Math.PI * 2 + i) * 0.15 * (1 - k);
      for (let a = 0; a < 3; a++) {
        const o = i * 3 + a;
        arr[o] = this.starts[o] + (this.targets[o] - this.starts[o]) * e + (a === 0 ? sway : 0);
      }
    }
    attr.needsUpdate = true;
    if (done) this.animating = false;
  }
}
