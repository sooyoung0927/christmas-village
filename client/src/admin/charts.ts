// 운영 대시보드용 작은 SVG 차트들 (외부 라이브러리 없이).
// 규칙(dataviz): 축 하나, 얇은 선 2px, 막대 24px 이하·끝만 둥글게, 흐린 격자, 글자는 글자색(계열 색 아님),
// 계열이 둘 이상이면 범례, 마우스를 올리면 값, 모든 차트에 "표로 보기".

const SVG_NS = 'http://www.w3.org/2000/svg';
const W = 640;
const PAD = { l: 48, r: 16, t: 12, b: 30 };

export interface Series {
  name: string;
  /** CSS 변수 이름 (--s1 …) */
  color: string;
}

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const e = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** 1,284 / 12.9K / 1.2M */
export function compact(v: number | null | undefined, digits = 1): string {
  if (v == null || !Number.isFinite(v)) return '–';
  const a = Math.abs(v);
  if (a >= 1e6) return `${(v / 1e6).toFixed(digits)}M`;
  if (a >= 1e4) return `${(v / 1e3).toFixed(digits)}K`;
  return Number.isInteger(v) ? v.toLocaleString('ko-KR') : v.toLocaleString('ko-KR', { maximumFractionDigits: digits });
}

/** 깔끔한 눈금 (0부터, 4칸 안팎) */
function niceTicks(max: number): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
  const ticks: number[] = [];
  for (let v = 0; v <= max + step * 0.001; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

// ── 마우스를 올리면 뜨는 작은 상자 (페이지에 하나)
let tip: HTMLDivElement | null = null;
function tooltip(): HTMLDivElement {
  if (!tip) {
    tip = el('div', 'viz-tip');
    tip.setAttribute('role', 'tooltip');
    document.body.append(tip);
  }
  return tip;
}
export function showTip(e: MouseEvent | PointerEvent, title: string, rows: { name: string; value: string; color?: string }[]): void {
  const t = tooltip();
  t.replaceChildren(el('div', 'viz-tip-title', title));
  for (const r of rows) {
    const row = el('div', 'viz-tip-row');
    if (r.color) {
      const key = el('span', 'viz-key');
      key.style.background = `var(${r.color})`;
      row.append(key);
    }
    row.append(el('span', 'viz-tip-name', r.name), el('span', 'viz-tip-value', r.value));
    t.append(row);
  }
  t.style.display = 'block';
  const x = Math.min(window.innerWidth - t.offsetWidth - 8, e.clientX + 14);
  const y = Math.min(window.innerHeight - t.offsetHeight - 8, e.clientY + 14);
  t.style.left = `${x}px`;
  t.style.top = `${y}px`;
}
export function hideTip(): void {
  if (tip) tip.style.display = 'none';
}

/** 범례 (계열이 둘 이상일 때) */
function legend(series: Series[]): HTMLElement {
  const box = el('div', 'viz-legend');
  for (const s of series) {
    const item = el('span', 'viz-legend-item');
    const key = el('span', 'viz-key');
    key.style.background = `var(${s.color})`;
    item.append(key, document.createTextNode(s.name));
    box.append(item);
  }
  return box;
}

/** 표로 보기 (접어 둔 표) */
export function tableView(headers: string[], rows: (string | number)[][], summary = '표로 보기'): HTMLElement {
  const d = el('details', 'viz-table');
  d.append(el('summary', undefined, summary));
  const wrap = el('div', 'table-wrap');
  wrap.append(dataTable(headers, rows));
  d.append(wrap);
  return d;
}

export function dataTable(headers: string[], rows: (string | number)[][]): HTMLTableElement {
  const table = el('table', 'data');
  const thead = el('thead');
  const tr = el('tr');
  for (const h of headers) tr.append(el('th', undefined, h));
  thead.append(tr);
  const tbody = el('tbody');
  for (const r of rows) {
    const row = el('tr');
    r.forEach((c, i) => row.append(el('td', i > 0 && typeof c === 'number' ? 'num' : undefined, typeof c === 'number' ? compact(c) : c)));
    tbody.append(row);
  }
  table.append(thead, tbody);
  return table;
}

function frame(height: number): { svg: SVGSVGElement; plotW: number; plotH: number } {
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${height}`, class: 'viz', role: 'img' });
  return { svg, plotW: W - PAD.l - PAD.r, plotH: height - PAD.t - PAD.b };
}

function yAxis(svg: SVGSVGElement, ticks: number[], yOf: (v: number) => number, fmt: (v: number) => string): void {
  for (const t of ticks) {
    const y = yOf(t);
    svg.append(svgEl('line', { x1: PAD.l, x2: W - PAD.r, y1: y, y2: y, class: 'viz-grid' }));
    const label = svgEl('text', { x: PAD.l - 8, y: y + 4, 'text-anchor': 'end', class: 'viz-axis' });
    label.textContent = fmt(t);
    svg.append(label);
  }
}

/** 빈 차트 자리 (데이터가 아직 없을 때) */
export function emptyNote(text: string): HTMLElement {
  return el('div', 'viz-empty', text);
}

// ───────────────────────────── 선 그래프 (시간 흐름)

export interface LinePoint {
  x: number;
  values: (number | null)[];
}

export function lineChart(o: {
  series: Series[];
  points: LinePoint[];
  xLabel: (x: number) => string;
  /** 눈금용 짧은 x 표시 */
  xTick?: (x: number) => string;
  yFormat?: (v: number) => string;
  height?: number;
  ariaLabel: string;
}): HTMLElement {
  const box = el('div', 'viz-box');
  if (o.points.length === 0) {
    box.append(emptyNote('아직 기록이 없어요'));
    return box;
  }
  const height = o.height ?? 220;
  const { svg, plotW, plotH } = frame(height);
  svg.setAttribute('aria-label', o.ariaLabel);
  const fmt = o.yFormat ?? ((v: number) => compact(v));
  const xs = o.points.map((p) => p.x);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const max = Math.max(1, ...o.points.flatMap((p) => p.values.filter((v): v is number => v != null)));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];
  const xOf = (x: number) => PAD.l + (x1 === x0 ? plotW / 2 : ((x - x0) / (x1 - x0)) * plotW);
  const yOf = (v: number) => PAD.t + plotH - (v / top) * plotH;
  yAxis(svg, ticks, yOf, fmt);
  // x 눈금: 처음·가운데·끝
  const xt = o.xTick ?? o.xLabel;
  const idx = [...new Set([0, Math.floor((o.points.length - 1) / 2), o.points.length - 1])];
  for (const i of idx) {
    const t = svgEl('text', { x: xOf(o.points[i].x), y: height - 8, 'text-anchor': i === 0 ? 'start' : i === o.points.length - 1 ? 'end' : 'middle', class: 'viz-axis' });
    t.textContent = xt(o.points[i].x);
    svg.append(t);
  }
  o.series.forEach((s, si) => {
    // 값이 없는 곳은 끊어서 그린다
    let d = '';
    let pen = false;
    for (const p of o.points) {
      const v = p.values[si];
      if (v == null) {
        pen = false;
        continue;
      }
      d += `${pen ? 'L' : 'M'}${xOf(p.x).toFixed(1)},${yOf(v).toFixed(1)}`;
      pen = true;
    }
    if (si === 0 && o.series.length === 1) {
      // 한 계열이면 아래를 옅게 채운다
      const first = o.points.find((p) => p.values[0] != null);
      const last = [...o.points].reverse().find((p) => p.values[0] != null);
      if (first && last) svg.append(svgEl('path', { d: `${d}L${xOf(last.x)},${yOf(0)}L${xOf(first.x)},${yOf(0)}Z`, class: 'viz-area', style: `fill: var(${s.color})` }));
    }
    svg.append(svgEl('path', { d, class: 'viz-line', style: `stroke: var(${s.color})` }));
    // 끝점 표시
    const last = [...o.points].reverse().find((p) => p.values[si] != null);
    if (last) svg.append(svgEl('circle', { cx: xOf(last.x), cy: yOf(last.values[si]!), r: 4, class: 'viz-dot', style: `fill: var(${s.color})` }));
  });
  // 십자선 + 툴팁
  const cross = svgEl('line', { y1: PAD.t, y2: PAD.t + plotH, class: 'viz-cross', visibility: 'hidden' });
  svg.append(cross);
  const hit = svgEl('rect', { x: PAD.l, y: PAD.t, width: plotW, height: plotH, fill: 'transparent' });
  hit.addEventListener('pointermove', (e) => {
    const r = svg.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * W;
    let best = o.points[0];
    for (const p of o.points) if (Math.abs(xOf(p.x) - sx) < Math.abs(xOf(best.x) - sx)) best = p;
    cross.setAttribute('x1', String(xOf(best.x)));
    cross.setAttribute('x2', String(xOf(best.x)));
    cross.setAttribute('visibility', 'visible');
    showTip(e, o.xLabel(best.x), o.series.map((s, i) => ({ name: s.name, value: best.values[i] == null ? '–' : fmt(best.values[i]!), color: s.color })));
  });
  hit.addEventListener('pointerleave', () => {
    cross.setAttribute('visibility', 'hidden');
    hideTip();
  });
  svg.append(hit);
  if (o.series.length > 1) box.append(legend(o.series));
  box.append(svg);
  box.append(tableView([' ', ...o.series.map((s) => s.name)], o.points.map((p) => [o.xLabel(p.x), ...p.values.map((v) => (v == null ? '–' : fmt(v)))])));
  return box;
}

// ───────────────────────────── 세로 막대 (구간·범주 비교, 묶음 또는 쌓기)

export function columnChart(o: {
  categories: string[];
  series: Series[];
  /** values[계열][범주] */
  values: (number | null)[][];
  stacked?: boolean;
  yFormat?: (v: number) => string;
  height?: number;
  ariaLabel: string;
}): HTMLElement {
  const box = el('div', 'viz-box');
  const all = o.values.flat().filter((v): v is number => v != null);
  if (o.categories.length === 0 || all.length === 0) {
    box.append(emptyNote('아직 기록이 없어요'));
    return box;
  }
  const height = o.height ?? 220;
  const { svg, plotW, plotH } = frame(height);
  svg.setAttribute('aria-label', o.ariaLabel);
  const fmt = o.yFormat ?? ((v: number) => compact(v));
  const sums = o.categories.map((_, ci) => o.values.reduce((s, row) => s + (row[ci] ?? 0), 0));
  const max = Math.max(1, ...(o.stacked ? sums : all));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];
  const yOf = (v: number) => PAD.t + plotH - (v / top) * plotH;
  yAxis(svg, ticks, yOf, fmt);
  const band = plotW / o.categories.length;
  const groupN = o.stacked ? 1 : o.series.length;
  const barW = Math.min(24, (band * 0.7) / groupN);
  const GAP = 2;
  o.categories.forEach((cat, ci) => {
    const cx = PAD.l + band * ci + band / 2;
    let stackBase = 0;
    o.series.forEach((s, si) => {
      const v = o.values[si][ci];
      if (v == null || v <= 0) return;
      const x = o.stacked ? cx - barW / 2 : cx - (groupN * barW + (groupN - 1) * GAP) / 2 + si * (barW + GAP);
      const y0 = yOf(stackBase);
      const y1 = yOf(stackBase + v);
      const h = Math.max(1, y0 - y1 - (o.stacked && stackBase > 0 ? GAP : 0));
      const isTop = !o.stacked || si === o.series.length - 1 || o.values.slice(si + 1).every((row) => !row[ci]);
      // 끝만 둥글게(4px), 바닥은 각지게
      const r = isTop ? Math.min(4, barW / 2, h) : 0;
      const yTop = y0 - h - (o.stacked && stackBase > 0 ? GAP : 0);
      const d = `M${x},${yTop + h}V${yTop + r}Q${x},${yTop} ${x + r},${yTop}H${x + barW - r}Q${x + barW},${yTop} ${x + barW},${yTop + r}V${yTop + h}Z`;
      const bar = svgEl('path', { d, class: 'viz-bar', style: `fill: var(${s.color})` });
      bar.addEventListener('pointermove', (e) =>
        showTip(e, cat, o.series.map((ss, i) => ({ name: ss.name, value: o.values[i][ci] == null ? '–' : fmt(o.values[i][ci]!), color: ss.color }))),
      );
      bar.addEventListener('pointerleave', hideTip);
      svg.append(bar);
      void y1;
      stackBase += v;
    });
    const label = svgEl('text', { x: cx, y: height - 8, 'text-anchor': 'middle', class: 'viz-axis' });
    label.textContent = cat;
    svg.append(label);
  });
  if (o.series.length > 1) box.append(legend(o.series));
  box.append(svg);
  box.append(tableView([' ', ...o.series.map((s) => s.name)], o.categories.map((c, ci) => [c, ...o.series.map((_, si) => (o.values[si][ci] == null ? '–' : fmt(o.values[si][ci]!)))])));
  return box;
}

// ───────────────────────────── 가로 막대 (항목 순위)

export function hbarChart(o: { items: { label: string; value: number }[]; color: string; ariaLabel: string; unit?: string }): HTMLElement {
  const box = el('div', 'viz-box');
  const items = o.items.filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
  if (!items.length) {
    box.append(emptyNote('아직 기록이 없어요'));
    return box;
  }
  const max = Math.max(...items.map((i) => i.value));
  const list = el('div', 'hbar-list');
  list.setAttribute('role', 'img');
  list.setAttribute('aria-label', o.ariaLabel);
  for (const it of items) {
    const row = el('div', 'hbar-row');
    const track = el('div', 'hbar-track');
    const bar = el('div', 'hbar-bar');
    bar.style.width = `${Math.max(1.5, (it.value / max) * 100)}%`;
    bar.style.background = `var(${o.color})`;
    track.append(bar);
    row.append(el('span', 'hbar-label', it.label), track, el('span', 'hbar-value', `${compact(it.value)}${o.unit ?? ''}`));
    list.append(row);
  }
  box.append(list);
  return box;
}

// ───────────────────────────── 숫자 타일, 미터

export function statTile(label: string, value: string, sub?: string, status?: 'good' | 'warning' | 'critical'): HTMLElement {
  const t = el('div', 'tile');
  t.append(el('div', 'tile-label', label));
  const v = el('div', 'tile-value', value);
  t.append(v);
  if (status) {
    // 상태는 색만으로 알리지 않는다: 아이콘 + 글자
    const s = el('div', `tile-status ${status}`, status === 'good' ? '● 정상' : status === 'warning' ? '▲ 주의' : '■ 위험');
    t.append(s);
  }
  if (sub) t.append(el('div', 'tile-sub', sub));
  return t;
}

/** 한도 대비 사용량 막대: 70% 넘으면 주의, 90% 넘으면 위험 */
export function meter(label: string, used: number, limit: number, note?: string): HTMLElement {
  const pct = limit > 0 ? (used / limit) * 100 : 0;
  const level = pct >= 90 ? 'critical' : pct >= 70 ? 'warning' : 'good';
  const box = el('div', 'meter');
  const head = el('div', 'meter-head');
  head.append(el('span', undefined, label), el('span', 'meter-num', `${compact(used)} / ${compact(limit)} (${pct.toFixed(1)}%)`));
  const track = el('div', `meter-track ${level}`);
  const fill = el('div', 'meter-fill');
  fill.style.width = `${Math.min(100, Math.max(0.5, pct))}%`;
  track.append(fill);
  box.append(head, track);
  const st = el('div', `meter-status ${level}`, level === 'good' ? '● 여유' : level === 'warning' ? '▲ 70% 넘음' : '■ 90% 넘음');
  box.append(st);
  if (note) box.append(el('div', 'meter-note', note));
  return box;
}

/** 업타임 띠: 점검 한 번 = 칸 하나 (정상/실패) */
export function uptimeStrip(checks: { ts: number; ok: number; note: string | null; d1_ms: number | null; do_ms: number | null }[], fmtTime: (ms: number) => string): HTMLElement {
  const box = el('div', 'viz-box');
  if (!checks.length) {
    box.append(emptyNote('아직 점검 기록이 없어요 (배포 후 5분마다 쌓여요)'));
    return box;
  }
  const strip = el('div', 'uptime-strip');
  strip.setAttribute('role', 'img');
  strip.setAttribute('aria-label', `최근 점검 ${checks.length}번 중 실패 ${checks.filter((c) => !c.ok).length}번`);
  for (const c of checks) {
    const cell = el('span', c.ok ? 'up ok' : 'up fail');
    cell.addEventListener('pointermove', (e) =>
      showTip(e, fmtTime(c.ts), [
        { name: '상태', value: c.ok ? '정상' : '실패' },
        { name: 'DB', value: c.d1_ms == null ? '–' : `${c.d1_ms}ms` },
        { name: '광장', value: c.do_ms == null ? '–' : `${c.do_ms}ms` },
        ...(c.note ? [{ name: '메모', value: c.note }] : []),
      ]),
    );
    cell.addEventListener('pointerleave', hideTip);
    strip.append(cell);
  }
  const legendBox = el('div', 'viz-legend');
  legendBox.append(el('span', 'viz-legend-item up-key ok', '정상'), el('span', 'viz-legend-item up-key fail', '실패'));
  box.append(strip, legendBox);
  return box;
}
