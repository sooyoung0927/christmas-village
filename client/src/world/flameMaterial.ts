import * as THREE from 'three';

/**
 * 일렁이는 불꽃 셰이더.
 * - 정점: 판을 늘 카메라 쪽으로 돌리되 세로축은 곧게 (원통형 빌보드) → 위에서 봐도 불꽃이 눕지 않는다
 * - 조각: 위로 흐르는 fbm 노이즈로 물방울 모양 가장자리를 흔들고, 뜨거운 곳은 흰노랑 → 주황 → 짙은 빨강
 * 더하기 혼합이라 여러 장 겹치면 가운데가 더 밝아진다.
 */
export function createFlameMaterial(width: number, height: number, seed: number, glow: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    // 화질(후처리 유무)과 상관없이 같은 밝기로 보이게 불꽃은 톤매핑하지 않는다
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uSize: { value: new THREE.Vector2(width, height) },
      uSeed: { value: seed },
      uGlow: { value: glow },
      /** 쪽지를 태울 때 불이 확 일어나는 정도 (0 ~ 1) */
      uBoost: { value: 0 },
      // 밝은 것을 더하면 톤매핑에서 하얗게 바래므로, 채도 높은 주황·빨강 위주로
      uCore: { value: new THREE.Color(1.0, 0.62, 0.16) },
      uMid: { value: new THREE.Color(0.95, 0.3, 0.04) },
      uEdge: { value: new THREE.Color(0.45, 0.05, 0.01) },
    },
    vertexShader: /* glsl */ `
      uniform vec2 uSize;
      uniform float uBoost;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 center = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vec3 toCam = cameraPosition - center;
        toCam.y = 0.0;
        toCam = normalize(toCam + vec3(1e-4, 0.0, 0.0));
        vec3 right = vec3(toCam.z, 0.0, -toCam.x);
        float h = uSize.y * (1.0 + uBoost * 0.35);
        float w = uSize.x * (1.0 + uBoost * 0.25);
        vec3 world = center + right * position.x * w + vec3(0.0, 1.0, 0.0) * position.y * h;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uSeed; uniform float uGlow; uniform float uBoost;
      uniform vec3 uCore; uniform vec3 uMid; uniform vec3 uEdge;
      varying vec2 vUv;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      float fbm(vec2 p) {
        float v = 0.0; float a = 0.5;
        for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
        return v;
      }

      void main() {
        float y = vUv.y;
        float x = (vUv.x - 0.5) * 2.0;
        // 위로 빠르게 흐르는 노이즈 (위로 갈수록 크게 흔들림)
        vec2 q = vec2(vUv.x * 2.2 + uSeed, y * 1.8 - uTime);
        float n = fbm(q * 2.0);
        float n2 = fbm(q * 4.0 + 7.0);
        // 물방울 모양: 아래는 둥글고 넓게, 위로 갈수록 좁고 뾰족하게
        float width = mix(0.95, 0.04, pow(y, 0.75)) * smoothstep(0.0, 0.12, y + 0.03);
        float sway = (n - 0.5) * 0.7 * y;
        float d = abs(x + sway) / max(width, 1e-3);
        float shape = 1.0 - smoothstep(0.45, 1.0, d);
        // 위쪽은 노이즈로 찢겨 나가며 사라진다
        float top = 1.0 - smoothstep(0.35, 1.0, y + (n2 - 0.5) * 0.55);
        float heat = shape * top * (0.55 + 0.7 * n);
        heat *= 1.0 + uBoost * 0.25;
        vec3 col = mix(uEdge, uMid, smoothstep(0.12, 0.45, heat));
        col = mix(col, uCore, smoothstep(0.5, 0.95, heat));
        float a = smoothstep(0.06, 0.32, heat);
        // 더하기 혼합(SrcAlpha, One)이라 색에 a를 또 곱하지 않는다
        gl_FragColor = vec4(col * uGlow, a);
        #include <colorspace_fragment>
      }`,
  });
}
