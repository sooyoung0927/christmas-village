import * as THREE from 'three';
import { LADDER } from '../constants';
import { stdMat } from '../utils/materials';

/**
 * base → top 으로 트리에 기대 선 나무 사다리.
 * outward = 트리 중심에서 바깥쪽 수평 방향. 가로대는 트리 둘레(접선) 방향으로 놓인다.
 * 그룹 원점 = base, 로컬 +Y = 사다리 방향 (scale.y로 자라나는 연출 가능)
 */
export function createLadder(base: THREE.Vector3, top: THREE.Vector3, outward: THREE.Vector3) {
  const dir = top.clone().sub(base);
  const length = dir.length();
  dir.normalize();
  const side = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), outward).normalize();
  const normal = new THREE.Vector3().crossVectors(side, dir).normalize();

  const group = new THREE.Group();
  group.position.copy(base);
  group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, dir, normal));

  const mat = stdMat(LADDER.color);
  const railGeo = new THREE.CylinderGeometry(LADDER.railRadius, LADDER.railRadius, length, 6);
  railGeo.translate(0, length / 2, 0);
  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(railGeo, mat);
    rail.position.x = (s * LADDER.railSpacing) / 2;
    rail.castShadow = true;
    group.add(rail);
  }
  const rungGeo = new THREE.CylinderGeometry(LADDER.rungRadius, LADDER.rungRadius, LADDER.railSpacing, 6);
  rungGeo.rotateZ(Math.PI / 2);
  for (let y = LADDER.rungSpacing; y < length; y += LADDER.rungSpacing) {
    const rung = new THREE.Mesh(rungGeo, mat);
    rung.position.y = y;
    rung.castShadow = true;
    group.add(rung);
  }

  return {
    object: group,
    length,
    dispose() {
      railGeo.dispose();
      rungGeo.dispose();
    },
  };
}
