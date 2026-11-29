import { defineConfig } from 'vite';

export default defineConfig({
  // 화면 두 개: 마을(index.html) + 주인장 운영 대시보드(admin.html → /admin)
  build: {
    rollupOptions: {
      input: { main: 'index.html', admin: 'admin.html' },
    },
  },
  server: {
    // 클라이언트와 서버(wrangler dev)를 같은 출처처럼 쓰기 위해 /api는 Worker로 넘긴다
    // ws: true → 멀티플레이 광장 WebSocket(/api/plaza/N)도 넘긴다
    proxy: { '/api': { target: 'http://localhost:8787', ws: true } },
    // ../shared 모듈 import 허용
    fs: { allow: ['..'] },
  },
});
