import * as THREE from 'three';
import { addMesh, stdMat } from '../utils/materials';

/** 리본 달린 선물 상자. 바닥 중심 기준. */
export function createGift(size: number, color: number, ribbonColor: number): THREE.Group {
  const g = new THREE.Group();
  const h = size * 0.85;
  const box = stdMat(color);
  const ribbon = stdMat(ribbonColor);
  const rw = size * 0.16;

  addMesh(g, new THREE.BoxGeometry(size, h, size), box, [0, h / 2, 0], { receive: true });
  addMesh(g, new THREE.BoxGeometry(size * 1.02, h * 1.02, rw), ribbon, [0, h / 2, 0], { cast: false });
  addMesh(g, new THREE.BoxGeometry(rw, h * 1.02, size * 1.02), ribbon, [0, h / 2, 0], { cast: false });

  const loop = new THREE.TorusGeometry(size * 0.14, size * 0.05, 6, 12);
  addMesh(g, loop, ribbon, [-size * 0.12, h + size * 0.1, 0], { rotation: [0, 0, 0.6] });
  addMesh(g, loop, ribbon, [size * 0.12, h + size * 0.1, 0], { rotation: [0, 0, -0.6] });
  return g;
}
