import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    // 클라이언트와 서버(wrangler dev)를 같은 출처처럼 쓰기 위해 /api는 Worker로 넘긴다
    proxy: { '/api': 'http://localhost:8787' },
    // ../shared 모듈 import 허용
    fs: { allow: ['..'] },
  },
});
