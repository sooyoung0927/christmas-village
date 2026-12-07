import * as THREE from 'three';
import { sfxOutput } from '../audio/sfx';
import type { CameraView, ThirdPersonCamera } from '../camera/thirdPersonCamera';
import type { PlayerController } from '../character/playerController';
import { CAMERA, SHOOTING_STAR, TREE } from '../constants';

const easeInOut = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
const deg = THREE.MathUtils.degToRad;

/** 머리 둘레 번짐용 둥근 빛 텍스처 */
function glowTexture(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.2, 'rgba(255,255,255,0.5)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

/** 꼬리: x=-1(끝, 가늘고 어두움) → x=0(머리 쪽, 굵고 밝음). 더하기 섞기라 검은 쪽은 투명하게 보인다 */
function trailGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 0, 0.5, 0, 0, -0.5, 0], 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 1, 1, 1, 1], 3));
  return geo;
}

type Phase = 'turn' | 'wait' | 'fall' | 'linger' | 'done';

/**
 * 소원을 걸고 내려온 뒤: 눈사람이 트리 옆 하늘 쪽으로 돌아서고, 카메라가 올려다보고,
 * 멀리 하늘에 별똥별이 한 번 긋고 지나간다. 이 기기에서만 그린다.
 * update()가 true면 끝 (카메라 되돌리기·잠금 풀기는 부르는 쪽, dispose도 부르는 쪽)
 */
export class Stargaze {
  private readonly group = new THREE.Group();
  private readonly trail: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly head: THREE.Sprite;
  private phase: Phase = 'turn';
  private t = 0;
  private readonly fromFacing: number;
  private readonly toFacing: number;
  private readonly start = new THREE.Vector3();
  private readonly end = new THREE.Vector3();
  private readonly pos = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();
  private readonly dir = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();

  /** ignoreRoot: 광선 검사에서 뺄 내 눈사람 */
  constructor(
    private readonly scene: THREE.Scene,
    private readonly player: PlayerController,
    private readonly cam: ThirdPersonCamera,
    ignoreRoot: THREE.Object3D,
  ) {
    const p = player.position;
    const outYaw = Math.atan2(p.x - TREE.position.x, p.z - TREE.position.z);
    let camYaw = outYaw + deg(SHOOTING_STAR.lookAngles[0]);
    try {
      camYaw = this.pickYaw(outYaw, ignoreRoot);
    } catch (e) {
      // 검사가 실패해도 연출은 기본 방향으로 (잠금이 안 풀리는 일이 없게)
      console.warn('[stargaze] pickYaw failed', e);
    }
    this.fromFacing = player.facingAngle;
    const to = camYaw + Math.PI; // 카메라 반대쪽(=바라보는 쪽)을 향함
    this.toFacing = this.fromFacing + Math.atan2(Math.sin(to - this.fromFacing), Math.cos(to - this.fromFacing));

    player.setScripted(true);
    cam.setOcclusionEnabled(false);
    cam.setView(this.lookView(camYaw));
    this.starPoints(camYaw, this.start, this.end);

    const color = new THREE.Color(SHOOTING_STAR.color).multiplyScalar(SHOOTING_STAR.brightness);
    const common = { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false } as const;
    this.trail = new THREE.Mesh(trailGeometry(), new THREE.MeshBasicMaterial({ ...common, color, vertexColors: true, side: THREE.DoubleSide }));
    this.head = new THREE.Sprite(new THREE.SpriteMaterial({ ...common, color, map: glowTexture() }));
    this.head.scale.setScalar(SHOOTING_STAR.headSize);
    this.trail.frustumCulled = false;
    this.group.add(this.trail, this.head);
    this.group.visible = false;
    scene.add(this.group);
  }

  private lookView(yaw: number): CameraView {
    return { yaw, pitch: Math.max(SHOOTING_STAR.lookPitch, CAMERA.minPitch), distance: SHOOTING_STAR.lookDistance, focusHeight: CAMERA.focusHeight };
  }

