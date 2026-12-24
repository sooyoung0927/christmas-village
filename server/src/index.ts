import { errorJson, json } from './http';
import { PLAZA_COUNT } from '../../shared/plaza';
import { isSeasonClosed, SEASON_CLOSED } from '../../shared/season';
import { cleanupMetrics, getMetrics, plazaInfo, postLoadtest, uptimeCheck } from './admin';
import { createLetter, listLetters } from './letters';
import { logError, maybeFlush, recordApi, recordEvent, routeKey } from './metrics';
import { finishSession, getRankings, startSession } from './snowball';
import { checkNicknameRoute } from './nickname';
import { OWNER_KEY_HEADER } from '../../shared/wish';
import { clientIp, isOwnerKey, ownerGate, ownerKeyFrom } from './owner';
import { createWish, editWish, listWishes, reportWish, setWishHidden } from './wishes';
import { issueTransfer, redeemTransfer } from './transfer';

export { Plaza } from './plaza';

export interface Env {
  DB: D1Database;
  /** 멀티플레이 광장 (방 하나 = Durable Object 하나) */
  PLAZA: DurableObjectNamespace;
  /** 관리자 숨김 API 토큰 (.dev.vars / wrangler secret) */
  ADMIN_TOKEN?: string;
  /** '주인장' 닉네임 비밀번호 (.dev.vars / wrangler secret). 없으면 아무도 못 쓴다 */
  OWNER_KEY?: string;
  /** 주인장 비밀번호 시도 횟수 제한 (IP당). 테스트에는 없다 */
  OWNER_LIMITER?: RateLimit;
  /** 지금 돌고 있는 배포 버전 (운영 대시보드에 표시) */
  CF_VERSION?: WorkerVersionMetadata;
}

const ADMIN_HIDE_RE = /^\/api\/admin\/wishes\/(\d+)\/hidden$/;
/** 주인장 비밀번호로 여는 관리 주소 (소원 숨김은 ADMIN_TOKEN이라 제외) */
function isAdminPath(pathname: string): boolean {
  return pathname.startsWith('/api/admin/') && !ADMIN_HIDE_RE.test(pathname);
}
const WISH_REPORT_RE = /^\/api\/wishes\/(\d+)\/report$/;
const WISH_ID_RE = /^\/api\/wishes\/(\d+)$/;
const SNOWBALL_FINISH_RE = /^\/api\/snowball\/sessions\/([^/]+)\/finish$/;
const PLAZA_RE = /^\/api\/plaza\/(\d+)$/;
/** 크론: 5분마다 업타임 점검, 매일 한국 시간 새벽 4시 17분에 오래된 지표 정리 */
const CRON_CLEANUP = '17 19 * * *';

const forbidden = () => errorJson(403, 'FORBIDDEN', '주인장만 볼 수 있어요');

