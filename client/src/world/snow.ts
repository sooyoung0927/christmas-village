import * as THREE from 'three';
import { COLORS, SNOW } from '../constants';
import { globalUniforms } from '../core/uniforms';
import { createRng, range } from '../utils/random';

/**
 * 내리는 눈. 위치 계산을 전부 GPU에서 하므로 CPU 비용이 거의 없다.
 * 플레이어 주변 상자 안에서 순환(wrap)한다.
 */
export function createSnow(seed: number) {
  const rng = createRng(seed);
  const [bx, by, bz] = SNOW.box;
  const n = SNOW.count;

  const pos = new Float32Array(n * 3);
  const speed = new Float32Array(n);
  const phase = new Float32Array(n);
  const size = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = rng() * bx;
    pos[i * 3 + 1] = rng() * by;
    pos[i * 3 + 2] = rng() * bz;
    speed[i] = range(rng, SNOW.speedMin, SNOW.speedMax);
    phase[i] = rng() * Math.PI * 2;
    size[i] = range(rng, SNOW.sizeMin, SNOW.sizeMax);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));

  const center = new THREE.Vector3();
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: globalUniforms.uTime,
      uPixelRatio: globalUniforms.uPixelRatio,
      uCenter: { value: center },
      uBox: { value: new THREE.Vector3(bx, by, bz) },
      uSizeScale: { value: SNOW.sizeScale },
      uSway: { value: SNOW.sway },
      uColor: { value: new THREE.Color(COLORS.snowflake) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uPixelRatio; uniform float uSizeScale; uniform float uSway;
      uniform vec3 uCenter; uniform vec3 uBox;
      attribute float aSpeed; attribute float aPhase; attribute float aSize;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - uTime * aSpeed, uBox.y);
        p.x += sin(uTime * 0.7 + aPhase) * uSway;
        p.z += cos(uTime * 0.5 + aPhase * 1.7) * uSway;

        vec2 origin = uCenter.xz - uBox.xz * 0.5;
        vec3 w;
        w.x = origin.x + mod(p.x - origin.x, uBox.x);
        w.z = origin.y + mod(p.z - origin.y, uBox.z);
        w.y = p.y - 0.5;

        vec2 rel = (w.xz - uCenter.xz) / (uBox.xz * 0.5);
        vAlpha = (1.0 - smoothstep(0.75, 1.0, length(rel))) * smoothstep(-0.5, 1.0, w.y);

        vec4 mv = viewMatrix * vec4(w, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = min(aSize * uSizeScale * uPixelRatio / max(-mv.z, 0.1), 28.0 * uPixelRatio);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = (1.0 - smoothstep(0.15, 0.5, d)) * vAlpha;
        if (a < 0.01) discard;
        gl_FragColor = vec4(uColor, a * 0.9);
        #include <colorspace_fragment>
      }`,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  return {
    object: points,
    update(focus: THREE.Vector3) {
      center.copy(focus);
    },
    /** 화질 설정에서 호출: 0~1 비율만큼만 그린다 */
    setDensity(fraction: number) {
      geo.setDrawRange(0, Math.floor(n * THREE.MathUtils.clamp(fraction, 0, 1)));
    },
  };
}
