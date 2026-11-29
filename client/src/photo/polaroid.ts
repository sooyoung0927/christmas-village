import { CANVAS_FONT } from '../i18n';
import { PHOTO } from '../constants';

/** 렌더러 캔버스 가운데를 정사각형으로 잘라 복사한다 (렌더 직후 같은 프레임에 호출해야 내용이 남아 있다) */
export function grabSquare(source: HTMLCanvasElement): HTMLCanvasElement {
  const w = source.width;
  const h = source.height;
  const side = Math.min(w, h);
  const out = document.createElement('canvas');
  out.width = out.height = Math.min(side, PHOTO.polaroid.maxPhotoPixels);
  out.getContext('2d')!.drawImage(source, (w - side) / 2, (h - side) / 2, side, side, 0, 0, out.width, out.height);
  return out;
}

function formatDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}`;
}

/** 사진을 폴라로이드 프레임에 넣고 아래 여백에 인사말·닉네임(여럿이면 '가 · 나')·날짜를 쓴다 */
export function composePolaroid(photo: HTMLCanvasElement, nickname: string, date = new Date()): HTMLCanvasElement {
  const P = PHOTO.polaroid;
  const inner = P.width - P.border * 2;
  const c = document.createElement('canvas');
  c.width = P.width;
  c.height = P.border + inner + P.bottom;
  const g = c.getContext('2d')!;

  g.fillStyle = P.paper;
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(photo, P.border, P.border, inner, inner);
  // 사진 가장자리 얇은 그림자
  g.strokeStyle = 'rgba(90, 58, 34, 0.15)';
  g.lineWidth = 2;
  g.strokeRect(P.border, P.border, inner, inner);

  const textTop = P.border + inner;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = P.titleColor;
  g.font = `${P.titleSize}px ${CANVAS_FONT}`;
  g.fillText(P.title, c.width / 2, textTop + P.bottom * 0.4);
  g.fillStyle = P.metaColor;
  // 여럿이 찍으면 이름이 길어지므로 폭에 맞게 글자를 줄인다
  const meta = `${nickname} · ${formatDate(date)}`;
  let size: number = P.metaSize;
  g.font = `${size}px ${CANVAS_FONT}`;
  const maxW = c.width - P.border * 2;
  const w = g.measureText(meta).width;
  if (w > maxW) size = Math.max(16, Math.floor((size * maxW) / w));
  g.font = `${size}px ${CANVAS_FONT}`;
  g.fillText(meta, c.width / 2, textTop + P.bottom * 0.72);
  return c;
}
