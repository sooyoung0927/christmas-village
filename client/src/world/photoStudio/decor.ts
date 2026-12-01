import * as THREE from 'three';
import { COLORS, PHOTO_STUDIO } from '../../constants';
import { addMesh, stdMat } from '../../utils/materials';
import { getPineGeometry, getPineMaterial } from '../pines';

/**
 * 사진관 실내 크리스마스 장식: 초록 줄무늬 벽지, 붉은 징두리 + 금색 띠, 배경판 둘레 솔가지와 리본,
 * 선물 더미, 작은 트리, 지팡이 사탕, 옆벽 리스.
 * (천장 꼬마전구는 카메라가 천장 가까이 와서 눈부시게 번져 뺐다)
 * 좌표는 사진관 로컬 (앞벽 z=0, 뒷벽 z=-depth, 출입구 쪽이 +Z)
 */

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
}

/** 초록 두 줄무늬 + 작은 금색 별 벽지 */
export function wallpaperTexture(): THREE.CanvasTexture {
  const C = PHOTO_STUDIO.colors;
  const tex = canvasTexture(128, 128, (g) => {
    g.fillStyle = C.wallpaperA;
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = C.wallpaperB;
    g.fillRect(0, 0, 64, 128);
    g.fillStyle = C.wallpaperStar;
    star(g, 32, 32, 7);
    star(g, 96, 96, 7);
    g.globalAlpha = 0.6;
    for (const [x, y] of [
      [32, 96],
      [96, 32],
    ])
      g.fillRect(x - 1.5, y - 1.5, 3, 3);
  });
  tex.repeat.set(...PHOTO_STUDIO.decor.wallpaperRepeat);
  return tex;
}

function candyStripeTexture(): THREE.CanvasTexture {
  const tex = canvasTexture(64, 64, (g) => {
    g.fillStyle = '#fbf6ee';
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#d02a36';
    // 대각선 줄: 가로로 반복할 때 이어지게 두 번 그린다
    for (const off of [-64, 0, 64]) {
      g.beginPath();
      g.moveTo(off, 0);
      g.lineTo(off + 24, 0);
      g.lineTo(off + 24 + 64, 64);
      g.lineTo(off + 64, 64);
      g.closePath();
      g.fill();
    }
  });
  return tex;
}

/** 리본 매듭: 고리 두 개 + 가운데 + 꼬리 두 개. 로컬 +Z를 본다 */
function createBow(color: number, scale: number): THREE.Group {
  const g = new THREE.Group();
  const m = stdMat(color, { roughness: 0.55 });
  const loop = new THREE.SphereGeometry(0.5, 12, 8);
  for (const sx of [-1, 1]) {
    const l = addMesh(g, loop, m, [sx * 0.48, 0.05, 0], { scale: [0.55, 0.38, 0.22], rotation: [0, 0, sx * 0.35], cast: false });
    l.castShadow = false;
  }
  addMesh(g, new THREE.SphereGeometry(0.17, 10, 8), m, [0, 0, 0.04], { cast: false });
  for (const sx of [-1, 1]) {
    addMesh(g, new THREE.BoxGeometry(0.16, 0.62, 0.05), m, [sx * 0.2, -0.38, 0], { rotation: [0, 0, sx * 0.4], cast: false });
  }
  g.scale.setScalar(scale);
  return g;
}

/** 선물 상자 하나: 상자 + 열십자 리본 + 위에 작은 매듭 */
function createGift(w: number, h: number, d: number, color: number, ribbon: number): THREE.Group {
  const g = new THREE.Group();
  const body = stdMat(color, { roughness: 0.7 });
  const rib = stdMat(ribbon, { roughness: 0.45, metalness: ribbon === COLORS.gold ? 0.3 : 0 });
  addMesh(g, new THREE.BoxGeometry(w, h, d), body, [0, h / 2, 0], { receive: true });
  const rw = Math.min(w, d) * 0.16;
  addMesh(g, new THREE.BoxGeometry(rw, h + 0.01, d + 0.01), rib, [0, h / 2, 0], { cast: false });
  addMesh(g, new THREE.BoxGeometry(w + 0.01, h + 0.01, rw), rib, [0, h / 2, 0], { cast: false });
  const bow = createBow(ribbon, Math.min(w, d) * 0.35);
  bow.position.set(0, h + 0.04, 0);
  bow.rotation.x = -0.5;
  g.add(bow);
  return g;
}

