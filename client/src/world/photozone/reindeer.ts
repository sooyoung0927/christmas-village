import * as THREE from 'three';
import { COLORS } from '../../constants';
import { addMesh, stdMat } from '../../utils/materials';

// 루돌프 모델 비율 (모델 내부 형태 정의, 키 약 4.8m)
const R = {
  bodyY: 2.0,
  legLen: 1.5,
  legX: 0.42,
  legZ: 0.7,
  headY: 3.55,
  headZ: 1.25,
  noseGlowMin: 0.6,
  noseGlowMax: 1.6,
  noseGlowSpeed: 3,
  nodSpeed: 1.4,
  nodAmount: 0.08,
};

function createAntler(side: number, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const branch = (len: number) => {
    const geo = new THREE.CylinderGeometry(0.04, 0.06, len, 6);
    geo.translate(0, len / 2, 0);
    return geo;
  };
  addMesh(g, branch(0.95), mat);
  addMesh(g, branch(0.45), mat, [0, 0.4, 0], { rotation: [0, 0, side * 0.9] });
  addMesh(g, branch(0.4), mat, [0, 0.7, 0], { rotation: [0, 0, -side * 0.8] });
  addMesh(g, branch(0.35), mat, [0, 0.95, 0], { rotation: [0, 0, side * 0.5] });
  g.rotation.z = -side * 0.45;
  return g;
}

/** 빨간 코 루돌프. +Z 방향을 바라본다. */
export function createReindeer() {
  const g = new THREE.Group();
  const brown = stdMat(COLORS.deerBrown);
  const dark = stdMat(COLORS.deerDark);
  const cream = stdMat(COLORS.deerCream);
  const black = stdMat(COLORS.black, { roughness: 0.5 });

  // 다리
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addMesh(g, new THREE.CylinderGeometry(0.12, 0.1, R.legLen, 8), dark, [sx * R.legX, R.legLen / 2, sz * R.legZ]);
      addMesh(g, new THREE.CylinderGeometry(0.14, 0.15, 0.16, 8), black, [sx * R.legX, 0.08, sz * R.legZ]);
    }
  }

  // 몸통
  addMesh(g, new THREE.SphereGeometry(1, 20, 16), brown, [0, R.bodyY, 0], { scale: [0.8, 0.75, 1.25] });
  addMesh(g, new THREE.SphereGeometry(0.6, 16, 12), cream, [0, 2.0, 1.0], { scale: [1, 1.1, 0.6] });
  addMesh(g, new THREE.SphereGeometry(0.16, 10, 8), cream, [0, 2.35, -1.22]);

  // 목
  addMesh(g, new THREE.CylinderGeometry(0.3, 0.4, 0.9, 12), brown, [0, 3.0, 1.0], { rotation: [0.35, 0, 0] });
  addMesh(g, new THREE.TorusGeometry(0.4, 0.13, 8, 20), stdMat(COLORS.scarfGreen), [0, 2.95, 1.0], { rotation: [Math.PI / 2 + 0.35, 0, 0] });
  addMesh(g, new THREE.SphereGeometry(0.13, 10, 8), stdMat(COLORS.gold, { metalness: 0.5, roughness: 0.4 }), [0, 2.72, 1.42]);

  // 머리 (끄덕임용 그룹)
  const head = new THREE.Group();
  head.position.set(0, R.headY, R.headZ);
  g.add(head);
  addMesh(head, new THREE.SphereGeometry(0.55, 18, 14), brown);
  addMesh(head, new THREE.SphereGeometry(0.36, 14, 10), cream, [0, -0.15, 0.45], { scale: [1, 0.85, 1] });
  for (const s of [-1, 1]) {
    addMesh(head, new THREE.SphereGeometry(0.08, 8, 6), black, [s * 0.22, 0.17, 0.43], { cast: false });
    addMesh(head, new THREE.ConeGeometry(0.14, 0.42, 8), brown, [s * 0.52, 0.2, -0.05], { rotation: [0, 0, -s * 1.1] });
    const antler = createAntler(s, stdMat(COLORS.antler));
    antler.position.set(s * 0.25, 0.42, -0.1);
    head.add(antler);
  }

  // 빛나는 빨간 코 (개별 머티리얼: 밝기 애니메이션)
  const noseMat = new THREE.MeshStandardMaterial({ color: COLORS.rudolphNose, emissive: COLORS.rudolphNose, emissiveIntensity: 1, roughness: 0.3 });
  addMesh(head, new THREE.SphereGeometry(0.14, 12, 10), noseMat, [0, -0.08, 0.8]);

  return {
    object: g,
    update(t: number) {
      const k = 0.5 + 0.5 * Math.sin(t * R.noseGlowSpeed);
      noseMat.emissiveIntensity = R.noseGlowMin + (R.noseGlowMax - R.noseGlowMin) * k;
      head.rotation.x = Math.sin(t * R.nodSpeed) * R.nodAmount;
    },
  };
}
