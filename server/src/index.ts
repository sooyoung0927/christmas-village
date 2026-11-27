import { errorJson, json } from './http';
import { createLetter, listLetters } from './letters';
import { finishSession, getRankings, startSession } from './snowball';
import { createWish, listWishes, setWishHidden } from './wishes';

export interface Env {
  DB: D1Database;
  /** 관리자 숨김 API 토큰 (.dev.vars / wrangler secret) */
  ADMIN_TOKEN?: string;
}

const ADMIN_HIDE_RE = /^\/api\/admin\/wishes\/(\d+)\/hidden$/;
const SNOWBALL_FINISH_RE = /^\/api\/snowball\/sessions\/([^/]+)\/finish$/;

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(req.url);
    try {
      if (pathname === '/api/health') return json({ ok: true });

      if (pathname === '/api/wishes') {
        if (req.method === 'GET') return await listWishes(req, env);
        if (req.method === 'POST') return await createWish(req, env);
        return errorJson(405, 'METHOD_NOT_ALLOWED', '허용되지 않은 요청이에요');
      }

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
