import * as THREE from 'three';
import type { Wish } from '../../../shared/wish';
import { LADDER, MEMO, TREE, WISH_TREE } from '../constants';
import { createMemoTexture } from './memoTexture';
import { placementOnSurface } from './treeSurface';

/** id → 0~1 의사난수 (모든 클라이언트에서 같은 값) */
function hash01(id: number, salt: number): number {
  let x = (id * 374761393 + salt * 668265263) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export interface MemoPlacement {
  position: THREE.Vector3;
  outward: THREE.Vector3;
  /** 메모를 매단 가지 끝 높이 (사다리 계산용) */
  edgeY: number;
  /** 메모 윗부분을 트리 쪽으로 눕히는 각도 (표면에 붙인 메모) */
  tilt: number;
}

/**
 * 소원이 걸릴 월드 좌표.
 * 직접 고른 소원(y 있음)은 그 자리 트리 표면에 붙이고,
 * 예전 소원은 선택한 높이 단의 가지 끝 아래에 매단다.
 */
export function memoPlacement(wish: Pick<Wish, 'id' | 'angle' | 'height' | 'y'>): MemoPlacement {
  if (wish.y !== null) {
    const p = placementOnSurface(wish.angle, wish.y);
    // 사다리 꼭대기가 메모 높이에 오도록
    return { ...p, edgeY: p.position.y + LADDER.topBelowEdge };
  }
  const choices = WISH_TREE.heightTiers[wish.height];
  const tier = TREE.tiers[choices[Math.floor(hash01(wish.id, 5) * choices.length)]];
  const y = tier.y - WISH_TREE.hangBelowEdge + (hash01(wish.id, 1) - 0.5) * 2 * WISH_TREE.jitterY;
  const a = wish.angle + (hash01(wish.id, 2) - 0.5) * 2 * WISH_TREE.jitterAngle;
  const outward = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
  const r = tier.radius * WISH_TREE.edgeInset;
  const position = new THREE.Vector3(TREE.position.x + outward.x * r, y, TREE.position.z + outward.z * r);
  return { position, outward, edgeY: tier.y, tilt: 0 };
}

interface MemoEntry {
  wish: Wish;
  group: THREE.Group;
  texture: THREE.CanvasTexture;
  material: THREE.MeshStandardMaterial;
  phase: number;
  /** 등장 애니메이션 진행 (0~1), 1이면 완료 */
  pop: number;
}

/** 트리에 걸린 메모들. 최신 N개만 유지하고, 탭하면 어떤 소원인지 알려준다. */
export class WishMemos {
  readonly object = new THREE.Group();
  private readonly entries = new Map<number, MemoEntry>();
  private readonly paperGeo = new THREE.PlaneGeometry(MEMO.width, MEMO.height);
  private readonly pinGeo = new THREE.SphereGeometry(0.045, 8, 6);
  private readonly pinMat = new THREE.MeshStandardMaterial({ color: MEMO.pinColor, roughness: 0.4 });

  /** 서버 목록으로 교체: 새 것은 추가, 목록에 없는 것은 제거, 고쳐진 것은 다시 그린다 */
  setWishes(wishes: Wish[]): void {
    const keep = new Set(wishes.map((w) => w.id));
    for (const [id, e] of this.entries) if (!keep.has(id)) this.remove(id, e);
    for (const w of wishes) {
      const e = this.entries.get(w.id);
      if (!e) this.add(w, false);
      else if (e.wish.content !== w.content || e.wish.color !== w.color || e.wish.isPrivate !== w.isPrivate) this.replace(w);
      else e.wish = w;
    }
  }

  /** 고친 소원: 같은 자리에 새 메모로 (등장 애니메이션 없이) */
  replace(wish: Wish): void {
    const e = this.entries.get(wish.id);
    if (e) this.remove(wish.id, e);
    this.add(wish, false);
  }

  /** 하나 추가. animate면 톡 튀어나오며 등장 */
  add(wish: Wish, animate: boolean): void {
    if (this.entries.has(wish.id)) return;
    const { position, outward, tilt } = memoPlacement(wish);
    const texture = createMemoTexture(wish);
    const material = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: MEMO.glow, side: THREE.DoubleSide, roughness: 0.9 });

    const group = new THREE.Group();
    group.position.copy(position);
    group.lookAt(position.clone().add(outward));
    group.rotateX(-tilt);

    const paper = new THREE.Mesh(this.paperGeo, material);
    paper.castShadow = true;
    paper.userData.wishId = wish.id;
    group.add(paper);
    const pin = new THREE.Mesh(this.pinGeo, this.pinMat);
    pin.position.set(0, MEMO.height / 2 - 0.05, 0.02);
    group.add(pin);

    const phase = hash01(wish.id, 3) * Math.PI * 2;
    group.rotateZ((hash01(wish.id, 4) - 0.5) * 2 * MEMO.tilt);
    if (animate) group.scale.setScalar(0.001);
    this.object.add(group);
    this.entries.set(wish.id, { wish, group, texture, material, phase, pop: animate ? 0 : 1 });
  }

  private remove(id: number, e: MemoEntry): void {
    this.object.remove(e.group);
    e.texture.dispose();
    e.material.dispose();
    this.entries.delete(id);
  }

  /** pos 근처(minGap 안)에 이미 걸린 메모가 있는지 */
  isCrowded(pos: THREE.Vector3, minGap: number): boolean {
    for (const e of this.entries.values()) if (e.group.position.distanceTo(pos) < minGap) return true;
    return false;
  }

  /** 레이캐스트로 탭한 메모의 소원 */
  pick(raycaster: THREE.Raycaster): Wish | null {
    const hit = raycaster.intersectObjects(this.object.children, true).find((h) => h.object.userData.wishId !== undefined);
    return hit ? (this.entries.get(hit.object.userData.wishId as number)?.wish ?? null) : null;
  }

  update(t: number, dt: number): void {
    for (const e of this.entries.values()) {
      // 바람에 살랑: 그룹 로컬 Z축 회전량만 바꾼다
      const sway = Math.sin(t * MEMO.swaySpeed + e.phase) * MEMO.swayAmount;
      e.group.children[0].rotation.z = sway;
      if (e.pop < 1) {
        e.pop = Math.min(1, e.pop + dt / MEMO.popDuration);
        // 살짝 넘쳤다 돌아오는 easeOutBack
        const k = e.pop - 1;
        const s = 1 + 2.7 * k * k * k + 1.7 * k * k;
        e.group.scale.setScalar(Math.max(0.001, s));
      }
    }
  }
}
