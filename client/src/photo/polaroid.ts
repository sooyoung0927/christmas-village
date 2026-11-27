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

/** 사진을 폴라로이드 프레임에 넣고 아래 여백에 인사말·닉네임·날짜·장소를 쓴다 */
export function composePolaroid(photo: HTMLCanvasElement, nickname: string, place: string, date = new Date()): HTMLCanvasElement {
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
  g.font = `${P.titleSize}px Jua, sans-serif`;
  g.fillText(P.title, c.width / 2, textTop + P.bottom * 0.4);
  g.fillStyle = P.metaColor;
  g.font = `${P.metaSize}px Jua, sans-serif`;
  g.fillText(`${nickname} · ${formatDate(date)} · ${place}`, c.width / 2, textTop + P.bottom * 0.72);
  return c;
}
