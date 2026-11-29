import { CANVAS_FONT } from '../i18n';
import * as THREE from 'three';
import type { Wish } from '../../../shared/wish';
import { MEMO, WISH_PAPER } from '../constants';

const FONT_FAMILY = `${CANVAS_FONT}, 'Apple SD Gothic Neo', 'Malgun Gothic'`;
const TEXT_COLOR = '#5a3a22';

/** 폭에 맞춰 글자 단위로 줄바꿈 (한글은 띄어쓰기 없이도 끊어야 해서 글자 단위) */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = '';
  let truncated = false;
  for (const ch of [...text]) {
    if (line && ctx.measureText(line + ch).width > maxWidth) {
      lines.push(line);
      if (lines.length === maxLines) {
        truncated = true; // 이 글자부터는 자리가 없다
        line = '';
        break;
      }
      line = ch === ' ' ? '' : ch;
    } else {
      line += ch;
    }
  }
  if (line) lines.push(line);
  if (truncated) {
    let last = lines[lines.length - 1];
    while (last && ctx.measureText(last + '…').width > maxWidth) last = [...last].slice(0, -1).join('');
    lines[lines.length - 1] = last + '…';
  }
  return lines;
}

function draw(ctx: CanvasRenderingContext2D, wish: Wish): void {
  const { canvasWidth: w, canvasHeight: h, padding: p, fontSize, lineHeight, maxLines } = MEMO;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = WISH_PAPER[wish.color].css;
  ctx.beginPath();
  ctx.roundRect(2, 2, w - 4, h - 4, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90, 58, 34, 0.18)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = TEXT_COLOR;
  ctx.textBaseline = 'top';
  ctx.font = `${fontSize}px ${FONT_FAMILY}`;
  const lines = wrap(ctx, wish.content, w - p * 2, maxLines);
  lines.forEach((l, i) => ctx.fillText(l, p, p + i * lineHeight));

  ctx.font = `${Math.round(fontSize * 0.8)}px ${FONT_FAMILY}`;
  ctx.textAlign = 'right';
  ctx.globalAlpha = 0.75;
  ctx.fillText(`${wish.isPrivate ? '🔒 ' : ''}- ${wish.nickname}`, w - p, h - p - fontSize * 0.8);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

let fontReady: Promise<unknown> | null = null;

/** 메모지 텍스처. 웹폰트가 늦게 오면 다시 그린다. */
export function createMemoTexture(wish: Wish): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = MEMO.canvasWidth * MEMO.canvasScale;
  canvas.height = MEMO.canvasHeight * MEMO.canvasScale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(MEMO.canvasScale, MEMO.canvasScale);
  draw(ctx, wish);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  fontReady ??= document.fonts?.load(`${MEMO.fontSize}px Jua`) ?? Promise.resolve();
  fontReady.then(() => {
    draw(ctx, wish);
    tex.needsUpdate = true;
  });
  return tex;
}
