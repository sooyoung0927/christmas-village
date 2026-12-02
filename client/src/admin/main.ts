import './admin.css';
import { OWNER_KEY_HEADER } from '../../../shared/wish';
import { columnChart, compact, dataTable, el, emptyNote, hbarChart, lineChart, meter, statTile, tableView, uptimeStrip, type Series } from './charts';

// 주인장 전용 운영 대시보드 (/admin). 데이터는 GET /api/admin/metrics (주인장 비밀번호 헤더 필요).

const KEY_STORAGE = 'cv.ownerKey';
const REFRESH_MS = 60_000;
const RANGES = [
  { days: 1, label: '오늘·24시간' },
  { days: 7, label: '7일' },
  { days: 30, label: '30일' },
  { days: 90, label: '90일' },
];

/* eslint-disable @typescript-eslint/no-explicit-any */
type Metrics = any;

const DEVICE_NAME: Record<string, string> = { d: '컴퓨터', m: '폰', bot: '부하 테스트 봇' };
const DEVICE_COLOR: Record<string, string> = { d: '--s1', m: '--s2', bot: '--s3' };
const FEATURE_NAME: Record<string, string> = {
  wish: '소원 걸기',
  wishEdit: '소원 고치기',
  wishBoard: '소원 게시판 열기',
  snowball: '눈덩이 게임 시작',
  snowballFinished: '눈덩이 게임 완료',
  letter: '미래의 나에게 편지',
  report: '소원 신고',
  photo: '사진 찍기',
  ferris: '대관람차',
  carousel: '회전목마',
  piano: '바닥 피아노 (음)',
  vending: '자판기 음료',
  cookie: '쿠키 꾸미기',
  burn: '걱정 태우기',
  rest: '벤치 불멍',
  map: '지도 열기',
  teleport: '지도 순간이동',
  gift: '숨은 선물 찾기',
  npc: '눈꽃이 대화',
  wave: '손 흔들기',
  invite: '초대 링크 공유',
};

const kst = (ms: number, withDate = true) =>
  new Date(ms).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', ...(withDate ? { month: 'numeric', day: 'numeric' } : {}), hour: '2-digit', minute: '2-digit', hour12: false });
const ms = (v: number | null | undefined) => (v == null ? '–' : `${compact(v)}ms`);
const pct = (v: number | null | undefined) => (v == null ? '–' : `${v}%`);
const signed = (v: number | null | undefined) => (v == null ? '–' : `${v > 0 ? '+' : ''}${v}%`);

/** 부하 테스트 "버틴 인원" 기준 (scripts/loadtest.mjs 와 같은 값) */
const SUSTAIN_P95_MS = 200;
/** 처음부터 이어서 "모든 봇 접속 + p95 < 기준"을 지킨 마지막 단계의 봇 수 */
function sustained(steps: any[]): number {
  let ok = 0;
  for (const s of steps) {
    if (s.online >= s.bots && s.rttMs?.p95 != null && s.rttMs.p95 < SUSTAIN_P95_MS) ok = s.bots;
    else break;
  }
  return ok;
}

let days = 7;
let timer = 0;
const app = document.getElementById('admin')!;

function getKey(): string | null {
  try {
    return localStorage.getItem(KEY_STORAGE);
  } catch {
    return null;
  }
}

async function load(key: string): Promise<Metrics | 'forbidden' | 'locked' | 'error'> {
  try {
    const r = await fetch(`/api/admin/metrics?days=${days}`, { headers: { [OWNER_KEY_HEADER]: key } });
    if (r.status === 403) return 'forbidden';
    if (r.status === 429) return 'locked';
    if (!r.ok) return 'error';
    return await r.json();
  } catch {
    return 'error';
  }
}