  /** 카메라 yaw로 볼 때 별똥별 출발·도착점: 바라보는 방향(f)과 화면 오른쪽(r) 기준 각도로 하늘 멀리 */
  private starPoints(camYaw: number, start: THREE.Vector3, end: THREE.Vector3): void {
    const p = this.player.position;
    const f = new THREE.Vector3(-Math.sin(camYaw), 0, -Math.cos(camYaw));
    const r = new THREE.Vector3(-f.z, 0, f.x);
    const at = (a: { side: number; elev: number }, out: THREE.Vector3) => {
      const ce = Math.cos(deg(a.elev));
      out
        .copy(p)
        .addScaledVector(f, Math.cos(deg(a.side)) * ce * SHOOTING_STAR.distance)
        .addScaledVector(r, Math.sin(deg(a.side)) * ce * SHOOTING_STAR.distance)
        .setY(p.y + Math.sin(deg(a.elev)) * SHOOTING_STAR.distance);
    };
    at(SHOOTING_STAR.start, start);
    at(SHOOTING_STAR.end, end);
  }

  /**
   * 올려다볼 방향 고르기: 후보마다 (1) 카메라가 지금 자리에서 돌아가는 길 (2) 도착한 카메라 자리 (3) 거기서 별똥별 쪽 하늘
   * 에 광선을 쏴 물체에 막히는 수를 센다. 가장 적은 후보, 같으면 목록 앞쪽(트리를 옆에 두는 쪽)
   */
  private pickYaw(outYaw: number, ignoreRoot: THREE.Object3D): number {
    const S = SHOOTING_STAR;
    const target = this.player.position;
    const from = this.cam.currentView;
    const ray = new THREE.Raycaster();
    // 스프라이트(이름표 기준점 등)는 camera가 없으면 raycast에서 오류를 던진다
    ray.camera = this.cam.camera;
    const focus = new THREE.Vector3();
    const camPos = new THREE.Vector3();
    const sky = [new THREE.Vector3(), new THREE.Vector3()];
    const mid = new THREE.Vector3();
    const dir = new THREE.Vector3();

    const ignored = (o: THREE.Object3D): boolean => {
      if ((o as THREE.Points).isPoints || (o as THREE.Sprite).isSprite || (o as THREE.Line).isLine) return true;
      for (let a: THREE.Object3D | null = o; a; a = a.parent) if (!a.visible || a === ignoreRoot) return true;
      return false;
    };
    const blocked = (a: THREE.Vector3, b: THREE.Vector3): boolean => {
      dir.subVectors(b, a);
      const len = dir.length();
      if (len < 1e-3) return false;
      ray.set(a, dir.divideScalar(len));
      ray.far = len;
      return ray.intersectObjects(this.scene.children, true).some((h) => !ignored(h.object));
    };

    let best = outYaw + deg(S.lookAngles[0]);
    let bestScore = Infinity;
    for (const angle of S.lookAngles) {
      const yaw = outYaw + deg(angle);
      const to = this.lookView(yaw);
      const dYaw = Math.atan2(Math.sin(yaw - from.yaw), Math.cos(yaw - from.yaw));
      let score = 0;
      // 돌아가는 길 (setView처럼 가까운 쪽으로 돈다)
      for (let i = 1; i <= S.sweepSamples; i++) {
        const k = i / S.sweepSamples;
        const v: CameraView = {
          yaw: from.yaw + dYaw * k,
          pitch: THREE.MathUtils.lerp(from.pitch, to.pitch, k),
          distance: THREE.MathUtils.lerp(from.distance, to.distance, k),
          focusHeight: THREE.MathUtils.lerp(from.focusHeight, to.focusHeight, k),
        };
        this.cam.predictPosition(target, v, camPos);
        focus.set(target.x, target.y + v.focusHeight, target.z);
        if (blocked(focus, camPos)) score += i === S.sweepSamples ? 3 : 1;
      }
      // 도착한 자리에서 별똥별이 지나갈 하늘
      this.cam.predictPosition(target, to, camPos);
      this.starPoints(yaw, sky[0], sky[1]);
      mid.lerpVectors(sky[0], sky[1], 0.5);
      for (const s of [sky[0], mid, sky[1]]) {
        const end = dir.subVectors(s, camPos).setLength(S.skyCheckLength).add(camPos).clone();
        if (blocked(camPos, end)) score += 2;
      }
      if (score < bestScore) {
        bestScore = score;
        best = yaw;
        if (score === 0) break;
      }
    }
    return best;
  }

