#!/usr/bin/env node
// 광장 부하 테스트: 가상 접속자(봇)를 단계별로 늘리며 왕복 지연·끊김·메시지 처리량을 잰다.
//
//   OWNER_KEY=비밀번호 node scripts/loadtest.mjs --target https://christmas-village.christmas-village-server.workers.dev
//
// 옵션
//   --target <url>        서버 주소 (기본: http://localhost:8787)
//   --room <n>            테스트할 광장 번호 (기본 20: 실제 사용자가 거의 안 쓰는 마지막 광장)
//   --steps 5,10,...,30   단계별 봇 수 (기본 1,5,10,15,20,25,30 — 광장 정원 30)
//   --step-seconds <n>    단계마다 재는 시간 (기본 30)
//   --notes "<메모>"      기록에 남길 메모
//   --no-upload           서버 대시보드에 올리지 않기 (파일로만 저장)
//   --upload <파일.json>  테스트는 하지 않고, 저장해 둔 결과 파일을 --target 서버 대시보드에 올리기
//   --readme              테스트는 하지 않고, loadtests/README.md 표만 다시 만들기
//
// 결과: loadtests/<시각>-room<n>.json 에 단계별 수치 저장, loadtests/README.md 표에 한 줄 추가,
//       OWNER_KEY가 있으면 서버(/api/admin/loadtests)에도 올려 /admin 대시보드에 표시.
// 봇은 hello에 dev:'bot'으로 들어가서 방문자 통계에서는 빠지고, 광장 인원·지연 통계에는 'bot'으로 따로 잡힌다.
// Node 22 이상 (내장 WebSocket).

import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { monitorEventLoopDelay } from 'node:perf_hooks';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'loadtests');

// ── 옵션
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : def;
};
const flag = (name) => args.includes(`--${name}`);
const TARGET = opt('target', 'http://localhost:8787').replace(/\/$/, '');
const ROOM = Number(opt('room', '20'));
const STEPS = opt('steps', '1,5,10,15,20,25,30').split(',').map(Number).filter((n) => n > 0 && n <= 30);
const STEP_SECONDS = Number(opt('step-seconds', '30'));
const NOTES = opt('notes', '');
const UPLOAD = !flag('no-upload');
const OWNER_KEY = process.env.OWNER_KEY ?? '';
const UPLOAD_FILE = opt('upload', '');

// 실제 클라이언트와 같은 간격 (shared/plaza.ts STATE_INTERVAL_MS, 지연은 1초마다 잰다)
const STATE_MS = 110;
const PING_MS = 1000;
const WARMUP_MS = 3000;
// shared/metrics.ts 와 같은 구간 (서버 대시보드의 'bot' 지연 통계용)
const RTT_BOUNDS = [50, 100, 200, 400, 800];
const REPORT_MS = 30_000;
/** "버틴 인원" 기준: 그 단계의 봇이 모두 접속해 있고 왕복 지연 p95가 이 값 미만 */
const SUSTAIN_P95_MS = 200;

