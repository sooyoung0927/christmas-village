import {
  addToHist,
  CLIENT_EVENTS,
  emptyHist,
  FPS_BOUNDS,
  METRICS_REPORT_MS,
  PING_INTERVAL_MS,
  RTT_BOUNDS,
  type ClientEvent,
  type DeviceKind,
  type Hist,
  type MetricsReport,
} from '../../../shared/metrics';

// 운영 지표 수집 (브라우저): 광장 서버까지 왕복 지연, 화면 FPS, 첫 화면까지 걸린 시간, 기능 사용 횟수, 오류.
// 값 하나하나가 아니라 구간별 개수로 모아 30초마다 광장 WebSocket으로 보낸다 (HTTP 요청이 늘지 않게).
// 개인 정보는 보내지 않는다 (오류 메시지는 앞 120자만).

const MAX_ERROR_LEN = 120;

export interface MetricsTransport {
  readonly isOnline: boolean;
  sendPing(c: number): void;
  sendMetrics(r: MetricsReport): void;
}

/** 폰/태블릿(손가락) vs 컴퓨터(마우스) */
export function deviceKind(): DeviceKind {
  return window.matchMedia?.('(pointer: coarse)').matches ? 'm' : 'd';
}

class MetricsCollector {
  private transport: MetricsTransport | null = null;
  private rtt: Hist = emptyHist(RTT_BOUNDS);
  private fps: Hist = emptyHist(FPS_BOUNDS);
  private events: Partial<Record<ClientEvent, number>> = {};
  private errors: string[] = [];
  private loadMs: number | null = null;
  private loadSent = false;
  private quality: () => string = () => '';
  private frames = 0;
  private frameWindowStart = 0;

  /** 광장 접속이 만들어지면 연결 (그 전에 생긴 사건도 모아 뒀다가 보낸다) */
  attach(transport: MetricsTransport, quality: () => string): void {
    this.transport = transport;
    this.quality = quality;
    window.setInterval(() => {
      if (this.transport?.isOnline && !document.hidden) this.transport.sendPing(performance.now());
    }, PING_INTERVAL_MS);
    window.setInterval(() => this.flush(), METRICS_REPORT_MS);
    // 탭을 닫거나 숨길 때 남은 것 보내기
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.flush();
    });
    window.addEventListener('error', (e) => this.error(e.message || 'error', e.filename ? `${e.filename.split('/').pop()}:${e.lineno}` : ''));
    window.addEventListener('unhandledrejection', (e) => this.error(String((e.reason as Error | undefined)?.message ?? e.reason ?? 'rejection'), 'promise'));
  }

  /** ping에 대한 pong: c는 보낸 시각 (performance.now) */
  pong(c: number): void {
    const ms = performance.now() - c;
    if (ms >= 0 && ms < 60_000) addToHist(this.rtt, RTT_BOUNDS, ms);
  }

  /** 매 프레임: 1초마다 FPS 한 표본 (탭이 숨겨져 있으면 세지 않는다) */
  frame(now: number): void {
    if (document.hidden) {
      this.frameWindowStart = 0;
      return;
    }
    if (!this.frameWindowStart) {
      this.frameWindowStart = now;
      this.frames = 0;
      return;
    }
    this.frames++;
    const elapsed = now - this.frameWindowStart;
    if (elapsed >= 1000) {
      addToHist(this.fps, FPS_BOUNDS, (this.frames * 1000) / elapsed);
      this.frameWindowStart = now;
      this.frames = 0;
    }
  }

  /** 첫 화면이 그려진 시각 (페이지를 연 뒤 ms) */
  firstFrame(): void {
    if (this.loadMs === null) this.loadMs = Math.round(performance.now());
  }

  track(name: ClientEvent, n = 1): void {
    if (!CLIENT_EVENTS.includes(name)) return;
    this.events[name] = (this.events[name] ?? 0) + n;
  }

  private error(message: string, place: string): void {
    if (this.errors.length >= 2) return;
    const text = `${message}${place ? ` @${place}` : ''}`.slice(0, MAX_ERROR_LEN);
    if (!this.errors.includes(text)) this.errors.push(text);
  }

  private flush(): void {
    const t = this.transport;
    if (!t?.isOnline) return;
    const r: MetricsReport = {};
    if (this.rtt.n) r.rtt = this.rtt;
    if (this.fps.n) r.fps = this.fps;
    if (Object.keys(this.events).length) r.ev = this.events;
    if (this.errors.length) r.err = this.errors;
    if (this.loadMs !== null && !this.loadSent) {
      r.load = this.loadMs;
      r.q = this.quality();
      this.loadSent = true;
    }
    if (!Object.keys(r).length) return;
    t.sendMetrics(r);
    this.rtt = emptyHist(RTT_BOUNDS);
    this.fps = emptyHist(FPS_BOUNDS);
    this.events = {};
    this.errors = [];
  }

  /** 광장을 옮기거나 다시 접속하면 첫 화면 시간·화질을 새 접속에도 한 번 알린다 */
  reconnected(): void {
    this.loadSent = false;
  }
}

/** 앱 전체에서 하나 */
export const metrics = new MetricsCollector();

/** 기능 사용 한 번 기록 (어디서든 부르면 된다) */
export const track = (name: ClientEvent, n = 1) => metrics.track(name, n);