/** 지팡이 사탕: 곧게 올라가다 위에서 갈고리 */
function createCandyCane(height: number, hook: number, radius: number, stripes: number, flip: number): THREE.Mesh {
  const pts: THREE.Vector3[] = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, height * 0.5, 0), new THREE.Vector3(0, height - hook, 0)];
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI;
    pts.push(new THREE.Vector3(flip * (hook - Math.cos(a) * hook), height - hook + Math.sin(a) * hook, 0));
  }
  pts.push(new THREE.Vector3(flip * hook * 2, height - hook - 0.12, 0));
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 48, radius, 10, false);
  const tex = candyStripeTexture();
  tex.repeat.set(stripes, 1);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 }));
  mesh.castShadow = true;
  // 바닥 쪽 막힌 끝
  const cap = new THREE.Mesh(new THREE.CircleGeometry(radius, 10), stdMat(0xfbf6ee));
  cap.rotation.x = Math.PI / 2;
  cap.position.y = 0.001;
  mesh.add(cap);
  return mesh;
}

export interface StudioDecor {
  object: THREE.Group;
  /** 안쪽 벽 면 머티리얼 (벽지) */
  wallMaterial: THREE.MeshStandardMaterial;
  /** 로컬 좌표 충돌 원 */
  colliders: { x: number; z: number; radius: number }[];
}