  update(dt: number): boolean {
    this.t += dt;
    const S = SHOOTING_STAR;
    switch (this.phase) {
      case 'turn': {
        const k = Math.min(1, this.t / S.turnDuration);
        this.player.setPose(this.player.position, THREE.MathUtils.lerp(this.fromFacing, this.toFacing, easeInOut(k)), 0);
        if (this.t >= S.turnDuration) this.next('wait');
        break;
      }
      case 'wait':
        if (this.t + S.turnDuration >= S.delay) {
          this.next('fall');
          this.group.visible = true;
          playChime();
        }
        break;
      case 'fall':
        this.drawStar(this.t / S.duration);
        if (this.t >= S.duration) {
          this.group.visible = false;
          this.next('linger');
        }
        break;
      case 'linger':
        if (this.t >= S.linger) this.finish();
        break;
      case 'done':
        break;
    }
    return this.phase === 'done';
  }

  private drawStar(k: number): void {
    const S = SHOOTING_STAR;
    // 처음엔 빠르게, 끝에서 살짝 느려지며 사라진다
    const p = 1 - (1 - Math.min(k, 1)) ** 2;
    this.pos.lerpVectors(this.start, this.end, p);
    this.head.position.copy(this.pos);

    // 꼬리: 진행 방향(x)을 따라 늘이고, 면은 카메라를 향하게
    this.dir.subVectors(this.end, this.start).normalize();
    this.normal.subVectors(this.cam.camera.position, this.pos).normalize();
    this.side.crossVectors(this.normal, this.dir).normalize();
    this.normal.crossVectors(this.dir, this.side);
    this.basis.makeBasis(this.dir, this.side, this.normal);
    this.trail.quaternion.setFromRotationMatrix(this.basis);
    this.trail.position.copy(this.pos);
    const travelled = this.start.distanceTo(this.pos);
    this.trail.scale.set(Math.max(travelled * S.trailRatio, 0.001), S.trailWidth, 1);

    const fadeStart = 1 - S.fadeOutRatio;
    const opacity = Math.min(1, (k * S.duration) / S.fadeIn) * (k > fadeStart ? Math.max(0, 1 - (k - fadeStart) / S.fadeOutRatio) : 1);
    this.trail.material.opacity = opacity;
    this.head.material.opacity = opacity;
  }

  private next(p: Phase): void {
    this.phase = p;
    this.t = 0;
  }

  /** 끝내기 (중간에 강제로 끝낼 때도) */
  finish(): void {
    if (this.phase === 'done') return;
    this.player.setPose(this.player.position, this.toFacing, 0);
    this.player.setScripted(false);
    this.group.visible = false;
    this.phase = 'done';
  }

  dispose(): void {
    this.finish();
    this.scene.remove(this.group);
    this.trail.geometry.dispose();
    this.trail.material.dispose();
    this.head.material.map?.dispose();
    this.head.material.dispose();
  }
}

/** 반짝 소리 (효과음 채널, 피아노처럼 배경음악과 따로. 소리가 아직 안 켜졌으면 조용히 넘어감) */
function playChime(): void {
  const o = sfxOutput();
  if (!o) return;
  const { ctx, out } = o;
  const { notes, gap, length, volume } = SHOOTING_STAR.chime;
  notes.forEach((freq, i) => {
    const t0 = ctx.currentTime + i * gap;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + length);
    osc.connect(gain).connect(out);
    osc.start(t0);
    osc.stop(t0 + length + 0.05);
  });
}
