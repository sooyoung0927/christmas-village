# 🎄 Christmas Village

눈 내리는 밤의 크리스마스 마을을 눈사람이 되어 돌아다니는 3D 웹사이트입니다.
트리에 소원을 걸고, 눈덩이 게임을 하고, 사진관에서 사진을 찍고, 같은 광장에 있는 사람들과 함께 대관람차·회전목마를 탈 수 있어요.

**🔗 바로 가기: https://christmas-village.christmas-village-server.workers.dev**

- 로그인 없음 — 닉네임과 눈사람 외형만 고르면 바로 입장
- 컴퓨터·휴대폰 모두 지원 (폰은 가상 조이스틱)
- 한국어 / 日本語 / English

---

## ✨ 주요 기능

| 구역 | 내용 |
|---|---|
| ⛄ 꾸미기 | 몸통 1/2/3단, 목도리·산타모자·넥타이 등 장식 여러 개, 닉네임 |
| 🎄 소원 트리 | 60자 메모(메모지 4색)를 사다리로 트리 높은 곳에 걸기, 소원 게시판(모두의 소원/내 소원), 내 소원 고치기, 신고 |
| ❄️ 눈덩이 게임 | 움직이는 판에 40초 동안 눈덩이 던지기, 일간/전체 TOP3 랭킹 |
| 🎡 대관람차 | 빈 곤돌라 타고 한 바퀴(44초), 1인칭/3인칭 전환 |
| 🎠 회전목마 | 말 6 + 썰매 2 (10자리), 가까이 가면 오르골 왈츠 |
| 📸 사진관 | 포즈·배경 글씨 선택 → 폴라로이드 프레임 합성 → 저장/공유, 친구 최대 4명 같이 찍기 |
| 🔥 캠프파이어 | 올해의 안 좋은 일을 쪽지에 적어 불에 태우기 (저장 안 함), 벤치에서 불멍·트리멍 |
| ✉️ 미래의 나에게 | 우체통에 편지 넣기, 한국 시간 12/25에 열림 |
| 🎁 숨은 선물 | 마을 곳곳 선물 7개, 찾은 수에 따라 귀마개·루돌프 뿔·왕관 장식 열림 |
| 🎹 바닥 피아노 | 밟으면 소리 나는 한 옥타브 건반 (다른 사람 발소리도 들림) |
| ☕ 자판기 | 핫초코·커피·율무차·우유 — 마시면 볼이 발그레 |
| ⛄ NPC 눈꽃이 | 대화하기, 트리 앞에서 같이 사진 찍기 |
| 🗺️ 지도 | 항공샷 지도에서 구역을 눌러 순간이동 |
| 🎵 배경음악 | Web Audio로 직접 합성한 오르골 캐롤, 음악 플레이어 |
| 👥 멀티플레이 | 광장당 30명, 위치·닉네임·외형 실시간 동기화, 손 흔들기 |
| 📱 기기 옮기기 | 10분짜리 일회용 6자리 코드로 다른 기기·브라우저에서 이어하기 |

---

## 🛠 기술 스택

### 클라이언트
- **TypeScript** + **Vite**
- **three.js** — 3D 렌더링 (외부 모델 없이 기본 도형 조합으로 모든 오브젝트 제작)
- **Web Audio API** — 배경음악·효과음을 전부 코드로 합성 (음원 파일 없음)
- **Canvas API** — 사진 캡처·폴라로이드 합성
- **Web Share API** — 사진·초대 링크 공유 (없으면 링크 복사)
- 폰트: Do Hyeon(제목), Jua(본문), M PLUS Rounded 1c(일본어)

### 서버
- **Cloudflare Workers** — REST API + 정적 파일 서빙 (주소 하나에서 사이트·API·WebSocket)
- **Durable Objects** (WebSocket Hibernation) — 멀티플레이 광장, 광장 하나 = DO 하나
- **D1** (SQLite) — 소원, 랭킹, 편지, 신고, 운영 지표, 기기 옮기기 코드
- **Cron Triggers** — 5분마다 업타임 점검, 매일 오래된 데이터 정리
- **Rate Limiting** 바인딩 — 비밀번호 대입 막기