export function createStudioDecor(): StudioDecor {
  const S = PHOTO_STUDIO;
  const Dc = S.decor;
  const W = S.width;
  const D = S.depth;
  const t = S.wallThickness;
  const hw = S.door.halfWidth;
  const group = new THREE.Group();
  const gold = stdMat(COLORS.gold, { roughness: 0.4, metalness: 0.35 });

  const wallMaterial = new THREE.MeshStandardMaterial({ map: wallpaperTexture(), roughness: 0.9 });

  // ── 징두리 (벽 아래 붉은 판자) + 금색 띠
  const Wc = Dc.wainscot;
  const panel = stdMat(Wc.color, { roughness: 0.75 });
  const inW = W - 2 * t;
  const inD = D - 2 * t;
  const strip = (len: number, x: number, z: number, alongX: boolean) => {
    const pg = alongX ? new THREE.BoxGeometry(len, Wc.height, Wc.depth) : new THREE.BoxGeometry(Wc.depth, Wc.height, len);
    addMesh(group, pg, panel, [x, Wc.height / 2, z], { cast: false, receive: true });
    const rg = alongX ? new THREE.BoxGeometry(len, Wc.rail, Wc.depth * 1.8) : new THREE.BoxGeometry(Wc.depth * 1.8, Wc.rail, len);
    addMesh(group, rg, gold, [x, Wc.height + Wc.rail / 2, z], { cast: false });
  };
  strip(inW, 0, -D + t + Wc.depth / 2, true);
  for (const sx of [-1, 1]) strip(inD, sx * (W / 2 - t - Wc.depth / 2), -D / 2, false);
  const frontLen = W / 2 - t - hw;
  for (const sx of [-1, 1]) strip(frontLen, sx * (hw + frontLen / 2), -t - Wc.depth / 2, true);

  // ── 배경판 둘레 솔가지 + 장식 공 + 리본
  const B = S.backdrop;
  const backFront = -D + t + B.inset + 0.09;
  const G = Dc.garland;
  const top = 0.1 + B.height + 0.12;
  const left = -B.width / 2 - 0.08;
  const right = B.width / 2 + 0.08;
  const path: THREE.Vector3[] = [];
  const pushLine = (a: THREE.Vector3, b: THREE.Vector3) => {
    const n = Math.max(1, Math.round(a.distanceTo(b) / G.spacing));
    for (let i = 0; i < n; i++) path.push(a.clone().lerp(b, i / n));
  };
  const z = backFront + 0.1;
  pushLine(new THREE.Vector3(left, top - G.sideDown, z), new THREE.Vector3(left, top, z));
  pushLine(new THREE.Vector3(left, top, z), new THREE.Vector3(right, top, z));
  pushLine(new THREE.Vector3(right, top, z), new THREE.Vector3(right, top - G.sideDown - 0.01, z));
  path.push(new THREE.Vector3(right, top - G.sideDown, z));

  const tuftGeo = new THREE.IcosahedronGeometry(1, 0);
  const tuftMat = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.9 });
  const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, path.length * 2);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const sc = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const colA = new THREE.Color(G.color);
  const colB = new THREE.Color(G.colorB);
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  let k = 0;
  for (const p of path) {
    for (let j = 0; j < 2; j++) {
      pos.set(p.x + (rnd() - 0.5) * 0.08, p.y + (rnd() - 0.5) * 0.1, p.z + j * 0.06);
      e.set(rnd() * 3, rnd() * 3, rnd() * 3);
      q.setFromEuler(e);
      const s = G.tuft * (0.8 + rnd() * 0.45);
      sc.set(s, s * 0.75, s);
      tufts.setMatrixAt(k, m4.compose(pos, q, sc));
      tufts.setColorAt(k, j === 0 ? colA : colB);
      k++;
    }
  }
  tufts.castShadow = false;
  group.add(tufts);

  const O = Dc.ornaments;
  const ornCount = Math.floor(path.length / O.every);
  const orns = new THREE.InstancedMesh(new THREE.SphereGeometry(O.radius, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.4 }), ornCount);
  const ornColor = new THREE.Color();
  for (let i = 0; i < ornCount; i++) {
    const p = path[i * O.every + 2] ?? path[i * O.every];
    pos.set(p.x, p.y - 0.06, p.z + 0.13);
    orns.setMatrixAt(i, m4.compose(pos, q.identity(), sc.set(1, 1, 1)));
    orns.setColorAt(i, ornColor.set(O.colors[i % O.colors.length]));
  }
  group.add(orns);

  for (const x of [left, 0, right]) {
    const bow = createBow(Dc.bow.color, Dc.bow.scale * (x === 0 ? 1.25 : 1));
    bow.position.set(x, top - 0.02, z + 0.16);
    group.add(bow);
  }

  // ── 선물 더미 (왼쪽 뒤 구석)
  const Gf = Dc.gifts;
  const giftGroup = new THREE.Group();
  giftGroup.position.set(Gf.x, 0, Gf.z);
  for (const b of Gf.boxes) {
    const gift = createGift(b.w, b.h, b.d, b.color, b.ribbon);
    const under = 'stackOn' in b && b.stackOn !== undefined ? Gf.boxes[b.stackOn] : null;
    gift.position.set(b.x, under ? under.h + 0.005 : 0, b.z);
    gift.rotation.y = b.rot;
    giftGroup.add(gift);
  }
  group.add(giftGroup);

  // ── 작은 트리 (오른쪽 뒤 구석) + 장식 공 + 별
  const Tr = Dc.tree;
  const tree = new THREE.Mesh(getPineGeometry(), getPineMaterial());
  tree.position.set(Tr.x, 0, Tr.z);
  tree.scale.setScalar(Tr.scale);
  tree.castShadow = tree.receiveShadow = true;
  group.add(tree);
  const treeOrns = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.4 }), Tr.ornaments);
  for (let i = 0; i < Tr.ornaments; i++) {
    const f = i / Tr.ornaments;
    // 원뿔 겉면을 따라 아래 → 위 나선
    const y = (1.0 + f * 3.6) * Tr.scale;
    const r = (2.0 - f * 1.55) * Tr.scale * 0.92;
    const a = i * 2.4;
    pos.set(Tr.x + Math.cos(a) * r, y, Tr.z + Math.sin(a) * r);
    treeOrns.setMatrixAt(i, m4.compose(pos, q.identity(), sc.set(1, 1, 1)));
    treeOrns.setColorAt(i, ornColor.set(O.colors[i % 2]));
  }
  group.add(treeOrns);
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? 0.2 : 0.09;
    if (i === 0) starShape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else starShape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.05, bevelEnabled: false });
  starGeo.center();
  addMesh(group, starGeo, stdMat(Tr.star, { emissive: Tr.star, emissiveIntensity: 1.2 }), [Tr.x, 5.45 * Tr.scale + 0.1, Tr.z], { cast: false });

  // ── 지팡이 사탕 (배경판 양옆 앞)
  const Cc = Dc.candyCane;
  for (const sx of [-1, 1]) {
    const cane = createCandyCane(Cc.height, Cc.hook, Cc.radius, Cc.stripes, -sx);
    cane.position.set(sx * Cc.x, 0, Cc.z);
    group.add(cane);
  }

  // ── 옆벽 리스
  const Wr = Dc.wreath;
  const wreathGeo = new THREE.TorusGeometry(Wr.radius, Wr.tube, 7, 18);
  const wreathMat = stdMat(G.color, { flat: true, roughness: 0.9 });
  const berry = new THREE.SphereGeometry(0.045, 8, 6);
  const berryMat = stdMat(0xd02a36, { roughness: 0.4 });
  for (const sx of [-1, 1]) {
    const w = new THREE.Group();
    w.position.set(sx * (W / 2 - t - 0.08), Wr.y, Wr.z);
    w.rotation.y = -sx * (Math.PI / 2);
    addMesh(w, wreathGeo, wreathMat, [0, 0, 0], { cast: false });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3;
      addMesh(w, berry, berryMat, [Math.cos(a) * Wr.radius, Math.sin(a) * Wr.radius, Wr.tube * 0.9], { cast: false });
    }
    const bow = createBow(Dc.bow.color, Dc.bow.scale * 0.8);
    bow.position.set(0, -Wr.radius, Wr.tube + 0.03);
    w.add(bow);
    group.add(w);
  }

  return {
    object: group,
    wallMaterial,
    colliders: [
      { x: Gf.x + 0.15, z: Gf.z + 0.15, radius: Gf.colliderRadius },
      { x: Tr.x, z: Tr.z, radius: Tr.colliderRadius },
    ],
  };
}