const wsUrl = `${TARGET.replace(/^http/, 'ws')}/api/plaza/${ROOM}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function stats(values) {
  if (!values.length) return { n: 0, avg: null, p50: null, p95: null, p99: null, max: null };
  const s = [...values].sort((a, b) => a - b);
  const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  const r = (v) => Math.round(v * 10) / 10;
  return { n: s.length, avg: r(s.reduce((a, b) => a + b, 0) / s.length), p50: r(q(0.5)), p95: r(q(0.95)), p99: r(q(0.99)), max: r(s[s.length - 1]) };
}

class Bot {
  constructor(n) {
    this.n = n;
    this.nickname = `봇${String(n).padStart(2, '0')}`;
    this.angle = Math.random() * Math.PI * 2;
    this.radius = 8 + Math.random() * 12;
    this.rtts = [];
    this.hist = { n: 0, sum: 0, h: new Array(RTT_BOUNDS.length + 1).fill(0) };
    this.sent = 0;
    this.received = 0;
    this.online = false;
    this.closedCode = null;
    this.connectMs = null;
  }

  connect() {
    return new Promise((resolve) => {
      const t0 = performance.now();
      const ws = new WebSocket(wsUrl);
      this.ws = ws;
      const timeout = setTimeout(() => resolve(false), 10_000);
      ws.onopen = () => {
        ws.send(JSON.stringify({ t: 'hello', playerId: randomUUID(), nickname: this.nickname, appearance: { tiers: 1 + (this.n % 3), accessory: 'none' }, dev: 'bot' }));
      };
      ws.onmessage = (e) => {
        this.received++;
        const data = typeof e.data === 'string' ? e.data : '';
        // 대부분은 다른 봇의 위치 메시지 — 해석하지 않고 세기만 한다 (측정하는 쪽이 느려지지 않게)
        if (data.startsWith('{"t":"pong"')) {
          const c = JSON.parse(data).c;
          const ms = performance.now() - c;
          if (this.measuring) this.rtts.push(ms);
          this.hist.n++;
          this.hist.sum += ms;
          let i = 0;
          while (i < RTT_BOUNDS.length && ms >= RTT_BOUNDS[i]) i++;
          this.hist.h[i]++;
        } else if (data.startsWith('{"t":"welcome"')) {
          this.online = true;
          this.connectMs = performance.now() - t0;
          clearTimeout(timeout);
          this.start();
          resolve(true);
        }
      };
      ws.onclose = (e) => {
        this.online = false;
        this.closedCode = e.code;
        clearTimeout(timeout);
        this.stop();
        resolve(false);
      };
      ws.onerror = () => {};
    });
  }

  send(obj) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
      this.sent++;
    }
  }

  start() {
    // 광장 가운데 둘레를 천천히 걷는다
    this.moveTimer = setInterval(() => {
      this.angle += 0.02;
      const x = Math.cos(this.angle) * this.radius;
      const z = Math.sin(this.angle) * this.radius;
      this.send({ t: 'state', s: { p: [Math.round(x * 100) / 100, 0, Math.round(z * 100) / 100], f: Math.round(this.angle * 100) / 100, m: 1, g: true, pose: null } });
    }, STATE_MS);
    this.pingTimer = setInterval(() => this.send({ t: 'ping', c: performance.now() }), PING_MS);
    this.reportTimer = setInterval(() => {
      if (!this.hist.n) return;
      this.send({ t: 'metrics', r: { rtt: this.hist } });
      this.hist = { n: 0, sum: 0, h: new Array(RTT_BOUNDS.length + 1).fill(0) };
    }, REPORT_MS);
  }

  stop() {
    clearInterval(this.moveTimer);
    clearInterval(this.pingTimer);
    clearInterval(this.reportTimer);
  }

  close() {
    this.stop();
    try {
      this.ws?.close(1000);
    } catch {
      /* 이미 닫힘 */
    }
  }
}

async function main() {
  console.log(`부하 테스트: ${wsUrl}`);
  console.log(`단계 ${STEPS.join(' → ')}명, 단계마다 ${STEP_SECONDS}초`);
  const startedAt = Date.now();
  const bots = [];
  const steps = [];
  let connectFailures = 0;
  const loop = monitorEventLoopDelay({ resolution: 10 });
  loop.enable();

  for (const target of STEPS) {
    // 봇 늘리기 (조금씩 간격을 두고)
    while (bots.length < target) {
      const b = new Bot(bots.length + 1);
      bots.push(b);
      const ok = await b.connect();
      if (!ok) {
        connectFailures++;
        console.log(`  ${b.nickname} 접속 실패 (닫힘 코드 ${b.closedCode ?? '시간 초과'})`);
      }
      await sleep(80);
    }
    await sleep(WARMUP_MS);
    // 재기
    for (const b of bots) {
      b.rtts = [];
      b.measuring = true;
      b.sent0 = b.sent;
      b.recv0 = b.received;
    }
    const closedBefore = bots.filter((b) => b.closedCode !== null).length;
    loop.reset();
    const t0 = performance.now();
    await sleep(STEP_SECONDS * 1000);
    const secs = (performance.now() - t0) / 1000;
    for (const b of bots) b.measuring = false;
    const online = bots.filter((b) => b.online);
    const rtt = stats(bots.flatMap((b) => b.rtts));
    const sent = bots.reduce((s, b) => s + (b.sent - b.sent0), 0);
    const recv = bots.reduce((s, b) => s + (b.received - b.recv0), 0);
    const step = {
      bots: target,
      online: online.length,
      seconds: Math.round(secs),
      rttMs: rtt,
      sentPerSec: Math.round(sent / secs),
      receivedPerSec: Math.round(recv / secs),
      disconnects: bots.filter((b) => b.closedCode !== null).length - closedBefore,
      // 측정하는 쪽(이 컴퓨터)이 바빠서 생긴 지연. 크면 지연 수치가 부풀려졌을 수 있다
      testerLoopDelayMs: { p50: Math.round(loop.percentile(50) / 1e5) / 10, p99: Math.round(loop.percentile(99) / 1e5) / 10 },
    };
    steps.push(step);
    console.log(
      `  ${String(target).padStart(2)}명 | 지연 p50 ${step.rttMs.p50}ms p95 ${step.rttMs.p95}ms p99 ${step.rttMs.p99}ms | 보냄 ${step.sentPerSec}/s 받음 ${step.receivedPerSec}/s | 끊김 ${step.disconnects} | 측정기 지연 p99 ${step.testerLoopDelayMs.p99}ms`,
    );
  }

  const finishedAt = Date.now();
  const connectTimes = stats(bots.map((b) => b.connectMs).filter((v) => v != null));
  for (const b of bots) b.close();
  loop.disable();

  const base = steps[0]?.rttMs.avg;
  const summary = {
    steps: steps.map((s) => ({ ...s, rttChangePct: base && s.rttMs.avg ? Math.round(((s.rttMs.avg - base) / base) * 1000) / 10 : null })),
    sustainedBots: sustainedBots(steps),
    sustainedRule: `모든 봇 접속 + 지연 p95 < ${SUSTAIN_P95_MS}ms`,
    connectMs: connectTimes,
    connectFailures,
    totalDisconnects: bots.filter((b) => b.closedCode !== null && b.closedCode !== 1000).length,
    node: process.version,
    platform: `${process.platform} ${process.arch}`,
  };
  const record = { startedAt, finishedAt, target: TARGET, room: ROOM, maxBots: Math.max(...STEPS), stepSeconds: STEP_SECONDS, notes: NOTES || undefined, summary };

  // ── 파일로 저장
  mkdirSync(OUT_DIR, { recursive: true });
  const stamp = new Date(startedAt + 9 * 3600_000).toISOString().slice(0, 16).replace(/[-:T]/g, '').replace(/^(\d{8})(\d{4})$/, '$1-$2');
  const file = join(OUT_DIR, `${stamp}-room${ROOM}.json`);
  writeFileSync(file, JSON.stringify(record, null, 2) + '\n');
  writeReadme();
  console.log(`\n저장: ${file} (버틴 인원 ${summary.sustainedBots}명)`);

  // ── 서버 대시보드에 올리기
  if (UPLOAD && OWNER_KEY) await upload(record);
  else if (UPLOAD) console.log('OWNER_KEY 환경 변수가 없어서 대시보드에는 올리지 않았어요 (파일에만 저장)');
  process.exit(0);
}

/** 버틴 최대 인원: 처음부터 이어서 기준을 지킨 마지막 단계의 봇 수 (한 번 무너지면 그 뒤는 안 본다) */
function sustainedBots(steps) {
  let ok = 0;
  for (const s of steps) {
    if (s.online >= s.bots && s.rttMs.p95 != null && s.rttMs.p95 < SUSTAIN_P95_MS) ok = s.bots;
    else break;
  }
  return ok;
}

/** loadtests/README.md 를 폴더의 모든 결과 파일에서 다시 만든다 */
function writeReadme() {
  mkdirSync(OUT_DIR, { recursive: true });
  const files = readdirSync(OUT_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort();
  const ms = (v) => (v == null ? '–' : `${v}ms`);
  const rows = files.map((f) => {
    const r = JSON.parse(readFileSync(join(OUT_DIR, f), 'utf8'));
    const st = r.summary.steps;
    const sustained = r.summary.sustainedBots ?? sustainedBots(st);
    const at = st.find((s) => s.bots === sustained);
    const broke = st.find((s) => s.bots > sustained);
    const when = new Date(r.startedAt + 9 * 3600_000).toISOString().slice(0, 16).replace('T', ' ');
    const where = String(r.target).includes('localhost') ? '로컬' : '배포';
    return `| ${when} | ${where} | **${sustained}명** | ${ms(at?.rttMs.p50)} / ${ms(at?.rttMs.p95)} / ${ms(at?.rttMs.p99)} | ${at ? `${at.receivedPerSec}/s` : '–'} | ${broke ? `${broke.bots}명: p95 ${ms(broke.rttMs.p95)}` : '없음'} | ${r.summary.totalDisconnects} / ${r.summary.connectFailures} | ${r.notes ?? ''} | [${f}](./${f}) |`;
  });
  const lines = [
    '# 부하 테스트 기록',
    '',
    '`node scripts/loadtest.mjs` 로 광장 하나에 봇을 단계별로(1→5→10→…→30명, 단계마다 30초) 늘리며 잰 결과. 회차별 상세 수치는 같은 폴더의 JSON 파일.',
    '',
    `- **버틴 인원**: 처음부터 이어서 "모든 봇 접속 + 왕복 지연 p95 < ${SUSTAIN_P95_MS}ms"를 지킨 마지막 단계`,
    '- **지연**: 봇이 ping을 보내고 광장 서버(Durable Object)가 pong을 돌려줄 때까지 (인터넷 왕복 포함)',
    '- **퍼뜨림**: 서버가 봇들에게 보낸 메시지/초 (한 명의 위치를 나머지 모두에게 다시 보내므로 인원의 제곱으로 는다)',
    '- 측정기 지연(JSON의 testerLoopDelayMs)이 크면 테스트하는 컴퓨터가 바빠서 지연이 부풀려졌을 수 있다',
    '',
    '| 시각(KST) | 대상 | 버틴 인원 | 그때 지연 p50 / p95 / p99 | 그때 퍼뜨림 | 무너진 단계 | 끊김 / 접속 실패 | 메모 | 파일 |',
    '|---|---|---|---|---|---|---|---|---|',
    ...rows,
    '',
  ];
  writeFileSync(join(OUT_DIR, 'README.md'), lines.join(String.fromCharCode(10)));
}

async function upload(record) {
  try {
    const res = await fetch(`${TARGET}/api/admin/loadtests`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-owner-key': OWNER_KEY },
      body: JSON.stringify({ ...record, summary: { ...record.summary, stepSeconds: record.stepSeconds } }),
    });
    console.log(res.ok ? '대시보드에 올림' : `대시보드에 못 올림 (${res.status}) — 나중에 --upload <파일>로 다시 올릴 수 있어요`);
  } catch (e) {
    console.log(`대시보드에 못 올림 (${e.message}) — 나중에 --upload <파일>로 다시 올릴 수 있어요`);
  }
}

const run = flag('readme')
  ? async () => writeReadme()
  : UPLOAD_FILE
  ? async () => {
      if (!OWNER_KEY) throw new Error('OWNER_KEY 환경 변수가 필요해요');
      await upload(JSON.parse(readFileSync(UPLOAD_FILE, 'utf8')));
    }
  : main;

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
