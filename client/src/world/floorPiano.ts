import { CANVAS_FONT, type Key, t } from '../i18n';
import * as THREE from 'three';
import { FLOOR_PIANO } from '../constants';
import { addMesh, stdMat } from '../utils/materials';

const P = FLOOR_PIANO;

/** 흰 건반 위 계이름 (투명 배경) */
function labelTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const draw = () => {
    g.clearRect(0, 0, 128, 128);
    g.fillStyle = '#b98a5a';
    g.font = `78px ${CANVAS_FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 64, 70);
  };
  draw();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  document.fonts?.load('40px Jua').then(() => {
    draw();
    tex.needsUpdate = true;
  });
  return tex;
}

function signTexture(): THREE.CanvasTexture {
  const S = P.sign;
  const c = document.createElement('canvas');
  c.width = S.canvasWidth;
  c.height = S.canvasHeight;
  const g = c.getContext('2d')!;
  const draw = () => {
    g.fillStyle = '#5a3a22';
    g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = '#e8c27a';
    g.lineWidth = 6;
    g.strokeRect(6, 6, c.width - 12, c.height - 12);
    g.fillStyle = '#fff1d6';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = 44;
    g.font = `${size}px ${CANVAS_FONT}`;
    while (size > 14 && g.measureText(t('sign.piano')).width > c.width - 40) {
      size -= 2;
      g.font = `${size}px ${CANVAS_FONT}`;
    }
    g.fillText(t('sign.piano'), c.width / 2, c.height / 2 + 2);
  };
  draw();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  document.fonts?.load('40px Jua').then(() => {
    draw();
    tex.needsUpdate = true;
  });
  return tex;
}

/**
 * 눈 위에 깔린 큰 피아노 건반 (흰 8 + 검은 5, 한 옥타브).
 * 로컬 +z가 광장 가운데 쪽(건반 앞)이고, 앞에서 보면 왼쪽이 낮은 도.
 * 건반 번호: 흰 0~7, 검은 8~12 (blackAfter 순서).
 */
export function createFloorPiano() {
  const W = P.white;
  const B = P.black;
  const pitch = W.width + W.gap;
  const total = pitch * W.count - W.gap;
  const x = Math.cos(P.angle) * P.radius;
  const z = Math.sin(P.angle) * P.radius;
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = Math.atan2(-x, -z);

  // 나무 테두리 (건반 아래 얇은 판)
  const F = P.frame;
  addMesh(group, new THREE.BoxGeometry(total + F.margin * 2, F.height, W.length + F.margin * 2), stdMat(F.color, { roughness: 0.9 }), [0, F.height / 2, 0], { cast: false, receive: true });

  // 건반마다 따로 재질 (밟으면 그 건반만 빛난다)
  const keyMats: THREE.MeshStandardMaterial[] = [];
  const glowColor = new THREE.Color(P.glow.color);
  const keyMat = (color: number) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.55, emissive: glowColor, emissiveIntensity: 0 });
    keyMats.push(m);
    return m;
  };

  const whiteX = (i: number) => (i - (W.count - 1) / 2) * pitch;
  const whiteGeo = new THREE.BoxGeometry(W.width, W.height, W.length);
  const labelGeo = new THREE.PlaneGeometry(0.62, 0.62);
  for (let i = 0; i < W.count; i++) {
    addMesh(group, whiteGeo, keyMat(W.color), [whiteX(i), F.height + W.height / 2, 0], { cast: false, receive: true });
    const label = addMesh(
      group,
      labelGeo,
      new THREE.MeshBasicMaterial({ map: labelTexture(t(`piano.key.${i}` as Key)), transparent: true, depthWrite: false }),
      [whiteX(i), F.height + W.height + 0.005, W.length / 2 - 0.5],
      { cast: false, rotation: [-Math.PI / 2, 0, 0] },
    );
    label.renderOrder = 1;
  }
  const blackGeo = new THREE.BoxGeometry(B.width, B.height, B.length);
  const blackZ = -W.length / 2 + B.length / 2;
  const blackXs = P.blackAfter.map((i) => whiteX(i) + pitch / 2);
  for (const bx of blackXs) addMesh(group, blackGeo, keyMat(B.color), [bx, F.height + B.height / 2, blackZ], { cast: true, receive: true });

  // 왼쪽 끝 안내판
  const S = P.sign;
  const signX = -total / 2 - F.margin - 0.9;
  const wood = stdMat(F.color, { roughness: 0.9 });
  addMesh(group, new THREE.CylinderGeometry(0.06, 0.07, S.postHeight, 6), wood, [signX, S.postHeight / 2, W.length / 2 - 0.3]);
  addMesh(group, new THREE.PlaneGeometry(S.width, S.height), new THREE.MeshStandardMaterial({ map: signTexture(), roughness: 0.8 }), [signX, S.y + S.height / 2, W.length / 2 - 0.25], { cast: false });

  group.updateMatrixWorld(true);
  const toLocal = group.matrixWorld.clone().invert();
  const tmp = new THREE.Vector3();
  const toWorld = (lx: number, lz: number) => new THREE.Vector3(lx, 0, lz).applyMatrix4(group.matrixWorld);

  const glow = new Array<number>(keyMats.length).fill(0);

  return {
    object: group,
    keyCount: keyMats.length,
    /** 건반 번호 → MIDI 음 */
    midi(key: number): number {
      return P.baseMidi + (key < W.count ? P.whiteSemitones[key] : P.blackSemitones[key - W.count]);
    },
    /** 월드 (x, z) 아래 건반 번호, 건반 밖이면 -1. 검은 건반이 흰 건반보다 위라 먼저 본다 */
    keyAt(wx: number, wz: number): number {
      tmp.set(wx, 0, wz).applyMatrix4(toLocal);
      if (Math.abs(tmp.z) > W.length / 2 || Math.abs(tmp.x) > total / 2) return -1;
      if (tmp.z < -W.length / 2 + B.length) {
        for (let j = 0; j < blackXs.length; j++) if (Math.abs(tmp.x - blackXs[j]) < B.width / 2) return W.count + j;
      }
      return Math.min(W.count - 1, Math.max(0, Math.floor((tmp.x + total / 2) / pitch)));
    },
    /** 건반을 빛나게 (밟은 순간) */
    light(key: number): void {
      glow[key] = 1;
    },
    /** 건반 앞에 서서 건반을 보는 자리 (지도 순간이동) */
    front: toWorld(0, W.length / 2 + F.margin + P.frontOut),
    facingKeys: group.rotation.y + Math.PI,
    update(dt: number): void {
      for (let k = 0; k < glow.length; k++) {
        if (glow[k] <= 0) continue;
        glow[k] = Math.max(0, glow[k] - dt / P.glow.fade);
        keyMats[k].emissiveIntensity = glow[k] * P.glow.intensity;
      }
    },
  };
}

export type FloorPiano = ReturnType<typeof createFloorPiano>;
