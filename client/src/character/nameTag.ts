import * as THREE from 'three';
import { CAMERA, NAME_TAG } from '../constants';

/** 이름 앞에 그리는 작은 그림 (기기마다 다른 이모지 글꼴을 피해 SVG로) */
export type NameTagIcon = 'snowman';

const SNOWMAN_SVG =
  '<svg class="nt-icon" viewBox="0 0 20 24" aria-hidden="true">' +
  '<circle cx="10" cy="16" r="6.5" fill="#fff"/><circle cx="10" cy="7" r="4.6" fill="#fff"/>' +
  '<rect x="5" y="9.6" width="10" height="2.2" rx="1" fill="#d8363c"/>' +
  '<circle cx="8.3" cy="6.3" r="0.75" fill="#2a2230"/><circle cx="11.7" cy="6.3" r="0.75" fill="#2a2230"/>' +
  '<path d="M10 7.3 L13.4 8 L10 8.7 Z" fill="#f08a2c"/></svg>';

/** 화면에 있는 모든 이름표 (updateNameTags가 매 프레임 자리를 잡는다) */
const tags = new Set<NameTag>();
let layer: HTMLDivElement | null = null;

function getLayer(): HTMLDivElement {
  if (!layer) {
    layer = document.createElement('div');
    layer.className = 'name-tags';
    // 캔버스 바로 뒤에 둬서 HUD·카드보다 아래에 깔리게
    (document.getElementById('app') ?? document.body).append(layer);
  }
  return layer;
}

/**
 * 머리 위 닉네임 말풍선.
 * 3D 스프라이트로 그리면 폰에서는 화면보다 낮은 해상도(1.5배)로 그려 늘리고 후처리까지 거쳐 글자가 뭉개졌다.
 * 그래서 글자는 HTML로 화면 해상도 그대로 그리고, 3D에는 자리(anchor)만 둔다.
 * anchor.visible(과 부모들의 visible)로 숨기고 보인다.
 */
export class NameTag {
  /** 캐릭터에 붙이는 자리. 이 점 바로 위에 이름표가 선다 */
  readonly anchor = new THREE.Object3D();
  private readonly el = document.createElement('div');
  private text = '';
  private icon: NameTagIcon | null = null;
  private alwaysOnTop = false;
  /** 내 눈사람 이름표 (setOthersHidden에도 숨기지 않음) */
  private mine = false;
  /** 건물 뒤에 가렸는지 (몇 프레임마다 확인) */
  private occluded = false;
  private occlusionTimer = Math.random() * NAME_TAG.occlusionInterval;
  private shown = false;
  private lastTransform = '';

  constructor() {
    this.anchor.visible = false;
    this.el.className = 'name-tag';
    this.el.style.display = 'none';
    getLayer().append(this.el);
    tags.add(this);
  }

  /** 내 이름표로 표시: 다른 사람 이름표를 숨길 때도 남는다 */
  markMine(): void {
    this.mine = true;
  }

  /** 건물·게시판 뒤에서도 가리지 않고 항상 보이게 (눈꽃이처럼 뒤에 게시판·트리가 붙어 있는 경우) */
  setAlwaysOnTop(on: boolean): void {
    this.alwaysOnTop = on;
  }

  setText(text: string, icon: NameTagIcon | null = null): void {
    if (text === this.text && icon === this.icon) return;
    this.text = text;
    this.icon = icon;
    this.el.textContent = '';
    if (icon === 'snowman') this.el.insertAdjacentHTML('afterbegin', SNOWMAN_SVG);
    const span = document.createElement('span');
    span.textContent = text;
    this.el.append(span);
    this.anchor.visible = !!text;
  }

  /** 캐릭터 머리 꼭대기 높이 */
  setHeight(headTop: number): void {
    this.anchor.position.y = headTop + NAME_TAG.offset;
  }

  dispose(): void {
    tags.delete(this);
    this.el.remove();
    this.anchor.removeFromParent();
  }

  private setShown(on: boolean): void {
    if (this.shown === on) return;
    this.shown = on;
    this.el.style.display = on ? '' : 'none';
  }

