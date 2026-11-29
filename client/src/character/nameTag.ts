import { CANVAS_FONT } from '../i18n';
import * as THREE from 'three';
import { NAME_TAG } from '../constants';

const FONT_FAMILY = `${CANVAS_FONT}, 'Apple SD Gothic Neo', 'Malgun Gothic'`;

/** 이모지 덩어리 (그림 문자 + 변형 선택자·ZWJ 조합). 글자와 따로 재고 따로 그린다 */
const EMOJI_RUN = /(\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic}️?)*)/u;

/** 이름 앞에 캔버스로 직접 그리는 작은 그림 (기기마다 다른 이모지 글꼴을 피한다) */
export type NameTagIcon = 'snowman';

/** 머리 위 닉네임 말풍선. 캔버스 텍스처 스프라이트라 항상 카메라를 향한다. */
export class NameTag {
  readonly sprite: THREE.Sprite;
  private readonly material: THREE.SpriteMaterial;
  private readonly canvas = document.createElement('canvas');
  private texture: THREE.CanvasTexture | null = null;
  private text = '';
  private icon: NameTagIcon | null = null;

  constructor() {
    this.material = new THREE.SpriteMaterial({ transparent: true, depthWrite: false });
    this.sprite = new THREE.Sprite(this.material);
    this.sprite.center.set(0.5, 0);
    this.sprite.renderOrder = 10;
    this.sprite.visible = false;
  }

  /** 다른 물체에 가려지지 않고 항상 보이게 (눈꽃이처럼 뒤에 게시판·트리가 붙어 있는 경우) */
  setAlwaysOnTop(on: boolean): void {
    this.material.depthTest = !on;
    this.sprite.renderOrder = on ? 20 : 10;
  }

  setText(text: string, icon: NameTagIcon | null = null): void {
    if (text === this.text && icon === this.icon) return;
    this.text = text;
    this.icon = icon;
    this.draw();
    // 웹폰트는 글자 범위별로 나뉘어 늦게 오므로, 이 글자들이 들어 있는 조각이 오면 다시 재고 그린다
    document.fonts
      ?.load(`${NAME_TAG.fontSize}px ${FONT_FAMILY}`, text)
      .then(() => {
        if (this.text === text) this.draw();
      })
      .catch(() => {});
  }

  /** 캐릭터 머리 꼭대기 높이 */
  setHeight(headTop: number): void {
    this.sprite.position.y = headTop + NAME_TAG.offset;
  }

  private draw(): void {
    if (!this.text) {
      this.sprite.visible = false;
      return;
    }
    const ctx = this.canvas.getContext('2d')!;
    const font = `${NAME_TAG.fontSize}px ${FONT_FAMILY}`;
    const h = NAME_TAG.canvasHeight;
    // 이모지와 글자를 한 줄로 재고 가운데 정렬하면 일부 폰에서 잰 폭과 그린 폭이 달라 글자가 밀려 잘렸다.
    // 조각마다 따로 재서 왼쪽부터 차례로 그린다
    ctx.font = font;
    const pieces = this.text.split(EMOJI_RUN).filter(Boolean).map((str) => ({ str, w: ctx.measureText(str).width }));
    const iconW = this.icon ? NAME_TAG.fontSize * NAME_TAG.iconWidth : 0;
    const textW = pieces.reduce((sum, p) => sum + p.w, 0);
    const w = Math.ceil(iconW + textW + NAME_TAG.paddingX * 2);
    this.canvas.width = w; // 크기 변경 시 컨텍스트 상태 초기화됨
    this.canvas.height = h;

    ctx.fillStyle = NAME_TAG.background;
    ctx.strokeStyle = NAME_TAG.border;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(2, 2, w - 4, h - 4, (h - 4) / 2);
    ctx.fill();
    ctx.stroke();

    let x = NAME_TAG.paddingX;
    if (this.icon === 'snowman') drawSnowmanIcon(ctx, x + iconW * 0.4, h / 2 + 2, NAME_TAG.fontSize);
    x += iconW;
    ctx.font = font;
    ctx.fillStyle = NAME_TAG.text;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const p of pieces) {
      ctx.fillText(p.str, x, h / 2 + 3);
      x += p.w;
    }

    // 캔버스 크기가 바뀌면 텍스처를 새로 만들어야 한다
    this.texture?.dispose();
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.material.map = this.texture;
    this.material.needsUpdate = true;

    this.sprite.scale.set((NAME_TAG.worldHeight * w) / h, NAME_TAG.worldHeight, 1);
    this.sprite.visible = true;
  }
}

/** 작은 눈사람 그림 (cx, cy = 가운데, size = 글자 크기) */
function drawSnowmanIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number): void {
  const body = size * 0.24;
  const head = size * 0.17;
  const bodyY = cy + size * 0.2;
  const headY = bodyY - body - head * 0.75;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, bodyY, body, 0, Math.PI * 2);
  ctx.arc(cx, headY, head, 0, Math.PI * 2);
  ctx.fill();
  // 목도리
  ctx.fillStyle = '#d8363c';
  ctx.fillRect(cx - head * 1.05, headY + head * 0.62, head * 2.1, head * 0.42);
  // 눈·코
  ctx.fillStyle = '#2a2230';
  for (const dx of [-0.38, 0.38]) {
    ctx.beginPath();
    ctx.arc(cx + head * dx, headY - head * 0.15, head * 0.14, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#f08a2c';
  ctx.beginPath();
  ctx.moveTo(cx, headY + head * 0.08);
  ctx.lineTo(cx + head * 0.7, headY + head * 0.22);
  ctx.lineTo(cx, headY + head * 0.36);
  ctx.fill();
}
