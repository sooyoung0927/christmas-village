import { CANVAS_FONT, type Key, t } from '../i18n';
import './cookie.css';
import { COOKIE } from '../constants';

type ShapeId = (typeof COOKIE.shapes)[number]['id'];
type Op = { kind: 'icing'; color: string; width: number; points: [number, number][] } | { kind: 'candy'; color: string; x: number; y: number };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** 쿠키 모양 (그림판 좌표 0~size). Path2D의 하위 경로는 모두 같은 방향이라 nonzero로 합쳐진다 */
function shapePath(id: ShapeId, s: number): Path2D {
  const p = new Path2D();
  const u = (v: number) => v * s;
  switch (id) {
    case 'man': {
      p.arc(u(0.5), u(0.22), u(0.13), 0, Math.PI * 2);
      p.roundRect(u(0.33), u(0.3), u(0.34), u(0.36), u(0.1));
      // 팔 (살짝 들어 올린)
      const arm = (cx: number, ang: number) => {
        const m = new DOMMatrix().translate(u(cx), u(0.4)).rotate(ang);
        const a = new Path2D();
        a.roundRect(-u(0.15), -u(0.055), u(0.3), u(0.11), u(0.055));
        p.addPath(a, m);
      };
      arm(0.24, -18);
      arm(0.76, 18);
      const leg = (cx: number, ang: number) => {
        const m = new DOMMatrix().translate(u(cx), u(0.74)).rotate(ang);
        const a = new Path2D();
        a.roundRect(-u(0.065), -u(0.14), u(0.13), u(0.28), u(0.065));
        p.addPath(a, m);
      };
      leg(0.41, 12);
      leg(0.59, -12);
      break;
    }
    case 'star': {
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 ? 0.2 : 0.42;
        const x = u(0.5 + Math.cos(a) * r);
        const y = u(0.53 + Math.sin(a) * r);
        if (i) p.lineTo(x, y);
        else p.moveTo(x, y);
      }
      p.closePath();
      break;
    }
    case 'tree': {
      const tier = (top: number, half: number, h: number) => {
        p.moveTo(u(0.5), u(top));
        p.lineTo(u(0.5 + half), u(top + h));
        p.lineTo(u(0.5 - half), u(top + h));
        p.closePath();
      };
      tier(0.08, 0.2, 0.3);
      tier(0.24, 0.28, 0.32);
      tier(0.42, 0.36, 0.34);
      p.rect(u(0.43), u(0.76), u(0.14), u(0.14));
      break;
    }
    case 'heart': {
      p.moveTo(u(0.5), u(0.86));
      p.bezierCurveTo(u(0.12), u(0.6), u(0.06), u(0.34), u(0.24), u(0.2));
      p.bezierCurveTo(u(0.38), u(0.1), u(0.5), u(0.2), u(0.5), u(0.3));
      p.bezierCurveTo(u(0.5), u(0.2), u(0.62), u(0.1), u(0.76), u(0.2));
      p.bezierCurveTo(u(0.94), u(0.34), u(0.88), u(0.6), u(0.5), u(0.86));
      p.closePath();
      break;
    }
  }
  return p;
}