function showLogin(message?: string): void {
  window.clearInterval(timer);
  const card = el('form', 'login card');
  card.append(el('h1', undefined, '🔑 운영 대시보드'), el('p', 'muted', '주인장 비밀번호를 입력해 주세요.'));
  const input = el('input');
  input.type = 'password';
  input.autocomplete = 'current-password';
  input.placeholder = '주인장 비밀번호';
  input.setAttribute('aria-label', '주인장 비밀번호');
  const btn = el('button', 'primary', '열기');
  btn.type = 'submit';
  card.append(input, btn);
  if (message) card.append(el('p', 'error', message));
  card.addEventListener('submit', async (e) => {
    e.preventDefault();
    const key = input.value.trim();
    if (!key) return;
    btn.disabled = true;
    const data = await load(key);
    btn.disabled = false;
    if (data === 'forbidden') return showLogin('비밀번호가 맞지 않아요');
    if (data === 'locked') return showLogin('여러 번 틀려서 잠겼어요. 잠시 뒤 다시 입력해 주세요');
    if (data === 'error') return showLogin('서버에 연결하지 못했어요');
    localStorage.setItem(KEY_STORAGE, key);
    render(data);
    startAuto();
  });
  app.replaceChildren(card);
  input.focus();
}

async function refresh(): Promise<void> {
  const key = getKey();
  if (!key) return showLogin();
  const data = await load(key);
  if (data === 'forbidden') return showLogin('비밀번호를 다시 입력해 주세요');
  if (data === 'locked') return showLogin('여러 번 틀려서 잠겼어요. 잠시 뒤 다시 입력해 주세요');
  if (data === 'error') {
    document.querySelector('.status-line')?.replaceChildren(document.createTextNode('⚠ 새로 불러오지 못했어요 · 잠시 뒤 다시 시도해요'));
    return;
  }
  render(data);
}

function startAuto(): void {
  window.clearInterval(timer);
  timer = window.setInterval(() => {
    if (!document.hidden) void refresh();
  }, REFRESH_MS);
}

// ───────────────────────────── 화면

function section(title: string, desc?: string): HTMLElement {
  const s = el('section', 'card');
  s.append(el('h2', undefined, title));
  if (desc) s.append(el('p', 'muted', desc));
  return s;
}

function tiles(...items: HTMLElement[]): HTMLElement {
  const g = el('div', 'tiles');
  g.append(...items);
  return g;
}

function grid(...items: HTMLElement[]): HTMLElement {
  const g = el('div', 'grid2');
  g.append(...items);
  return g;
}

function sub(title: string, body: HTMLElement): HTMLElement {
  const b = el('div', 'sub');
  b.append(el('h3', undefined, title), body);
  return b;
}

