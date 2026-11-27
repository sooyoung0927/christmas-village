import * as THREE from 'three';
import { COLORS, SNOWMAN, SNOWMAN_POSE } from '../constants';
import { addMesh, stdMat } from '../utils/materials';
import { addAccessory, onSphere, type Accessory, type SnowmanLayout } from './accessories';

export type BodyTiers = 1 | 2 | 3;
export const BODY_TIERS: readonly BodyTiers[] = [1, 2, 3];

export interface SnowmanAppearance {
  tiers: BodyTiers;
  accessory: Accessory;
}

/** 포토존 포즈 */
export type SnowmanPose = 'wave' | 'cheer' | 'heart' | 'jump';

/** 구체를 쌓은 눈사람. root 원점 = 발밑, +Z가 정면. setAppearance로 언제든 다시 만든다. */
export class Snowman {
  readonly root = new THREE.Group();
  /** 걷기 애니메이션용 내부 그룹 (외형 메시는 전부 여기) */
  private readonly body = new THREE.Group();
  /** 장식 포함 전체 높이 (이름표 위치용) */
  height = 0;
  private appearance: SnowmanAppearance | null = null;
  private walkPhase = 0;
  /** [왼팔(-1), 오른팔(+1)] 회전축 */
  private arms: THREE.Group[] = [];
  private pose: SnowmanPose | null = null;
  /** 포즈 애니메이션 시간. 사진 찍는 순간에 맞추려고 밖에서 정할 수 있다 */
  poseTime = 0;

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
    this.arms = [];
  }

  get currentPose(): SnowmanPose | null {
    return this.pose;
  }

  /** null이면 평소 자세 */
  setPose(pose: SnowmanPose | null): void {
    this.pose = pose;
    this.poseTime = 0;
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
      pivot.rotation.z = -s * SNOWMAN.armRest;
      addMesh(pivot, armGeo, twig);
      addMesh(pivot, fingerGeo, twig, [0, armLen * 0.7, 0], { rotation: [0, 0, s * 0.7] });
      this.body.add(pivot);
      this.arms.push(pivot);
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
    for (const [i, arm] of this.arms.entries()) arm.rotation.z = -(i === 0 ? -1 : 1) * SNOWMAN.armRest;
    if (this.pose) this.applyPose(dt);
  }

  /** 팔 각도(세로축에서 바깥으로 벌린 각, 작을수록 위로 / 음수면 머리 위로 모음)·몸 기울기·높이로 포즈를 만든다 */
  private applyPose(dt: number): void {
    const P = SNOWMAN_POSE;
    this.poseTime += dt;
    const t = this.poseTime;
    let left: number = P.armRest;
    let right: number = P.armRest;
    let tilt = 0;
    let lift = 0;
    let stretch = 1;
    switch (this.pose) {
      case 'wave':
        right = P.waveArm + Math.sin(t * P.waveSpeed) * P.waveAmount;
        tilt = -P.waveTilt;
        break;
      case 'cheer': {
        const hop = Math.abs(Math.sin(t * P.cheerSpeed));
        left = right = P.cheerArm;
        lift = hop * P.cheerHop;
        break;
      }
      case 'heart':
        // 팔을 머리 위로 모으고 고개(몸)를 갸우뚱
        left = right = P.heartArm;
        tilt = P.heartTilt + Math.sin(t * P.heartSpeed) * P.heartSway;
        break;
      case 'jump': {
        const k = Math.max(0, Math.sin(t * P.jumpSpeed));
        left = right = P.jumpArm;
        lift = k * P.jumpHeight;
        stretch = 1 + k * SNOWMAN.airStretch * 2;
        break;
      }
    }
    // 왼팔(s=-1)은 +각, 오른팔(s=+1)은 -각
    this.arms[0].rotation.z = left;
    this.arms[1].rotation.z = -right;
    this.body.rotation.z = tilt;
    this.body.position.y = lift;
    this.body.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
  }
}