  /** @internal updateNameTags에서 부른다 */
  place(ctx: PlaceContext): void {
    if (!this.text || (othersHidden && !this.mine) || !isShownInScene(this.anchor)) return this.setShown(false);
    const { camera, width, height } = ctx;
    this.anchor.getWorldPosition(tmpWorld);
    tmpView.copy(tmpWorld).applyMatrix4(camera.matrixWorldInverse);
    const depth = -tmpView.z;
    if (depth < camera.near || depth > NAME_TAG.maxDistance) return this.setShown(false);
    tmpNdc.copy(tmpWorld).project(camera);
    if (Math.abs(tmpNdc.x) > 1.3 || Math.abs(tmpNdc.y) > 1.3) return this.setShown(false);

    if (!this.alwaysOnTop) {
      this.occlusionTimer -= ctx.dt;
      if (this.occlusionTimer <= 0) {
        this.occlusionTimer = NAME_TAG.occlusionInterval;
        this.occluded = isOccluded(ctx, tmpWorld);
      }
      if (this.occluded) return this.setShown(false);
    }

    // 멀어지면 작아지되(3D처럼), 너무 작아 못 읽거나 가까워서 너무 커지지 않게
    const focalPx = (camera.projectionMatrix.elements[5] * height) / 2;
    const px = (NAME_TAG.worldHeight * focalPx) / depth;
    const scale = THREE.MathUtils.clamp(px / NAME_TAG.basePx, NAME_TAG.minScale, NAME_TAG.maxScale);
    const x = Math.round(((tmpNdc.x + 1) / 2) * width);
    const y = Math.round(((1 - tmpNdc.y) / 2) * height);
    const transform = `translate(${x}px, ${y}px) scale(${scale.toFixed(3)}) translate(-50%, -100%)`;
    if (transform !== this.lastTransform) {
      this.lastTransform = transform;
      this.el.style.transform = transform;
    }
    // 가까운 이름표가 먼 이름표 위에
    this.el.style.zIndex = String(this.alwaysOnTop ? 100000 : Math.max(1, Math.round(100000 - depth * 100)));
    this.setShown(true);
  }
}

interface PlaceContext {
  camera: THREE.PerspectiveCamera;
  occluders: readonly THREE.Object3D[];
  width: number;
  height: number;
  dt: number;
}

/** 다른 사람(과 눈꽃이) 이름표를 모두 숨기는 중인지 (대관람차 타는 동안: 하늘에서 내려다보면 이름표가 풍경을 덮는다) */
let othersHidden = false;

export function setOthersHidden(on: boolean): void {
  othersHidden = on;
}

const tmpWorld = new THREE.Vector3();
const tmpView = new THREE.Vector3();
const tmpNdc = new THREE.Vector3();
const tmpDir = new THREE.Vector3();
const ray = new THREE.Raycaster();
ray.layers.set(CAMERA.occluderLayer);

/** 자신과 부모가 모두 보이고 장면에 붙어 있는지 */
function isShownInScene(obj: THREE.Object3D): boolean {
  let o: THREE.Object3D | null = obj;
  while (o) {
    if (!o.visible) return false;
    if ((o as THREE.Scene).isScene) return true;
    o = o.parent;
  }
  return false;
}

/** 카메라와 이름표 사이에 건물이 있는지 */
function isOccluded(ctx: PlaceContext, at: THREE.Vector3): boolean {
  if (!ctx.occluders.length) return false;
  const from = ctx.camera.position;
  tmpDir.subVectors(at, from);
  const dist = tmpDir.length();
  if (dist < 1e-3) return false;
  ray.set(from, tmpDir.divideScalar(dist));
  ray.far = Math.max(0, dist - NAME_TAG.occlusionMargin);
  return ray.intersectObjects(ctx.occluders as THREE.Object3D[], true).length > 0;
}

/** 매 프레임, 렌더 뒤에 호출: 이름표들을 화면 위 자리로 옮긴다 */
export function updateNameTags(camera: THREE.PerspectiveCamera, occluders: readonly THREE.Object3D[], dt: number): void {
  if (!tags.size) return;
  camera.updateMatrixWorld();
  const ctx: PlaceContext = { camera, occluders, width: window.innerWidth, height: window.innerHeight, dt };
  for (const tag of tags) tag.place(ctx);
}