function render(m: Metrics): void {
  const scrollY = window.scrollY;
  const openTables = new Set([...document.querySelectorAll('details[open] > summary')].map((s) => s.parentElement?.dataset.id));
  const root = el('div', 'dash');

  // ── 머리
  const head = el('header', 'dash-head');
  const titleBox = el('div');
  titleBox.append(el('h1', undefined, '🎄 크리스마스 마을 운영 대시보드'));
  const status = el('div', 'status-line muted');
  const v = m.version;
  status.textContent = `${kst(m.generatedAt)} 기준 · 1분마다 새로 불러옴${v ? ` · 배포 버전 ${String(v.id).slice(0, 8)}${v.timestamp ? ` (${kst(Date.parse(v.timestamp))})` : ''}` : ''}`;
  titleBox.append(status);
  const controls = el('div', 'controls');
  for (const r of RANGES) {
    const b = el('button', r.days === days ? 'range on' : 'range', r.label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(r.days === days));
    b.addEventListener('click', () => {
      days = r.days;
      void refresh();
    });
    controls.append(b);
  }
  const reload = el('button', 'range', '↻ 새로고침');
  reload.type = 'button';
  reload.addEventListener('click', () => void refresh());
  const out = el('button', 'range', '잠그기');
  out.type = 'button';
  out.addEventListener('click', () => {
    localStorage.removeItem(KEY_STORAGE);
    showLogin('잠갔어요. 이 기기에서 주인장 비밀번호를 지웠어요');
  });
  controls.append(reload, out);
  head.append(titleBox, controls);
  root.append(head);

  const rangeName = RANGES.find((r) => r.days === days)?.label ?? `${days}일`;

  // ── 핵심 지표
  const c = m.concurrency;
  const up = m.uptime;
  const api = m.api;
  const vis = m.visitors;
  const upStatus = up.okPct == null ? undefined : up.okPct >= 99.9 ? 'good' : up.okPct >= 99 ? 'warning' : 'critical';
  const errStatus = api.errRatePct == null ? undefined : api.errRatePct < 0.5 ? 'good' : api.errRatePct < 2 ? 'warning' : 'critical';
  const kpi = section('핵심 지표', `기간: ${rangeName}`);
  kpi.append(
    tiles(
      statTile('지금 접속', `${m.live.total}명`, m.live.plazas.length ? m.live.plazas.map((p: any) => `광장 ${p.room}: ${p.count}`).join(' · ') : '광장 모두 비어 있어요'),
      statTile('최대 동시 접속', c.peakInRange ? `${c.peakInRange.players}명` : '–', c.peakInRange ? `${kst(c.peakInRange.at)} · 전체 최고 ${c.peakAllTime?.players ?? '–'}명 · 봇 제외` : '봇 제외'),
      statTile('방문자', `${compact(vis.unique)}명`, `접속 ${compact(vis.sessions)}번 · 머문 시간 합계 ${compact(vis.totalHours)}시간`),
      statTile('재방문율', pct(vis.returningPct), `두 날 이상 온 사람 ${compact(vis.returning)}명`),
      statTile('평균 머문 시간', vis.avgSessionMin == null ? '–' : `${vis.avgSessionMin}분`, '광장 접속 한 번 기준'),
      statTile('가용성 (업타임)', pct(up.okPct), `5분 점검 ${compact(up.checks)}번${up.lastFailure ? ` · 마지막 실패 ${kst(up.lastFailure)}` : ' · 실패 없음'}`, upStatus),
      statTile('API 응답 p95', ms(api.p95), `p50 ${ms(api.p50)} · 평균 ${ms(api.avgMs)} · ${compact(api.requests)}건`),
      statTile('서버 오류율 (5xx)', pct(api.errRatePct), `5xx ${compact(api.err5)}건 · 4xx ${compact(api.err4)}건`, errStatus),
    ),
  );
  root.append(kpi);

  // ── 동시 접속 추이
  const conc = section('동시 접속 추이', `광장 전체 합(부하 테스트 봇 제외). ${m.range.binMinutes >= 1440 ? '하루' : m.range.binMinutes >= 60 ? '1시간' : '10분'} 단위로, 그 안에서 가장 많았던 때(최대)와 평균`);
  const series: Series[] = [
    { name: '최대 동시 접속', color: '--s1' },
    { name: '평균', color: '--s2' },
  ];
  conc.append(
    lineChart({
      series,
      points: c.series.map((p: any) => ({ x: p.t, values: [p.max, p.avg] })),
      xLabel: (x) => (m.range.binMinutes >= 1440 ? new Date(x).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric' }) : kst(x)),
      yFormat: (v) => `${compact(v)}명`,
      ariaLabel: '시간대별 동시 접속자 수',
    }),
  );
  root.append(conc);

  // ── 인원별 성능
  const perf = section(
    '광장 인원별 성능',
    '같은 광장에 몇 명이 있을 때 얼마나 느려지는지. 지연 = 사용자 브라우저 → 광장 서버 → 다시 브라우저 왕복 시간(인터넷 포함). 가장 적은 인원 구간 대비 변화율',
  );
  const bands = ['1–5', '6–10', '11–15', '16–20', '21–25', '26–30'];
  const pRows: any[] = m.perfByPlayers;
  const devices = ['d', 'm', 'bot'].filter((d) => pRows.some((r) => r.device === d));
  const valueAt = (device: string, i: number, key: string) => pRows.find((r) => r.device === device && r.band[0] === [1, 6, 11, 16, 21, 26][i])?.[key] ?? null;
  const devSeries = devices.map((d) => ({ name: DEVICE_NAME[d], color: DEVICE_COLOR[d] }));
  const fpsDevices = devices.filter((d) => d !== 'bot');
  perf.append(
    grid(
      sub(
        '왕복 지연 p95 (ms) · 낮을수록 좋음',
        devices.length
          ? columnChart({ categories: bands.map((b) => `${b}명`), series: devSeries, values: devices.map((d) => bands.map((_, i) => valueAt(d, i, 'rttP95'))), yFormat: (v) => `${compact(v)}ms`, ariaLabel: '광장 인원 구간별 왕복 지연 p95' })
          : emptyNote('아직 측정값이 없어요 (사용자가 들어오면 30초마다 쌓여요)'),
      ),
      sub(
        '화면 FPS 평균 · 높을수록 좋음',
        fpsDevices.length
          ? columnChart({
              categories: bands.map((b) => `${b}명`),
              series: fpsDevices.map((d) => ({ name: DEVICE_NAME[d], color: DEVICE_COLOR[d] })),
              values: fpsDevices.map((d) => bands.map((_, i) => valueAt(d, i, 'fpsAvg'))),
              yFormat: (v) => `${compact(v)}`,
              ariaLabel: '광장 인원 구간별 평균 FPS',
            })
          : emptyNote('아직 측정값이 없어요'),
      ),
    ),
  );
  if (pRows.length) {
    const t = tableView(
      ['기기', '인원', '측정 분', '지연 평균', 'p50', 'p95', '지연 변화', 'FPS 평균', 'FPS 하위 5%', '30fps 미만', 'FPS 변화'],
      pRows.map((r) => [DEVICE_NAME[r.device], `${r.band[0]}–${r.band[1]}명`, r.minutes, ms(r.rttAvg), ms(r.rttP50), ms(r.rttP95), signed(r.rttChangePct), r.fpsAvg ?? '–', r.fpsP5 ?? '–', pct(r.below30Pct), signed(r.fpsChangePct)]),
      '자세한 수치 보기',
    );
    t.dataset.id = 'perf';
    perf.append(t);
  }
  root.append(perf);

  // ── 부하 테스트
  const lt = section('부하 테스트 기록', '가상 접속자(봇)를 단계별로 늘리며 잰 결과 (scripts/loadtest.mjs). 결과 파일은 저장소 loadtests/ 폴더에도 남아요');
  const tests: any[] = m.loadtests;
  if (!tests.length) {
    lt.append(emptyNote('아직 부하 테스트 기록이 없어요. OWNER_KEY=비밀번호 node scripts/loadtest.mjs --target <주소> 로 실행해요'));
  } else {
    const latest = tests[0];
    const steps: any[] = latest.summary.steps ?? [];
    const firstStep = steps[0];
    const held = sustained(steps);
    const heldStep = steps.find((s) => s.bots === held);
    const broke = steps.find((s) => s.bots > held);
    const loopWarn = steps.some((s) => (s.testerLoopDelayMs?.p99 ?? 0) > 50);
    lt.append(
      tiles(
        statTile('버틴 인원 (최근)', `${held}명`, `기준: 모든 봇 접속 + 지연 p95 < ${SUSTAIN_P95_MS}ms · ${String(latest.target).includes('localhost') ? '로컬' : '배포'} · ${kst(latest.started_at)}`),
        statTile('그때 지연 p95', ms(heldStep?.rttMs.p95), heldStep ? `p50 ${ms(heldStep.rttMs.p50)} · p99 ${ms(heldStep.rttMs.p99)} · 1명일 때 p95 ${ms(firstStep?.rttMs.p95)}` : undefined),
        statTile('그때 서버가 퍼뜨린 메시지', heldStep ? `${compact(heldStep.receivedPerSec)}/s` : '–', '한 명의 위치를 나머지 모두에게'),
        statTile('무너진 단계', broke ? `${broke.bots}명` : '없음', broke ? `p95 ${ms(broke.rttMs.p95)} · 접속 실패 ${latest.summary.connectFailures}번` : '끝까지 기준을 지켰어요', broke ? 'warning' : 'good'),
      ),
    );
    if (loopWarn) lt.append(el('p', 'warn', '▲ 일부 단계에서 테스트하는 컴퓨터의 지연(이벤트 루프 p99)이 50ms를 넘었어요. 그 단계의 지연 수치는 실제보다 크게 나왔을 수 있어요'));
    lt.append(
      grid(
        sub(
          `봇 수별 왕복 지연 (최근 테스트, 버틴 ${held}명까지${broke ? ' · 무너진 단계는 표에서' : ''})`,
          lineChart({
            series: [
              { name: 'p50', color: '--s1' },
              { name: 'p95', color: '--s2' },
              { name: 'p99', color: '--s3' },
            ],
            points: steps.filter((s) => s.bots <= Math.max(held, firstStep?.bots ?? 0)).map((s) => ({ x: s.bots, values: [s.rttMs.p50, s.rttMs.p95, s.rttMs.p99] })),
            xLabel: (x) => `봇 ${x}명`,
            xTick: (x) => `${x}명`,
            yFormat: (v) => `${compact(v)}ms`,
            ariaLabel: '봇 수에 따른 왕복 지연 백분위',
          }),
        ),
        sub(
          '봇 수별 서버가 보낸 메시지 (초당)',
          columnChart({
            categories: steps.map((s) => `${s.bots}명`),
            series: [{ name: '봇이 받은 메시지/초 (서버 → 모두에게 퍼뜨린 양)', color: '--s1' }],
            values: [steps.map((s) => s.receivedPerSec)],
            yFormat: (v) => `${compact(v)}/s`,
            ariaLabel: '봇 수에 따른 초당 메시지 처리량',
          }),
        ),
      ),
    );
    const st = tableView(
      ['봇', '접속', '지연 평균', 'p50', 'p95', 'p99', '최대', '변화', '보냄/초', '받음/초', '끊김', '측정기 지연 p99'],
      steps.map((s) => [s.bots, s.online, ms(s.rttMs.avg), ms(s.rttMs.p50), ms(s.rttMs.p95), ms(s.rttMs.p99), ms(s.rttMs.max), signed(s.rttChangePct), s.sentPerSec, s.receivedPerSec, s.disconnects, ms(s.testerLoopDelayMs?.p99)]),
      '최근 테스트 단계별 수치',
    );
    st.dataset.id = 'lt-steps';
    lt.append(st);
    const hist = el('div', 'table-wrap');
    hist.append(
      dataTable(
        ['시각', '대상', '광장', '버틴 인원', '그때 p50', 'p95', 'p99', '무너진 단계', '끊김', '접속 실패', '메모'],
        tests.map((t) => {
          const s: any[] = t.summary.steps ?? [];
          const h = sustained(s);
          const at = s.find((x) => x.bots === h);
          const br = s.find((x) => x.bots > h);
          return [kst(t.started_at), String(t.target).includes('localhost') ? '로컬' : '배포', t.room, `${h}명`, ms(at?.rttMs.p50), ms(at?.rttMs.p95), ms(at?.rttMs.p99), br ? `${br.bots}명` : '없음', t.summary.totalDisconnects ?? '–', t.summary.connectFailures ?? '–', t.notes ?? ''];
        }),
      ),
    );
    lt.append(sub('모든 테스트', hist));
  }
  root.append(lt);

  // ── 방문자
  const visitors = section('방문자 · 체류', '같은 사람은 하루에 한 번만 셉니다 (기기에 저장된 플레이어 id의 해시로 구분, 원래 id는 저장하지 않아요). 부하 테스트 봇은 빠져요');
  const daily: any[] = vis.daily;
  const devTotal = (vis.devices.d ?? 0) + (vis.devices.m ?? 0);
  const dd = vis.durationDist ?? {};
  visitors.append(
    tiles(
      statTile('폰 / 컴퓨터', devTotal ? `${Math.round(((vis.devices.m ?? 0) / devTotal) * 100)}% / ${Math.round(((vis.devices.d ?? 0) / devTotal) * 100)}%` : '–', `폰 ${compact(vis.devices.m ?? 0)}명 · 컴퓨터 ${compact(vis.devices.d ?? 0)}명`),
      statTile('첫 화면까지 (p50)', ms(vis.load.p50), `p95 ${ms(vis.load.p95)} · 평균 ${ms(vis.load.avgMs)} · ${compact(vis.load.n)}번 측정`),
      statTile('화질 자동 선택', vis.quality.low || vis.quality.high ? `낮음 ${compact(vis.quality.low ?? 0)} · 높음 ${compact(vis.quality.high ?? 0)}` : '–', '접속 기준'),
    ),
    grid(
      sub(
        '날짜별 방문자',
        columnChart({
          categories: daily.map((d) => d.day.slice(5)),
          series: [
            { name: '처음 온 사람', color: '--s1' },
            { name: '다시 온 사람', color: '--s2' },
          ],
          values: [daily.map((d) => d.newVisitors), daily.map((d) => Math.max(0, d.visitors - d.newVisitors))],
          stacked: true,
          yFormat: (v) => `${compact(v)}명`,
          ariaLabel: '날짜별 처음 온 사람과 다시 온 사람 수',
        }),
      ),
      sub(
        '머문 시간 분포 (접속 한 번)',
        columnChart({
          categories: ['1분 미만', '1–5분', '5–15분', '15–30분', '30분+'],
          series: [{ name: '접속 수', color: '--s1' }],
          values: [[dd.a ?? 0, dd.b ?? 0, dd.c ?? 0, dd.d ?? 0, dd.e ?? 0]],
          yFormat: (v) => `${compact(v)}번`,
          ariaLabel: '접속 한 번의 머문 시간 분포',
        }),
      ),
    ),
    sub(
      '첫 화면까지 걸린 시간 분포',
      columnChart({
        categories: ['1초 미만', '1–2초', '2–3초', '3–5초', '5–8초', '8초+'],
        series: [{ name: '접속 수', color: '--s1' }],
        values: [vis.load.hist],
        yFormat: (v) => `${compact(v)}번`,
        height: 180,
        ariaLabel: '첫 화면까지 걸린 시간 분포',
      }),
    ),
  );
  root.append(visitors);

  // ── API
  const apiSec = section('API', 'Worker가 처리한 요청. 응답 시간은 Worker 안에서 잰 값(DB·광장 호출 대기 포함, 인터넷 구간 제외)');
  const routes: any[] = api.routes;
  apiSec.append(
    grid(
      sub(
        '날짜별 요청 수',
        columnChart({
          categories: api.daily.map((d: any) => d.day.slice(5)),
          series: [
            { name: '정상', color: '--s1' },
            { name: '4xx (잘못된 요청·제한)', color: '--s2' },
            { name: '5xx (서버 오류)', color: '--s3' },
          ],
          values: [api.daily.map((d: any) => d.n - d.e4 - d.e5), api.daily.map((d: any) => d.e4), api.daily.map((d: any) => d.e5)],
          stacked: true,
          ariaLabel: '날짜별 API 요청 수와 오류',
        }),
      ),
      sub(
        '경로별 요청',
        routes.length
          ? (() => {
              const w = el('div', 'table-wrap');
              w.append(dataTable(['경로', '요청', '4xx', '5xx', 'p50', 'p95'], routes.map((r) => [r.route, r.n, r.e4, r.e5, ms(r.p50), ms(r.p95)])));
              return w;
            })()
          : emptyNote('아직 기록이 없어요'),
      ),
    ),
  );
  root.append(apiSec);

  // ── 실시간 연결
  const rt = m.realtime;
  const rtSec = section('실시간 연결 (WebSocket)', '광장(Durable Object)이 주고받은 메시지. 퍼뜨림 배율 = 받은 메시지 하나를 평균 몇 명에게 다시 보냈는지');
  rtSec.append(
    tiles(
      statTile('광장 입장', `${compact(rt.joins)}번`, `다시 접속 ${compact(rt.reconnects)}번`),
      statTile('받은 메시지', compact(rt.msgsIn), `${compact(rt.mbIn)}MB`),
      statTile('보낸 메시지', compact(rt.msgsOut), `퍼뜨림 배율 ×${rt.fanout ?? '–'}`),
      statTile('초당 최대 메시지', rt.peakMsgsPerSec ? `${compact(rt.peakMsgsPerSec.value)}/s` : '–', rt.peakMsgsPerSec ? `${kst(rt.peakMsgsPerSec.at)} (1분 평균)` : undefined),
      statTile('꽉 차서 다음 광장', `${compact(rt.full)}번`, '정원 30명'),
      statTile('닉네임 겹침 거절', `${compact(rt.nickTaken)}번`),
      statTile('같은 사람 재접속 정리', `${compact(rt.replaced)}번`, '새로고침·다른 탭'),
      statTile('폭주로 끊음', `${compact(rt.flood)}번`, '1초 40개 초과', rt.flood > 0 ? 'warning' : 'good'),
    ),
  );
  root.append(rtSec);

  // ── 기능 사용
  const feat = section('기능 사용', '서버 기능은 성공한 요청 수, 화면 안 기능은 브라우저가 센 횟수');
  feat.append(
    hbarChart({
      items: Object.entries(m.features as Record<string, number>).map(([k, v]) => ({ label: FEATURE_NAME[k] ?? k, value: v })),
      color: '--s1',
      unit: '번',
      ariaLabel: '기능별 사용 횟수',
    }),
  );
  root.append(feat);

  // ── 보안·모더레이션
  const sec = m.security;
  const secSec = section('보안 · 모더레이션');
  secSec.append(
    tiles(
      statTile('금칙어 차단', `${compact(sec.profanityBlocked)}번`, '소원·닉네임'),
      statTile('횟수 제한 (429)', `${compact(sec.rateLimited)}번`, '소원 1분 1개, 편지 30초, 신고 10분 5번 등'),
      statTile('소원 신고', `${compact(sec.reports)}번`, `3명 신고로 자동 숨김 ${compact(sec.autoHidden)}번`),
      statTile('주인장 비밀번호 틀림', `${compact(sec.wrongOwnerKey)}번`, `잠겨서 확인 안 함 ${compact(sec.ownerBlocked)}번`, sec.ownerBlocked > 0 ? 'warning' : undefined),
      statTile('잘못된 입장 요청', `${compact(sec.wsBadHello)}번`),
    ),
  );
  root.append(secSec);

  // ── 가용성
  const upSec = section('가용성', '5분마다 서버가 스스로 DB(D1)와 광장(Durable Object)을 불러 보고 걸린 시간을 기록 (Cron Trigger). 최근 24시간');
  upSec.append(
    tiles(
      statTile('업타임', pct(up.okPct), `${rangeName} · 점검 ${compact(up.checks)}번`, upStatus),
      statTile('DB 응답 평균', ms(up.d1AvgMs)),
      statTile('광장 응답 평균', ms(up.doAvgMs)),
    ),
    uptimeStrip(up.recent, (t) => kst(t)),
  );
  root.append(upSec);

  // ── 무료 한도
  const q = m.quota;
  const qSec = section('무료 요금제 사용량 (오늘)', `Cloudflare 무료 한도 대비 어림값 (${q.day}, 한국 시간 기준이라 Cloudflare 집계(UTC)와 9시간 어긋나요). 정확한 값은 Cloudflare 대시보드`);
  qSec.append(
    meter('Workers 요청', q.workers.used, q.workers.limit, 'API 요청 수 (화면 파일은 무료·무제한이라 제외)'),
    meter('Durable Objects 요청', q.durableObjects.used, q.durableObjects.limit, 'WebSocket 메시지 20개 = 요청 1개 + 입장 + 매 분 기록'),
  );
  root.append(qSec);

  // ── 데이터 규모 + 오류
  const data = m.data ?? {};
  const errs = m.errors;
  const errSec = section('오류 · 데이터');
  errSec.append(
    tiles(
      statTile('서버 오류', `${compact(errs.serverErrors)}번`, rangeName, errs.serverErrors > 0 ? 'warning' : 'good'),
      statTile('브라우저 오류', `${compact(errs.clientErrors)}번`, rangeName),
      statTile('저장된 소원', compact(data.wishes), `숨김 ${compact(data.hiddenWishes)} · 신고 ${compact(data.reports)}`),
      statTile('편지 · 점수 기록', `${compact(data.letters)} · ${compact(data.scores)}`),
    ),
  );
  if (errs.recent.length) {
    const w = el('div', 'table-wrap');
    w.append(dataTable(['시각', '어디', '어느 곳', '내용'], errs.recent.map((e: any) => [kst(e.ts), e.source === 'server' ? '서버' : '브라우저', e.place, e.message])));
    errSec.append(sub('최근 오류', w));
  } else errSec.append(emptyNote('최근 오류가 없어요'));
  root.append(errSec);

  app.replaceChildren(root);
  for (const d of document.querySelectorAll<HTMLDetailsElement>('details[data-id]')) if (openTables.has(d.dataset.id)) d.open = true;
  window.scrollTo(0, scrollY);
}

// 시작
const saved = getKey();
if (saved) {
  void refresh();
  startAuto();
} else showLogin();
