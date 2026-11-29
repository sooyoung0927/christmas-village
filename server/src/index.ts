import { errorJson, json } from './http';
import { PLAZA_COUNT } from '../../shared/plaza';
import { createLetter, listLetters } from './letters';
import { finishSession, getRankings, startSession } from './snowball';
import { checkNicknameRoute } from './nickname';
import { OWNER_KEY_HEADER } from '../../shared/wish';
import { clientIp, isOwnerKey, ownerAttemptAllowed, ownerKeyFrom } from './owner';
import { createWish, listWishes, reportWish, setWishHidden } from './wishes';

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
}

const ADMIN_HIDE_RE = /^\/api\/admin\/wishes\/(\d+)\/hidden$/;
const WISH_REPORT_RE = /^\/api\/wishes\/(\d+)\/report$/;
const SNOWBALL_FINISH_RE = /^\/api\/snowball\/sessions\/([^/]+)\/finish$/;
const PLAZA_RE = /^\/api\/plaza\/(\d+)$/;

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(req.url);
    try {
      // 주인장 비밀번호를 붙인 요청은 IP당 횟수 제한. 넘으면 비밀번호를 떼고 일반 요청으로 처리한다
      if (ownerKeyFrom(req) && !(await ownerAttemptAllowed(env.OWNER_LIMITER, clientIp(req)))) {
        const headers = new Headers(req.headers);
        headers.delete(OWNER_KEY_HEADER);
        req = new Request(req, { headers });
      }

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

      // 주인장 전용: 광장마다 몇 명·누가 있는지 (주인장 비밀번호 헤더 필요)
      if (pathname === '/api/admin/plazas' && req.method === 'GET') {
        if (!isOwnerKey(env.OWNER_KEY, ownerKeyFrom(req))) return errorJson(403, 'FORBIDDEN', '주인장만 볼 수 있어요');
        const plazas = await Promise.all(
          Array.from({ length: PLAZA_COUNT }, async (_, i) => {
            const stub = env.PLAZA.get(env.PLAZA.idFromName(`plaza-${i + 1}`));
            const r = await stub.fetch('https://plaza/info');
            const info = (await r.json()) as { count: number; nicknames: string[] };
            return { room: i + 1, ...info };
          }),
        );
        return json({ plazas });
      }

      if (pathname === '/api/nickname/check' && req.method === 'POST') return await checkNicknameRoute(req, env);

      if (pathname === '/api/wishes') {
        if (req.method === 'GET') return await listWishes(req, env);
        if (req.method === 'POST') return await createWish(req, env);
        return errorJson(405, 'METHOD_NOT_ALLOWED', '허용되지 않은 요청이에요');
      }

      const report = WISH_REPORT_RE.exec(pathname);
      if (report && req.method === 'POST') return await reportWish(req, env, Number(report[1]));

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
    } catch (err) {
      console.error(err);
      return errorJson(500, 'INTERNAL', '서버에 문제가 생겼어요. 잠시 뒤 다시 시도해 주세요');
    }
  },
} satisfies ExportedHandler<Env>;
