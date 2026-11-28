import * as THREE from 'three';
import { LIGHTS } from '../constants';

/** 하늘빛(반구광) + 달빛(그림자). 달빛 그림자 범위는 플레이어를 따라다닌다. */
export function createLights() {
  const group = new THREE.Group();

  const hemi = new THREE.HemisphereLight(LIGHTS.hemiSky, LIGHTS.hemiGround, LIGHTS.hemiIntensity);
  group.add(hemi);

  const moon = new THREE.DirectionalLight(LIGHTS.moonColor, LIGHTS.moonIntensity);
  moon.castShadow = true;
  moon.shadow.mapSize.set(LIGHTS.shadowMapSize, LIGHTS.shadowMapSize);
  moon.shadow.bias = LIGHTS.shadowBias;
  moon.shadow.radius = LIGHTS.shadowRadius;
  const cam = moon.shadow.camera;
  cam.left = cam.bottom = -LIGHTS.shadowExtent;
  cam.right = cam.top = LIGHTS.shadowExtent;
  cam.near = 1;
  cam.far = 150;
  group.add(moon);
  group.add(moon.target);

  const [ox, oy, oz] = LIGHTS.moonOffset;
  const offset = new THREE.Vector3(ox, oy, oz);

  // 그림자 범위가 플레이어를 따라 조금씩(텍셀보다 작게) 움직이면 그림자 가장자리 계단이 매 프레임 꿈틀거린다.
  // 달빛에서 본 평면(라이트 공간)에서 그림자 텍셀 한 칸 단위로만 움직이게 맞춘다.
  const toLight = new THREE.Matrix4().lookAt(offset, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
  const fromLight = toLight.clone();
  toLight.invert();
  const texel = (LIGHTS.shadowExtent * 2) / LIGHTS.shadowMapSize;
  const p = new THREE.Vector3();

  return {
    object: group,
    follow(focus: THREE.Vector3) {
      p.set(focus.x, 0, focus.z).applyMatrix4(toLight);
      p.x = Math.round(p.x / texel) * texel;
      p.y = Math.round(p.y / texel) * texel;
      p.applyMatrix4(fromLight);
      moon.target.position.copy(p);
      moon.position.copy(p).add(offset);
    },
  };
}
