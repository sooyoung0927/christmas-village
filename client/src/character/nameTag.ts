import { CANVAS_FONT } from '../i18n';
import * as THREE from 'three';
import { NAME_TAG } from '../constants';

const FONT_FAMILY = `${CANVAS_FONT}, 'Apple SD Gothic Neo', 'Malgun Gothic'`;

/** 머리 위 닉네임 말풍선. 캔버스 텍스처 스프라이트라 항상 카메라를 향한다. */
export class NameTag {
  readonly sprite: THREE.Sprite;
  private readonly material: THREE.SpriteMaterial;
  private readonly canvas = document.createElement('canvas');
  private texture: THREE.CanvasTexture | null = null;
  private text = '';

  constructor() {
    this.material = new THREE.SpriteMaterial({ transparent: true, depthWrite: false });
    this.sprite = new THREE.Sprite(this.material);
    this.sprite.center.set(0.5, 0);
    this.sprite.renderOrder = 10;
    this.sprite.visible = false;
    // 웹폰트가 늦게 오면 다시 그린다
    document.fonts?.load(`${NAME_TAG.fontSize}px Jua`).then(() => this.draw());
  }

  /** 다른 물체에 가려지지 않고 항상 보이게 (눈꽃이처럼 뒤에 게시판·트리가 붙어 있는 경우) */
  setAlwaysOnTop(on: boolean): void {
    this.material.depthTest = !on;
    this.sprite.renderOrder = on ? 20 : 10;
  }

  setText(text: string): void {
    if (text === this.text) return;
    this.text = text;
    this.draw();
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
    ctx.font = font;
    const h = NAME_TAG.canvasHeight;
    const w = Math.ceil(ctx.measureText(this.text).width + NAME_TAG.paddingX * 2);
    this.canvas.width = w; // 크기 변경 시 컨텍스트 상태 초기화됨
    this.canvas.height = h;

    ctx.fillStyle = NAME_TAG.background;
    ctx.strokeStyle = NAME_TAG.border;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(2, 2, w - 4, h - 4, (h - 4) / 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = font;
    ctx.fillStyle = NAME_TAG.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.text, w / 2, h / 2 + 3);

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
