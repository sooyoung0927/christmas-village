import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { COLORS, MOUNTAINS } from '../constants';
import { paintGeometry } from '../utils/materials';
import { createRng, range } from '../utils/random';

interface RingConfig {
  count: number;
  radius: number;
  radiusJitter: number;
  heightMin: number;
  heightMax: number;
  baseMin: number;
  baseMax: number;
}

/** 먼 산 두 겹. 원뿔 + 눈 덮인 봉우리를 한 지오메트리로 병합해 draw call 1번. */
export function createMountains(seed: number): THREE.Mesh {
  const rng = createRng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const seg = MOUNTAINS.radialSegments;

  const addRing = (cfg: RingConfig, color: number) => {
    for (let i = 0; i < cfg.count; i++) {
      const a = (i / cfg.count) * Math.PI * 2 + range(rng, -0.12, 0.12);
      const r = cfg.radius + range(rng, -cfg.radiusJitter, cfg.radiusJitter);
      const h = range(rng, cfg.heightMin, cfg.heightMax);
      const base = range(rng, cfg.baseMin, cfg.baseMax);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const rotY = rng() * Math.PI;

      const body = new THREE.ConeGeometry(base, h, seg, 1);
      body.rotateY(rotY);
      body.translate(x, h / 2, z);
      parts.push(paintGeometry(body, color));

      const capH = h * MOUNTAINS.snowCapRatio;
      const cap = new THREE.ConeGeometry(base * MOUNTAINS.snowCapRatio * 1.04, capH, seg, 1);
      cap.rotateY(rotY);
      cap.translate(x, h - capH / 2 + 0.05, z);
      parts.push(paintGeometry(cap, COLORS.mountainSnow));
    }
  };

  addRing(MOUNTAINS.far, COLORS.mountainFar);
  addRing(MOUNTAINS.near, COLORS.mountainNear);

  const mesh = new THREE.Mesh(
    mergeGeometries(parts),
    new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }),
  );
  return mesh;
}