### 개발 도구
- **Vitest** — 서버 테스트
- **Wrangler** — 로컬 개발·배포·D1 마이그레이션
- Node.js 부하 테스트 스크립트 (`scripts/loadtest.mjs`)

---

## 🏗 구조

```
┌─────────────── 브라우저 ───────────────┐
│  three.js 3D 마을 · Web Audio · Canvas │
└───────┬─────────────────────┬──────────┘
        │ HTTPS (/api/*)      │ WebSocket
        ▼                     ▼
┌─────────────── Cloudflare Worker ──────────────┐
│  정적 파일(client/dist) · REST API · 크론      │
│        │                         │             │
│        ▼                         ▼             │
│   D1 (SQLite)            Durable Object "Plaza"│
│   소원·랭킹·편지·지표      광장마다 1개, 최대 30명 │
└────────────────────────────────────────────────┘
```

### 폴더

```
Christmas_Village/
├─ client/                # 화면 (Vite + TypeScript + three.js)
│  ├─ index.html          # 게임 + 로딩 화면
│  ├─ admin.html          # 운영 대시보드 (/admin)
│  └─ src/
│     ├─ main.ts          # 시작점
│     ├─ constants.ts     # 매직 넘버 모음
│     ├─ world/           # 마을 3D 오브젝트 (트리, 사진관, 집, 가로등 …)
│     ├─ character/       # 눈사람, 이름표
│     ├─ camera/          # 카메라 조작
│     ├─ wish/ snowball/ ferris/ carousel/ photo/ piano/ vending/ letter/ hunt/ …
│     ├─ net/             # 서버 통신, 광장 WebSocket, 지표 전송
│     ├─ audio/           # 배경음악·효과음 합성
│     ├─ i18n/            # ko(기준) / ja / en
│     ├─ ui/              # HUD, 카드, 모달
│     └─ admin/           # 대시보드 화면
├─ server/                # Cloudflare Worker
│  ├─ src/
│  │  ├─ index.ts         # 라우팅
│  │  ├─ plaza.ts         # 멀티플레이 광장 (Durable Object)
│  │  ├─ wishes.ts snowball.ts letters.ts transfer.ts nickname.ts
│  │  ├─ owner.ts         # 주인장 비밀번호 확인·잠금
│  │  ├─ admin.ts metrics.ts plazaMetrics.ts   # 운영 지표
│  │  └─ filter/          # 금칙어 필터 (한·영·일)
│  ├─ migrations/         # D1 스키마 (0001 ~ 0010)
│  ├─ test/               # Vitest
│  └─ wrangler.jsonc
├─ shared/                # 클라이언트·서버가 같이 쓰는 타입·상수
├─ scripts/loadtest.mjs   # 부하 테스트
└─ loadtests/             # 부하 테스트 결과
```

---

## 🚀 실행 방법

### 준비
- Node.js 20 이상 (개발은 24에서 함)
- Cloudflare 계정 (배포할 때만)

```bash
# 의존성 설치
npm --prefix client install
npm --prefix server install

# 로컬 환경 변수
cp server/.dev.vars.example server/.dev.vars   # 값은 원하는 대로

# 로컬 D1 마이그레이션 (처음 한 번, dev 서버를 끈 상태에서)
npm run db:migrate:local
```

### 로컬 개발

터미널 두 개에서:

```bash
npm run dev:server   # 서버: wrangler dev → http://localhost:8787
npm run dev          # 화면: Vite      → http://localhost:5173 (/api는 8787로 프록시)
```

`http://localhost:5173` 접속.

### 테스트

```bash
npm test                              # 서버 테스트 (Vitest)
npm --prefix server run typecheck     # 서버 타입 검사
npm run build                         # 화면 타입 검사 + 빌드
```

