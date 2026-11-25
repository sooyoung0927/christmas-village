import * as THREE from 'three';
import { COLORS, SNOWMAN } from '../constants';
import { addMesh, stdMat } from '../utils/materials';
import { addAccessory, onSphere, type Accessory, type SnowmanLayout } from './accessories';

export type BodyTiers = 1 | 2 | 3;
export const BODY_TIERS: readonly BodyTiers[] = [1, 2, 3];

export interface SnowmanAppearance {
  tiers: BodyTiers;
  accessory: Accessory;
}

/** 구체를 쌓은 눈사람. root 원점 = 발밑, +Z가 정면. setAppearance로 언제든 다시 만든다. */
export class Snowman {
  readonly root = new THREE.Group();
  /** 걷기 애니메이션용 내부 그룹 (외형 메시는 전부 여기) */
  private readonly body = new THREE.Group();
  /** 장식 포함 전체 높이 (이름표 위치용) */
  height = 0;
  private appearance: SnowmanAppearance | null = null;
  private walkPhase = 0;

  constructor(appearance: SnowmanAppearance) {
    this.root.add(this.body);
    this.setAppearance(appearance);
  }

  getAppearance(): SnowmanAppearance {
    return { ...this.appearance! };
  }

  setAppearance(app: SnowmanAppearance): void {
    const cur = this.appearance;
    if (cur && cur.tiers === app.tiers && cur.accessory === app.accessory) return;
    this.appearance = { ...app };
    this.clear();
    this.build(app);
  }

  private clear(): void {
    // 머티리얼은 공용 캐시라 지오메트리만 해제
    this.body.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
    });
    this.body.clear();
  }

  private build(app: SnowmanAppearance): void {
    const radii = SNOWMAN.tierRadii[app.tiers];
    const seg = SNOWMAN.sphereSegments;
    const snow = stdMat(COLORS.snowman, { roughness: 0.9 });
    const coal = stdMat(COLORS.coal, { roughness: 0.4 });

    // 몸통 쌓기
    const centers: number[] = [];
    radii.forEach((r, i) => {
      const c = i === 0 ? r * SNOWMAN.sinkFactor : centers[i - 1] + (radii[i - 1] + r) * SNOWMAN.stackFactor;
      centers.push(c);
      addMesh(this.body, new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)), snow, [0, c, 0], { receive: true });
    });
    const last = radii.length - 1;
    const hc = centers[last];
    const hr = radii[last];

    // 얼굴
    const eyeGeo = new THREE.SphereGeometry(hr * 0.12, 10, 8);
    const cheekGeo = new THREE.SphereGeometry(hr * 0.13, 10, 8);
    const cheekMat = stdMat(COLORS.cheek);
    for (const s of [-1, 1]) {
      addMesh(this.body, eyeGeo, coal, onSphere(hc, hr * 0.97, s * 0.33, 0.18), { cast: false });
      addMesh(this.body, cheekGeo, cheekMat, onSphere(hc, hr * 0.93, s * 0.62, -0.08), { cast: false, scale: [1, 0.7, 0.45] });
    }
    const noseLen = hr * 0.5;
    const nose = new THREE.ConeGeometry(hr * 0.11, noseLen, 10);
    nose.rotateX(Math.PI / 2);
    addMesh(this.body, nose, stdMat(COLORS.carrot), [0, hc - hr * 0.03, hr * 0.98 + noseLen / 2], { cast: false });

    // 팔: 머리 바로 아래 구에, 1단이면 머리에 붙인다
    const armIdx = Math.max(0, last - 1);
    const ac = centers[armIdx];
    const ar = radii[armIdx];
    const twig = stdMat(COLORS.twig);
    const armLen = ar * 1.1;
    const armGeo = new THREE.CylinderGeometry(0.025, 0.04, armLen, 5);
    armGeo.translate(0, armLen / 2, 0);
    const fingerGeo = new THREE.CylinderGeometry(0.018, 0.025, armLen * 0.35, 4);
    fingerGeo.translate(0, armLen * 0.175, 0);
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      const pitch = armIdx === last ? -0.25 : 0.15;
      pivot.position.set(...onSphere(ac, ar * 0.9, s * (Math.PI / 2), pitch));
      pivot.rotation.z = -s * 1.0;
      addMesh(pivot, armGeo, twig);
      addMesh(pivot, fingerGeo, twig, [0, armLen * 0.7, 0], { rotation: [0, 0, s * 0.7] });
      this.body.add(pivot);
    }

    // 단추 (머리가 아닌 구에만, 넥타이와 겹치지 않게 넥타이일 땐 맨 아래 구만)
    const btnGeo = new THREE.SphereGeometry(0.045, 8, 6);
    for (let i = 0; i < last; i++) {
      if (app.accessory === 'tie' && i === last - 1) continue;
      const count = i === 0 ? 2 : 1;
      for (let k = 0; k < count; k++) {
        addMesh(this.body, btnGeo, coal, onSphere(centers[i], radii[i] * 0.99, 0, 0.35 - k * 0.35), { cast: false });
      }
    }

    const layout: SnowmanLayout = { centers, radii };
    const extra = addAccessory(app.accessory, this.body, layout);
    this.height = hc + hr + extra;
  }

  /** speed01: 0(정지) ~ 1(최고속) */
  animate(dt: number, speed01: number, grounded: boolean): void {
    this.walkPhase += dt * SNOWMAN.walkFrequency * speed01;
    const w = grounded ? speed01 : 0;
    this.body.position.y = Math.abs(Math.sin(this.walkPhase)) * SNOWMAN.walkBob * w;
    this.body.rotation.z = Math.sin(this.walkPhase) * SNOWMAN.walkTilt * w;
    const stretch = grounded ? 1 : 1 + SNOWMAN.airStretch;
    this.body.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
  }
}
