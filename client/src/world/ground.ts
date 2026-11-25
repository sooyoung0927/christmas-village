import * as THREE from 'three';
import { COLORS, SNOWBANKS, WORLD } from '../constants';
import { stdMat } from '../utils/materials';
import { createRng, range } from '../utils/random';

/** 눈 덮인 바닥 + 광장 + 걸을 수 있는 경계를 표시하는 눈더미. */
export function createGround(seed: number) {
  const group = new THREE.Group();

  const ground = new THREE.Mesh(new THREE.CircleGeometry(WORLD.groundRadius, 64), stdMat(COLORS.ground, { roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const plaza = new THREE.Mesh(new THREE.CircleGeometry(WORLD.plazaRadius, 48), stdMat(COLORS.plaza, { roughness: 1 }));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.y = 0.01;
  plaza.receiveShadow = true;
  group.add(plaza);

  // 경계 눈더미 (하나의 InstancedMesh)
  const rng = createRng(seed);
  const bankGeo = new THREE.DodecahedronGeometry(1, 0);
  const banks = new THREE.InstancedMesh(bankGeo, stdMat(COLORS.snowbank, { flat: true, roughness: 1 }), SNOWBANKS.count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (let i = 0; i < SNOWBANKS.count; i++) {
    const a = (i / SNOWBANKS.count) * Math.PI * 2 + range(rng, -0.04, 0.04);
    const r = SNOWBANKS.ringRadius + range(rng, -SNOWBANKS.ringJitter, SNOWBANKS.ringJitter);
    const s = range(rng, SNOWBANKS.sizeMin, SNOWBANKS.sizeMax);
    q.setFromEuler(e.set(0, rng() * Math.PI, 0));
    m.compose(new THREE.Vector3(Math.cos(a) * r, -s * 0.25, Math.sin(a) * r), q, new THREE.Vector3(s * 1.4, s * 0.6, s));
    banks.setMatrixAt(i, m);
  }
  banks.receiveShadow = true;
  group.add(banks);

  return {
    object: group,
    /** 클릭 이동 레이캐스트 대상 */
    raycastTargets: [ground, plaza] as THREE.Object3D[],
  };
}
