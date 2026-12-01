import * as THREE from 'three';
import { GUIDE } from '../constants';

/** 꺾쇠(∧) 모양. 바닥에 눕히면 -Z 쪽을 가리킨다 */
function chevronGeometry(size: number): THREE.BufferGeometry {
  const w = size / 2;
  const h = size * 0.36;
  const t = size * 0.26;
  const s = new THREE.Shape();
  s.moveTo(0, h);
  s.lineTo(w, -h);
  s.lineTo(w - t, -h);
  s.lineTo(0, h - t * 1.6);
  s.lineTo(-(w - t), -h);
  s.lineTo(-w, -h);
  s.closePath();
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  return g;
}

/** 가로(폭)와 세로(길이) 양 끝이 부드럽게 사라지는 빛 띠 텍스처 */
function bandTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const g = c.getContext('2d')!;
  const img = g.createImageData(c.width, c.height);
  for (let y = 0; y < c.height; y++) {
    const v = y / (c.height - 1);
    const along = Math.min(1, v / 0.15, (1 - v) / 0.15);
    for (let x = 0; x < c.width; x++) {
      const u = (x / (c.width - 1)) * 2 - 1;
      const across = Math.max(0, 1 - u * u);
      const a = across * across * along;
      const i = (y * c.width + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.round(255 * a);
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}

/**
 * 바닥 유도 길: from → to 직선 위에 빛나는 꺾쇠를 늘어놓고 to 쪽으로 흘려 보낸다.
 * 더하기 혼합이라 색을 어둡게 하면 투명해진다 (양 끝을 서서히 나타나고 사라지게)
 */
export class GuidePath {
  /** 장면에 붙이는 묶음 (빛 띠 + 꺾쇠) */
  readonly object = new THREE.Group();
  private readonly chevrons: THREE.InstancedMesh;
  private readonly material: THREE.MeshBasicMaterial;
  private readonly band: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private time = 0;
  private readonly base = new THREE.Color();
  private readonly tmpColor = new THREE.Color();
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly pos = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1);
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor() {
    const P = GUIDE.path;
    this.material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.chevrons = new THREE.InstancedMesh(chevronGeometry(P.size), this.material, P.maxCount);
    this.chevrons.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.chevrons.frustumCulled = false; // 자리가 매 프레임 바뀐다
    this.chevrons.renderOrder = 3;
    this.chevrons.count = 0;
    this.base.set(P.color).multiplyScalar(P.glow);
    for (let i = 0; i < P.maxCount; i++) this.chevrons.setColorAt(i, this.base);

    const bandGeo = new THREE.PlaneGeometry(1, 1);
    bandGeo.rotateX(-Math.PI / 2); // 길이 = 로컬 Z
    this.band = new THREE.Mesh(
      bandGeo,
      new THREE.MeshBasicMaterial({
        map: bandTexture(),
        color: new THREE.Color(P.band.color).multiplyScalar(P.band.opacity),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.band.renderOrder = 2;
    this.band.visible = false;
    this.object.add(this.band, this.chevrons);
  }

  /** from(내 발밑) → to(목적지) 방향으로 꺾쇠를 다시 늘어놓는다. 거리가 너무 짧으면 숨긴다 */
  update(dt: number, from: THREE.Vector3, to: THREE.Vector3): void {
    const P = GUIDE.path;
    this.time += dt;
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const len = Math.hypot(dx, dz);
    if (len - P.startOffset < P.spacing) {
      this.hide();
      return;
    }
    const ux = dx / len;
    const uz = dz / len;
    this.q.setFromAxisAngle(this.up, Math.atan2(-ux, -uz));
    // 빛 띠: 시작점 ~ 끝점 가운데에 길이만큼 늘여 깐다
    const bandLen = len - P.startOffset;
    const mid = P.startOffset + bandLen / 2;
    this.band.position.set(from.x + ux * mid, P.y - 0.01, from.z + uz * mid);
    this.band.quaternion.copy(this.q);
    this.band.scale.set(P.band.width, 1, bandLen);
    this.band.visible = true;
    const phase = (this.time * P.speed) % P.spacing;
    let n = 0;
    for (let d = P.startOffset + phase; d < len && n < P.maxCount; d += P.spacing) {
      // 양 끝 fade 거리 안에서는 서서히
      const k = Math.min(1, (d - P.startOffset) / P.fade, (len - d) / P.fade);
      this.pos.set(from.x + ux * d, P.y, from.z + uz * d);
      this.m.compose(this.pos, this.q, this.one);
      this.chevrons.setMatrixAt(n, this.m);
      this.chevrons.setColorAt(n, this.tmpColor.copy(this.base).multiplyScalar(Math.max(0, k)));
      n++;
    }
    this.chevrons.count = n;
    this.chevrons.instanceMatrix.needsUpdate = true;
    if (this.chevrons.instanceColor) this.chevrons.instanceColor.needsUpdate = true;
  }

  hide(): void {
    this.chevrons.count = 0;
    this.band.visible = false;
  }

  dispose(): void {
    this.object.removeFromParent();
    this.chevrons.geometry.dispose();
    this.material.dispose();
    this.chevrons.dispose();
    this.band.geometry.dispose();
    this.band.material.map?.dispose();
    this.band.material.dispose();
  }
}