### 배포

```bash
npm run build                          # client/dist 생성 (Worker가 같이 서빙)
cd server
npx wrangler d1 migrations apply christmas-village --remote   # 새 마이그레이션이 있을 때
npx wrangler deploy
```

처음 배포할 때는 비밀값을 등록합니다.

```bash
npx wrangler secret put ADMIN_TOKEN   # 소원 숨김 관리자 API
npx wrangler secret put OWNER_KEY     # '주인장' 닉네임 비밀번호 · /admin
```

### 부하 테스트

```bash
node scripts/loadtest.mjs              # 봇 1 → 30명 단계별, 단계마다 30초
```

결과는 `loadtests/*.json`과 [`loadtests/README.md`](./loadtests/README.md)에 기록됩니다.
로컬 기준 광장 정원 30명에서 왕복 지연 p95 31ms.

---

## 📐 개발 스펙

### 멀티플레이
- 광장(Durable Object)당 최대 **30명**, 꽉 차면 새 광장으로
- 위치는 사람마다 바로 보내지 않고 **100ms마다 바뀐 사람만 묶어** 한 메시지로 전송
- 접속 정보는 메모리 캐시, 위치 저장은 5초 간격
- 접속 하나가 1초에 40개 넘게 보내면 끊음
- 같은 광장에서 닉네임 중복 불가, 같은 사람이 다시 접속하면 예전 접속을 닫음
- 대관람차·회전목마는 `Date.now()` 기준으로 돌아서 모든 기기에서 같은 자리

### 데이터 저장
| 데이터 | 저장 위치 |
|---|---|
| 캐릭터(playerId, 닉네임, 외형), 숨은 선물 진행도, 설정 | 브라우저 localStorage |
| 소원, 신고, 눈덩이 랭킹, 편지, 기기 옮기기 코드 | D1 |
| 광장 접속자 위치 | Durable Object 메모리/저장소 |
| 운영 지표 (1분 요약, 90일 보관) | D1 |
| 캠프파이어 쪽지, 자판기 | 저장하지 않음 |

### 보안·운영
- **금칙어 필터**: 소원·닉네임 모두. 공백·특수문자·숫자 섞기·자모 분리·반복 글자 정규화 후 비교, 일본어는 가타카나→히라가나·반각→전각 정규화
- **rate limit**: 소원 등록 1분 1개, 소원 고치기 10초 1번, 신고 10분 5번, 손 흔들기 1.5초 간격
- **신고**: 서로 다른 3명이 신고하면 자동 숨김
- **편지**: 12/25(KST) 전에는 서버가 내용을 보내지 않음
- **눈덩이 게임**: 서버가 세션을 발급하고 점수를 검증
- **주인장 비밀번호**: IP당 1분 10번까지만 확인, 15분에 5번 틀리면 잠금 (IP는 해시로만 저장)
- **기기 옮기기 코드**: 헷갈리는 글자(0 O 1 I L) 제외, 10분 일회용, 15분에 10번 틀리면 막음
- **운영 대시보드** `/admin`: 동시 접속, 지연 p50/p95, FPS, API 오류율, 방문자, 무료 한도 사용량 등

### 렌더링
- 3D 에셋은 전부 기본 도형 조합, 소리는 전부 Web Audio 합성 → 외부 에셋 파일 없음
- 폰은 1.5배 해상도로 시작해 평균 28fps 아래면 1.25배 → 1배로 자동 조정
- 2배 미만 해상도에서는 후처리에 MSAA 4x
- 머리 위 닉네임은 3D 스프라이트가 아닌 HTML로 그려 화면 해상도 그대로 선명하게

---

## 📄 참고

- 영감: [christmas-square](https://christmas-square.vercel.app/)
- 프로젝트 규칙·상세 정책: [`CLAUDE.md`](./CLAUDE.md)
