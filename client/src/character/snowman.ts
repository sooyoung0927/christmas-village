import * as THREE from 'three';
import { COLORS, SNOWMAN, SNOWMAN_POSE, SNOWMAN_WARM } from '../constants';
import { addMesh, stdMat } from '../utils/materials';
import { addAccessories, onSphere, type SnowmanLayout } from './accessories';
import { sameAppearance, type SnowmanAppearance } from '../../../shared/appearance';

export { BODY_TIERS, type BodyTiers, type SnowmanAppearance } from '../../../shared/appearance';

/** 포토존 포즈 + 자판기 음료 마시기(drink) / 마신 뒤 볼 발그레·미소(warm) */
export type SnowmanPose = 'wave' | 'cheer' | 'heart' | 'jump' | 'drink' | 'warm';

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
  /** 볼 (발그레해질 때 이 눈사람만 색이 바뀌도록 재질을 따로 둔다) */
  private cheeks: THREE.Mesh[] = [];
  private cheekMat: THREE.MeshStandardMaterial | null = null;
  private cheekScale = new THREE.Vector3();
  private smile: THREE.Group | null = null;
  /** 오른팔(+x)에 든 종이컵 + 김 */
  private cup: THREE.Group | null = null;
  private steam: THREE.Mesh[] = [];
  /** 0 = 평소, 1 = 볼 발그레·미소 */
  private warmth = 0;
  private readonly cheekBase = new THREE.Color(COLORS.cheek);
  private readonly cheekBlush = new THREE.Color(SNOWMAN_WARM.blushColor);

  constructor(appearance: SnowmanAppearance) {
    this.root.add(this.body);
    this.setAppearance(appearance);
  }

  getAppearance(): SnowmanAppearance {
    const a = this.appearance!;
    return { tiers: a.tiers, accessories: [...a.accessories] };
  }

  setAppearance(app: SnowmanAppearance): void {
    const cur = this.appearance;
    if (cur && sameAppearance(cur, app)) return;
    this.appearance = { tiers: app.tiers, accessories: [...app.accessories] };
    this.clear();
    this.build(app);
  }

  private clear(): void {
    // 머티리얼은 공용 캐시라 지오메트리만 해제 (볼·김은 이 눈사람 것이라 같이 해제)
    this.body.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
    });
    this.cheekMat?.dispose();
    for (const m of this.steam) (m.material as THREE.Material).dispose();
    this.body.clear();
    this.arms = [];
    this.cheeks = [];
    this.steam = [];
    this.smile = this.cup = null;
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
    this.cheekMat = stdMat(COLORS.cheek).clone();
    this.cheekScale.set(1, 0.7, 0.45);
    for (const s of [-1, 1]) {
      addMesh(this.body, eyeGeo, coal, onSphere(hc, hr * 0.97, s * 0.33, 0.18), { cast: false });
      this.cheeks.push(addMesh(this.body, cheekGeo, this.cheekMat, onSphere(hc, hr * 0.93, s * 0.62, -0.08), { cast: false, scale: [1, 0.7, 0.45] }));
    }
    // 미소 (따뜻해졌을 때만): 입 자리에 석탄 점을 웃는 모양으로
    const W = SNOWMAN_WARM;
    this.smile = new THREE.Group();
    const dotGeo = new THREE.SphereGeometry(hr * W.smile.size, 8, 6);
    for (let i = 0; i < W.smile.dots; i++) {
      const u = (i / (W.smile.dots - 1)) * 2 - 1;
      addMesh(this.smile, dotGeo, coal, onSphere(hc, hr * 0.98, u * W.smile.spread, W.smile.pitch - W.smile.curve * (1 - u * u)), { cast: false });
    }
    this.smile.visible = false;
    this.body.add(this.smile);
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

    // 종이컵 (마실 때만): 입가 바로 앞, 컵을 든 팔(+x) 쪽으로 살짝
    const C = W.cup;
    this.cup = new THREE.Group();
    this.cup.position.set(hr * C.side, hc - hr * C.down, hr * C.front);
    const cupH = C.height;
    addMesh(this.cup, new THREE.CylinderGeometry(C.radiusTop, C.radiusBottom, cupH, 12), stdMat(C.paper, { roughness: 0.7 }), [0, cupH / 2, 0], { cast: false });
    addMesh(this.cup, new THREE.CylinderGeometry(C.radiusTop * 0.93 + 0.004, C.radiusBottom * 1.08, cupH * 0.3, 12), stdMat(C.band, { roughness: 0.6 }), [0, cupH * 0.45, 0], { cast: false });
    const S = W.steam;
    const steamGeo = new THREE.SphereGeometry(S.size, 8, 6);
    for (let i = 0; i < S.count; i++) {
      const m = addMesh(this.cup, steamGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }), [0, cupH, 0], { cast: false });
      this.steam.push(m);
    }
    this.cup.visible = false;
    this.body.add(this.cup);

    // 단추 (머리가 아닌 구에만, 넥타이와 겹치지 않게 넥타이일 땐 맨 아래 구만)
    const btnGeo = new THREE.SphereGeometry(0.045, 8, 6);
    for (let i = 0; i < last; i++) {
      if (app.accessories.includes('tie') && i === last - 1) continue;
      const count = i === 0 ? 2 : 1;
      for (let k = 0; k < count; k++) {
        addMesh(this.body, btnGeo, coal, onSphere(centers[i], radii[i] * 0.99, 0, 0.35 - k * 0.35), { cast: false });
      }
    }

    const layout: SnowmanLayout = { centers, radii };
    const extra = addAccessories(app.accessories, this.body, layout);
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
    for (const [i, arm] of this.arms.entries()) {
      arm.rotation.z = -(i === 0 ? -1 : 1) * SNOWMAN.armRest;
      arm.rotation.x = 0;
    }
    this.updateWarmth(dt);
    if (this.cup) this.cup.visible = this.pose === 'drink';
    if (this.pose) this.applyPose(dt);
  }

  /** 볼 발그레·미소: warm 포즈일 때 서서히 생기고, 끝나면 서서히 사라진다 */
  private updateWarmth(dt: number): void {
    const W = SNOWMAN_WARM;
    const target = this.pose === 'warm' ? 1 : 0;
    if (this.warmth === target) return;
    const step = dt / W.fade;
    this.warmth = target > this.warmth ? Math.min(1, this.warmth + step) : Math.max(0, this.warmth - step);
    const k = this.warmth;
    this.cheekMat?.color.copy(this.cheekBase).lerp(this.cheekBlush, k);
    const sc = 1 + (W.blushScale - 1) * k;
    for (const c of this.cheeks) c.scale.copy(this.cheekScale).multiplyScalar(sc);
    if (this.smile) {
      this.smile.visible = k > 0.02;
      this.smile.scale.setScalar(0.6 + 0.4 * k);
    }
  }

  /** 컵을 든 팔: 입가로 올리고 홀짝, 김이 모락모락 */
  private applyDrink(t: number): void {
    const W = SNOWMAN_WARM;
    // 컵 든 팔을 앞·안쪽으로 올려 컵 밑을 받친다
    this.arms[1].rotation.set(W.drinkArmForward, 0, W.drinkArm);
    if (!this.cup) return;
    // 입 쪽(-x)으로 홀짝 기울였다 세웠다
    this.cup.rotation.z = W.sipTilt * (0.5 + 0.5 * Math.sin(t * W.sipSpeed));
    const S = W.steam;
    this.steam.forEach((m, i) => {
      const f = (t * S.speed + i / S.count) % 1;
      // 얼굴을 가리지 않게 컵 바깥·앞쪽으로 비스듬히 피어오른다
      m.position.set(f * S.drift + Math.sin(f * 6 + i) * 0.02, W.cup.height + f * S.rise, f * S.drift);
      m.scale.setScalar(0.6 + f);
      (m.material as THREE.MeshBasicMaterial).opacity = S.opacity * Math.sin(f * Math.PI);
    });
  }

  /** 팔 각도(세로축에서 바깥으로 벌린 각, 작을수록 위로 / 음수면 머리 위로 모음)·몸 기울기·높이로 포즈를 만든다 */
  private applyPose(dt: number): void {
    const P = SNOWMAN_POSE;
    this.poseTime += dt;
    const t = this.poseTime;
    // 마시기는 컵 든 팔만, 따뜻해짐은 얼굴만 바뀐다 (걸어 다녀도 걷기 동작 그대로)
    if (this.pose === 'drink') {
      this.applyDrink(t);
      return;
    }
    if (this.pose === 'warm') return;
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
