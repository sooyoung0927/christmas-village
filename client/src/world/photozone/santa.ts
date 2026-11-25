import * as THREE from 'three';
import { COLORS, PHOTO_ZONE } from '../../constants';
import { addMesh, stdMat } from '../../utils/materials';

// 산타 모델 비율 (모델 내부 형태 정의, 키 약 4.4m). 배치/애니메이션 값은 constants.PHOTO_ZONE.
const S = {
  bodyY: 1.55,
  bodyR: 1.05,
  headY: 2.95,
  headR: 0.62,
  shoulderX: 0.92,
  shoulderY: 2.05,
  armLen: 0.7,
  armR: 0.2,
  waveBaseAngle: -2.35,
  restAngle: 0.3,
};

function createArm(): { pivot: THREE.Group } {
  const pivot = new THREE.Group();
  addMesh(pivot, new THREE.CapsuleGeometry(S.armR, S.armLen, 4, 10), stdMat(COLORS.santaRed), [0, -S.armLen / 2 - 0.1, 0]);
  addMesh(pivot, new THREE.TorusGeometry(S.armR * 1.05, 0.08, 6, 14), stdMat(COLORS.fur), [0, -S.armLen - 0.2, 0], { rotation: [Math.PI / 2, 0, 0] });
  addMesh(pivot, new THREE.SphereGeometry(0.22, 12, 10), stdMat(COLORS.black), [0, -S.armLen - 0.42, 0]);
  return { pivot };
}

/** 손 흔드는 산타. +Z 방향을 바라본다. */
export function createSanta() {
  const g = new THREE.Group();
  const red = stdMat(COLORS.santaRed);
  const fur = stdMat(COLORS.fur);
  const black = stdMat(COLORS.black, { roughness: 0.5 });

  // 다리/부츠
  for (const s of [-1, 1]) {
    addMesh(g, new THREE.CylinderGeometry(0.24, 0.26, 0.7, 10), red, [s * 0.42, 0.5, 0]);
    addMesh(g, new THREE.SphereGeometry(0.3, 12, 10), black, [s * 0.42, 0.18, 0.12], { scale: [1, 0.7, 1.4] });
  }

  // 몸통
  addMesh(g, new THREE.SphereGeometry(S.bodyR, 24, 18), red, [0, S.bodyY, 0], { scale: [1, 0.95, 0.9] });
  addMesh(g, new THREE.TorusGeometry(0.82, 0.16, 8, 28), fur, [0, 0.78, 0], { rotation: [Math.PI / 2, 0, 0] });
  addMesh(g, new THREE.TorusGeometry(0.98, 0.12, 8, 28), black, [0, 1.35, 0], { rotation: [Math.PI / 2, 0, 0], scale: [1, 0.92, 1] });
  addMesh(g, new THREE.BoxGeometry(0.42, 0.32, 0.1), stdMat(COLORS.gold, { metalness: 0.5, roughness: 0.4 }), [0, 1.35, 0.92]);

  // 머리
  addMesh(g, new THREE.SphereGeometry(S.headR, 20, 16), stdMat(COLORS.skin), [0, S.headY, 0]);
  addMesh(g, new THREE.SphereGeometry(0.6, 16, 12), fur, [0, 2.68, 0.2], { scale: [1.05, 0.9, 0.75] });
  for (const s of [-1, 1]) {
    addMesh(g, new THREE.SphereGeometry(0.16, 10, 8), fur, [s * 0.17, 2.9, 0.56], { scale: [1.4, 0.8, 0.8] });
    addMesh(g, new THREE.SphereGeometry(0.07, 8, 6), black, [s * 0.2, 3.15, 0.53], { cast: false });
    addMesh(g, new THREE.SphereGeometry(0.1, 8, 6), stdMat(COLORS.cheek), [s * 0.34, 3.0, 0.46], { cast: false, scale: [1, 0.7, 0.5] });
  }
  addMesh(g, new THREE.SphereGeometry(0.12, 10, 8), stdMat(COLORS.santaNose), [0, 3.0, 0.6]);

  // 모자 (살짝 기울어짐)
  addMesh(g, new THREE.TorusGeometry(0.58, 0.16, 10, 24), fur, [0, 3.38, 0], { rotation: [Math.PI / 2, 0, 0] });
  const hat = new THREE.Group();
  hat.position.set(0, 3.4, 0);
  hat.rotation.set(-0.15, 0, -0.35);
  addMesh(hat, new THREE.ConeGeometry(0.6, 1.1, 20), red, [0, 0.55, 0]);
  addMesh(hat, new THREE.SphereGeometry(0.18, 12, 10), fur, [0, 1.12, 0]);
  g.add(hat);

  // 팔: 오른팔(-X)은 흔들기, 왼팔(+X)은 내림
  const wave = createArm();
  wave.pivot.position.set(-S.shoulderX, S.shoulderY, 0);
  wave.pivot.rotation.z = S.waveBaseAngle;
  g.add(wave.pivot);

  const rest = createArm();
  rest.pivot.position.set(S.shoulderX, S.shoulderY, 0);
  rest.pivot.rotation.z = S.restAngle;
  g.add(rest.pivot);

  return {
    object: g,
    update(t: number) {
      wave.pivot.rotation.z = S.waveBaseAngle + Math.sin(t * PHOTO_ZONE.waveSpeed) * PHOTO_ZONE.waveAmplitude;
    },
  };
}
