import * as THREE from 'three';
import { GLOW, LIGHT_POOL, STRING_LIGHTS } from '../constants';
import { createRng, pick } from '../utils/random';

let poolTexture: THREE.CanvasTexture | null = null;

function getPoolTexture(): THREE.CanvasTexture {
  if (poolTexture) return poolTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  poolTexture = new THREE.CanvasTexture(c);
  return poolTexture;
}

/**
 * 눈 위에 번지는 따뜻한 빛 웅덩이. 실제 조명 대신 더하기 혼합으로 그린 원이라 개수가 많아도 가볍다.
 * 반환된 메시를 원하는 위치(바닥)에 두면 된다.
 */
export function createLightPool(radius: number, strength: number): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: getPoolTexture(),
    color: new THREE.Color(LIGHT_POOL.color).multiplyScalar(strength),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: true,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.04;
  m.renderOrder = 1;
  return m;
}

/** 늘어진 전구줄 하나의 정의 (월드 또는 부모 로컬 좌표) */
export interface StringSpan {
  from: THREE.Vector3;
  to: THREE.Vector3;
  /** 길이 대비 처짐 (기본 STRING_LIGHTS.sag) */
  sag?: number;
}

/**
 * 전구줄 여러 개를 InstancedMesh 하나 + 전선(LineSegments) 하나로 만든다.
 * 전구는 1보다 밝은 색이라 불빛 번짐 후처리에서 빛난다. update(t)로 살짝 반짝인다.
 */
export function createStringLights(spans: StringSpan[], seed = 1) {
  const S = STRING_LIGHTS;
  const rng = createRng(seed);
  const points: THREE.Vector3[] = [];
  const wire: number[] = [];
  const p = new THREE.Vector3();

  for (const span of spans) {
    const len = span.from.distanceTo(span.to);
    const sag = (span.sag ?? S.sag) * len;
    const n = Math.max(2, Math.round(len / S.spacing));
    let prev: THREE.Vector3 | null = null;
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      p.lerpVectors(span.from, span.to, f);
      p.y -= 4 * sag * f * (1 - f); // 포물선 처짐
      const q = p.clone();
      if (i > 0 && i < n) points.push(q);
      if (prev) wire.push(prev.x, prev.y, prev.z, q.x, q.y, q.z);
      prev = q;
    }
  }

  const group = new THREE.Group();
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(S.bulbRadius, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }), Math.max(1, points.length));
  bulbs.count = points.length;
  const m = new THREE.Matrix4();
  const base: THREE.Color[] = [];
  const phase: number[] = [];
  points.forEach((pt, i) => {
    m.makeTranslation(pt);
    bulbs.setMatrixAt(i, m);
    const c = new THREE.Color(pick(rng, S.colors)).multiplyScalar(GLOW.bulb);
    base.push(c);
    phase.push(rng() * Math.PI * 2);
    bulbs.setColorAt(i, c);
  });
  group.add(bulbs);

  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
  group.add(new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: S.wireColor })));

  const tmp = new THREE.Color();
  return {
    object: group,
    count: points.length,
    update(t: number) {
      if (!bulbs.instanceColor) return;
      for (let i = 0; i < base.length; i++) {
        const k = 0.78 + 0.22 * Math.sin(t * S.twinkleSpeed + phase[i]);
        bulbs.setColorAt(i, tmp.copy(base[i]).multiplyScalar(k));
      }
      bulbs.instanceColor.needsUpdate = true;
    },
  };
}
