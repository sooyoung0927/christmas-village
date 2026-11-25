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
  const cam = moon.shadow.camera;
  cam.left = cam.bottom = -LIGHTS.shadowExtent;
  cam.right = cam.top = LIGHTS.shadowExtent;
  cam.near = 1;
  cam.far = 150;
  group.add(moon);
  group.add(moon.target);

  const [ox, oy, oz] = LIGHTS.moonOffset;

  return {
    object: group,
    follow(focus: THREE.Vector3) {
      moon.target.position.set(focus.x, 0, focus.z);
      moon.position.set(focus.x + ox, oy, focus.z + oz);
    },
  };
}
