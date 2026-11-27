import * as THREE from 'three';
import { COLORS, SKY } from '../constants';
import { globalUniforms } from '../core/uniforms';
import { createRng, range } from '../utils/random';

/** 그라데이션 밤하늘 + 반짝이는 별. 카메라를 따라다니므로 항상 무한히 멀어 보인다. */
export function createSky(seed: number) {
  const group = new THREE.Group();

  // ── 하늘 돔
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(COLORS.skyTop) },
      uMid: { value: new THREE.Color(COLORS.skyMid) },
      uHorizon: { value: new THREE.Color(COLORS.skyHorizon) },
      uGlow: { value: new THREE.Color(COLORS.skyGlow) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon; uniform vec3 uGlow;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        // 지평선 바로 위 분홍·주황 노을 → 보라 → 남색 → 깊은 밤
        vec3 c = mix(uGlow, uHorizon, smoothstep(0.0, 0.07, h));
        c = mix(c, uMid, smoothstep(0.05, 0.28, h));
        c = mix(c, uTop, smoothstep(0.2, 0.85, h));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(SKY.radius, 32, 16), skyMat);
  dome.renderOrder = -2;
  dome.frustumCulled = false;
  group.add(dome);

  // ── 별
  const rng = createRng(seed);
  const n = SKY.starCount;
  const pos = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const phase = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const y = range(rng, SKY.starMinElevation, 1);
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(1 - y * y);
    pos[i * 3] = Math.cos(a) * r * SKY.starRadius;
    pos[i * 3 + 1] = y * SKY.starRadius;
    pos[i * 3 + 2] = Math.sin(a) * r * SKY.starRadius;
    size[i] = range(rng, SKY.starSizeMin, SKY.starSizeMax);
    phase[i] = rng();
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));

  const starMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: globalUniforms.uTime,
      uPixelRatio: globalUniforms.uPixelRatio,
      uColor: { value: new THREE.Color(COLORS.star) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uPixelRatio;
      attribute float aSize; attribute float aPhase;
      varying float vTwinkle;
      void main() {
        vTwinkle = 0.55 + 0.45 * sin(uTime * (1.0 + aPhase * 2.0) + aPhase * 40.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vTwinkle;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = (1.0 - smoothstep(0.1, 0.5, d)) * vTwinkle;
        gl_FragColor = vec4(uColor, a);
        #include <colorspace_fragment>
      }`,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.renderOrder = -1;
  stars.frustumCulled = false;
  group.add(stars);

  return {
    object: group,
    update(cameraPosition: THREE.Vector3) {
      group.position.copy(cameraPosition);
    },
  };
}