/** 구운 쿠키 + 그동안 꾸민 것들을 그린다 */
function drawCookie(g: CanvasRenderingContext2D, shape: ShapeId, ops: Op[]): void {
  const s = COOKIE.canvasSize;
  const D = COOKIE.dough;
  const path = shapePath(shape, s);
  g.clearRect(0, 0, s, s);

  // 노릇한 가장자리: 굵은 선을 먼저 긋고 그 위를 반죽으로 채운다
  // (팔·다리·머리가 겹치는 안쪽 이음매엔 선이 남지 않고 바깥 테두리만 보인다)
  g.save();
  g.shadowColor = 'rgba(60, 30, 10, 0.35)';
  g.shadowBlur = s * 0.03;
  g.shadowOffsetY = s * 0.012;
  g.lineJoin = 'round';
  g.lineWidth = s * 0.04;
  g.strokeStyle = D.edge;
  g.stroke(path);
  g.restore();
  const grad = g.createRadialGradient(s * 0.45, s * 0.4, s * 0.05, s * 0.5, s * 0.5, s * 0.55);
  grad.addColorStop(0, D.light);
  grad.addColorStop(1, D.dark);
  g.fillStyle = grad;
  g.fill(path);

  // 아이싱·사탕은 쿠키 밖으로 넘치지 않게
  g.save();
  g.clip(path);
  // 반죽 결 (모양마다 같은 무늬)
  g.fillStyle = 'rgba(90, 45, 15, 0.18)';
  for (let i = 0; i < 40; i++) {
    const x = ((i * 97) % 100) / 100;
    const y = ((i * 61 + 13) % 100) / 100;
    g.beginPath();
    g.arc(x * s, y * s, s * 0.006, 0, Math.PI * 2);
    g.fill();
  }
  for (const op of ops) {
    if (op.kind === 'icing') {
      g.lineCap = g.lineJoin = 'round';
      g.lineWidth = op.width;
      g.strokeStyle = op.color;
      g.shadowColor = 'rgba(60, 30, 10, 0.3)';
      g.shadowBlur = 3;
      g.shadowOffsetY = 2;
      g.beginPath();
      op.points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      if (op.points.length === 1) g.lineTo(op.points[0][0] + 0.1, op.points[0][1]);
      g.stroke();
      g.shadowColor = 'transparent';
      // 반짝이는 윗면
      g.lineWidth = op.width * 0.3;
      g.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      g.stroke();
    } else {
      const r = COOKIE.candyRadius;
      g.shadowColor = 'rgba(60, 30, 10, 0.35)';
      g.shadowBlur = 4;
      g.shadowOffsetY = 3;
      g.fillStyle = op.color;
      g.beginPath();
      g.arc(op.x, op.y, r, 0, Math.PI * 2);
      g.fill();
      g.shadowColor = 'transparent';
      g.fillStyle = 'rgba(255, 255, 255, 0.55)';
      g.beginPath();
      g.arc(op.x - r * 0.35, op.y - r * 0.35, r * 0.3, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.restore();
}

export interface CookieDecoratorOptions {
  /** 다 꾸민 쿠키 (배경 투명, 정사각형) */
  onDone(cookie: HTMLCanvasElement): void;
  onCancel(): void;
}

/** 진저브레드 쿠키 꾸미기: 모양 고르기 → 아이싱 그리기 / 사탕 붙이기 → 완성 */
export function openCookieDecorator(o: CookieDecoratorOptions): void {
  const layer = el('div', 'ob-layer');
  const card = el('div', 'card ob-card cookie-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', t('cookie.aria'));
  card.append(el('h2', 'ob-title', t('cookie.title')));

  // 모양
  let shape: ShapeId = COOKIE.shapes[0].id;
  const shapeRow = el('div', 'cookie-row');
  const shapeBtns = COOKIE.shapes.map((sh) => {
    const b = el('button', 'cookie-chip');
    b.type = 'button';
    b.append(el('span', 'cookie-chip-icon', sh.icon), el('span', '', t(`cookie.shape.${sh.id}`)));
    b.addEventListener('click', () => {
      // 꾸민 건 그대로 두고 모양만 바꾼다 (새 모양 밖으로 나간 부분은 안 보임)
      shape = sh.id;
      refresh();
    });
    shapeRow.append(b);
    return { b, id: sh.id };
  });

  // 그림판
  const canvas = el('canvas', 'cookie-canvas');
  canvas.width = canvas.height = COOKIE.canvasSize;
  const g = canvas.getContext('2d')!;
  const ops: Op[] = [];

  // 도구: 아이싱 색 5개 + 사탕
  let tool: { kind: 'icing'; color: string } | { kind: 'candy' } = { kind: 'icing', color: COOKIE.icing[0].css };
  const toolRow = el('div', 'cookie-row cookie-tools');
  const toolBtns: { b: HTMLButtonElement; match: () => boolean }[] = [];
  for (const [ii, ic] of COOKIE.icing.entries()) {
    const b = el('button', 'cookie-color');
    b.type = 'button';
    b.style.background = ic.css;
    b.setAttribute('aria-label', t('cookie.icingColor', { color: t(`cookie.color.${ii}` as Key) }));
    b.addEventListener('click', () => {
      tool = { kind: 'icing', color: ic.css };
      refresh();
    });
    toolRow.append(b);
    toolBtns.push({ b, match: () => tool.kind === 'icing' && tool.color === ic.css });
  }
  const candy = el('button', 'cookie-chip cookie-candy');
  candy.type = 'button';
  candy.append(el('span', 'cookie-chip-icon', '🍬'), el('span', '', t('cookie.candy')));
  candy.addEventListener('click', () => {
    tool = { kind: 'candy' };
    refresh();
  });
  toolRow.append(candy);
  toolBtns.push({ b: candy, match: () => tool.kind === 'candy' });

  // 아이싱 굵기 (사탕을 고르고 있어도 바꿀 수 있고, 바꾸면 아이싱으로 돌아온다)
  let icingWidth: number = COOKIE.defaultIcingWidth;
  let lastIcingColor: string = COOKIE.icing[0].css;
  const widthRow = el('div', 'cookie-row cookie-widths');
  const widthBtns = COOKIE.icingWidths.map((w, wi) => {
    const wLabel = t(`cookie.width.${wi}` as Key);
    const b = el('button', 'cookie-chip cookie-width');
    b.type = 'button';
    const dot = el('span', 'cookie-width-dot');
    dot.style.width = dot.style.height = `${Math.round(w.width * 0.75) + 2}px`;
    b.append(dot, el('span', '', wLabel));
    b.setAttribute('aria-label', t('cookie.icingWidth', { w: wLabel }));
    b.addEventListener('click', () => {
      icingWidth = w.width;
      if (tool.kind === 'candy') tool = { kind: 'icing', color: lastIcingColor };
      refresh();
    });
    widthRow.append(b);
    return { b, width: w.width };
  });

  const hint = el('p', 'cookie-hint');
  const editRow = el('div', 'cookie-row');
  const undo = el('button', 'btn btn-secondary cookie-small', t('cookie.undo'));
  const clear = el('button', 'btn btn-secondary cookie-small', t('cookie.clear'));
  undo.type = clear.type = 'button';
  editRow.append(undo, clear);

  const actions = el('div', 'ob-actions');
  const cancel = el('button', 'btn btn-secondary', t('common.cancel'));
  const done = el('button', 'btn btn-primary', t('cookie.done'));
  cancel.type = done.type = 'button';
  actions.append(cancel, done);

  card.append(shapeRow, canvas, toolRow, widthRow, hint, editRow, actions);
  layer.append(card);
  document.body.append(layer);

  function refresh(): void {
    drawCookie(g, shape, ops);
    for (const s of shapeBtns) s.b.classList.toggle('active', s.id === shape);
    for (const t of toolBtns) t.b.classList.toggle('active', t.match());
    if (tool.kind === 'icing') lastIcingColor = tool.color;
    for (const w of widthBtns) {
      w.b.classList.toggle('active', tool.kind === 'icing' && w.width === icingWidth);
      (w.b.firstElementChild as HTMLElement).style.background = lastIcingColor;
    }
    hint.textContent = tool.kind === 'candy' ? t('cookie.hintCandy') : t('cookie.hintIcing');
    undo.disabled = clear.disabled = ops.length === 0;
  }

  // 그리기: 화면 좌표 → 그림판 좌표
  const toCanvas = (e: PointerEvent): [number, number] => {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * canvas.width, ((e.clientY - r.top) / r.height) * canvas.height];
  };
  let drawing: Op | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const [x, y] = toCanvas(e);
    if (tool.kind === 'candy') {
      const colors = COOKIE.candyColors;
      ops.push({ kind: 'candy', color: colors[ops.filter((op) => op.kind === 'candy').length % colors.length], x, y });
      refresh();
      return;
    }
    canvas.setPointerCapture(e.pointerId);
    drawing = { kind: 'icing', color: tool.color, width: icingWidth, points: [[x, y]] };
    ops.push(drawing);
    refresh();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing || drawing.kind !== 'icing') return;
    const [x, y] = toCanvas(e);
    const last = drawing.points[drawing.points.length - 1];
    if (Math.hypot(x - last[0], y - last[1]) < 3) return;
    drawing.points.push([x, y]);
    drawCookie(g, shape, ops);
  });
  const end = () => {
    drawing = null;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  undo.addEventListener('click', () => {
    ops.pop();
    refresh();
  });
  clear.addEventListener('click', () => {
    ops.length = 0;
    refresh();
  });
  cancel.addEventListener('click', () => {
    layer.remove();
    o.onCancel();
  });
  done.addEventListener('click', () => {
    layer.remove();
    o.onDone(canvas);
  });
  refresh();
}

function formatDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}`;
}

/** 결과 카드: 종이 위 접시에 쿠키, 위에 제목, 아래에 닉네임·날짜 */
export function composeCookieCard(cookie: HTMLCanvasElement, nickname: string, date = new Date()): HTMLCanvasElement {
  const K = COOKIE.card;
  const c = document.createElement('canvas');
  c.width = K.width;
  c.height = K.height;
  const g = c.getContext('2d')!;
  g.fillStyle = K.paper;
  g.fillRect(0, 0, c.width, c.height);

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = K.title;
  g.font = `${K.titleFont}px ${CANVAS_FONT}`;
  [t('cookie.card.0'), t('cookie.card.1')].forEach((line, i) => g.fillText(line, c.width / 2, K.titleTop + i * K.titleLineGap));

  // 접시
  const cx = c.width / 2;
  const cy = K.plateY;
  g.save();
  g.shadowColor = 'rgba(90, 58, 34, 0.25)';
  g.shadowBlur = 24;
  g.shadowOffsetY = 10;
  g.fillStyle = K.plate;
  g.beginPath();
  g.ellipse(cx, cy, 300, 280, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
  g.strokeStyle = 'rgba(200, 32, 47, 0.35)';
  g.lineWidth = 8;
  g.beginPath();
  g.ellipse(cx, cy, 270, 250, 0, 0, Math.PI * 2);
  g.stroke();
  const side = 470;
  g.drawImage(cookie, cx - side / 2, cy - side / 2, side, side);

  g.fillStyle = K.meta;
  let size = 32;
  const meta = `${nickname} · ${formatDate(date)}`;
  g.font = `${size}px ${CANVAS_FONT}`;
  const w = g.measureText(meta).width;
  if (w > c.width - 60) size = Math.max(18, Math.floor((size * (c.width - 60)) / w));
  g.font = `${size}px ${CANVAS_FONT}`;
  g.fillText(meta, c.width / 2, c.height - 90);
  return c;
}