async function route(req: Request, env: Env, pathname: string): Promise<Response> {
  if (pathname === '/api/health') return json({ ok: true });

  // 광장 접속 (WebSocket): /api/plaza/1 ~ /api/plaza/20
  const plaza = PLAZA_RE.exec(pathname);
  if (plaza) {
    const n = Number(plaza[1]);
    if (n < 1 || n > PLAZA_COUNT) return errorJson(404, 'NOT_FOUND', '없는 광장이에요');
    const url = new URL(req.url);
    url.searchParams.set('room', String(n));
    const stub = env.PLAZA.get(env.PLAZA.idFromName(`plaza-${n}`));
    return await stub.fetch(new Request(url, req));
  }

  // 주인장 전용 (비밀번호 헤더 필요): 광장 현황, 운영 지표, 부하 테스트 기록
  if (isAdminPath(pathname)) {
    if (!isOwnerKey(env.OWNER_KEY, ownerKeyFrom(req))) return forbidden();
    if (pathname === '/api/admin/plazas' && req.method === 'GET') return json({ plazas: await plazaInfo(env) });
    if (pathname === '/api/admin/metrics' && req.method === 'GET') return await getMetrics(req, env);
    if (pathname === '/api/admin/loadtests' && req.method === 'POST') return await postLoadtest(req, env);
    return errorJson(404, 'NOT_FOUND', '없는 주소예요');
  }

  if (pathname === '/api/nickname/check' && req.method === 'POST') return await checkNicknameRoute(req, env);

  if (pathname === '/api/wishes') {
    if (req.method === 'GET') return await listWishes(req, env);
    if (req.method === 'POST') return await createWish(req, env);
    return errorJson(405, 'METHOD_NOT_ALLOWED', '허용되지 않은 요청이에요');
  }

  const report = WISH_REPORT_RE.exec(pathname);
  if (report && req.method === 'POST') return await reportWish(req, env, Number(report[1]));
  const wishId = WISH_ID_RE.exec(pathname);
  if (wishId && req.method === 'PATCH') return await editWish(req, env, Number(wishId[1]));

  // 기기 옮기기 코드 (원래 기기에서 받기 / 새 기기에서 넣기)
  if (pathname === '/api/transfer' && req.method === 'POST') return await issueTransfer(req, env);
  if (pathname === '/api/transfer/redeem' && req.method === 'POST') return await redeemTransfer(req, env);

  if (pathname === '/api/letters') {
    if (req.method === 'GET') return await listLetters(req, env);
    if (req.method === 'POST') return await createLetter(req, env);
    return errorJson(405, 'METHOD_NOT_ALLOWED', '허용되지 않은 요청이에요');
  }
  if (pathname === '/api/snowball/rankings' && req.method === 'GET') return await getRankings(req, env);
  if (pathname === '/api/snowball/sessions' && req.method === 'POST') return await startSession(req, env);
  const finish = SNOWBALL_FINISH_RE.exec(pathname);
  if (finish && req.method === 'POST') return await finishSession(req, env, finish[1]);

  const hide = ADMIN_HIDE_RE.exec(pathname);
  if (hide && req.method === 'POST') return await setWishHidden(req, env, Number(hide[1]));

  return errorJson(404, 'NOT_FOUND', '없는 주소예요');
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const { pathname } = new URL(req.url);
    const started = Date.now();
    // 시즌이 끝났으면 주인장 관리 주소만 받는다 (지표도 쓰지 않는다)
    if (isSeasonClosed(started) && !pathname.startsWith('/api/admin/')) {
      return errorJson(503, SEASON_CLOSED, '올해 마을은 문을 닫았어요');
    }
    const key = routeKey(req.method, pathname);
    let res: Response;
    try {
      // 주인장 비밀번호를 붙인 요청은 여기서 한 번만 확인한다 (횟수 제한·틀린 횟수 잠금).
      // 틀렸거나 잠겼으면 관리 주소는 바로 거절하고, 나머지는 비밀번호를 떼고 일반 요청으로 처리한다
      const ownerKey = ownerKeyFrom(req);
      const gate = ownerKey ? await ownerGate(env, clientIp(req), ownerKey) : 'ok';
      if (gate !== 'ok') {
        recordEvent(gate === 'locked' ? 'owner_blocked' : 'owner_wrong');
        const headers = new Headers(req.headers);
        headers.delete(OWNER_KEY_HEADER);
        req = new Request(req, { headers });
      }
      if (gate === 'locked' && isAdminPath(pathname)) {
        res = errorJson(429, 'OWNER_LOCKED', '비밀번호를 여러 번 틀려서 잠겼어요. 잠시 뒤 다시 시도해 주세요');
      } else {
        res = await route(req, env, pathname);
      }
    } catch (err) {
      console.error(err);
      recordEvent('server_error');
      ctx.waitUntil(logError(env, 'server', key, err instanceof Error ? `${err.name}: ${err.message}` : String(err)));
      res = errorJson(500, 'INTERNAL', '서버에 문제가 생겼어요. 잠시 뒤 다시 시도해 주세요');
    }
    // 운영 지표: 경로·응답 코드별 개수와 걸린 시간 (응답을 보낸 뒤에 쓴다)
    recordApi(key, res.status, Date.now() - started);
    ctx.waitUntil(maybeFlush(env));
    return res;
  },

  async scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    // 문 닫은 동안은 점검도 정리도 쉰다 (정리하면 90일 지난 올해 지표가 지워진다)
    if (isSeasonClosed(Date.now())) return;
    if (event.cron === CRON_CLEANUP) ctx.waitUntil(cleanupMetrics(env));
    else ctx.waitUntil(uptimeCheck(env));
    ctx.waitUntil(maybeFlush(env, true));
  },
} satisfies ExportedHandler<Env>;
