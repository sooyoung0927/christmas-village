# 🎄 Christmas Village

눈 내리는 밤의 크리스마스 마을을 눈사람이 되어 돌아다니는 3D 웹사이트입니다.
트리에 소원을 걸고, 눈덩이 게임을 하고, 사진관에서 사진을 찍고, 같은 광장에 있는 사람들과 함께 대관람차·회전목마를 탈 수 있어요.

**🔗 바로 가기: https://christmas-village.christmas-village-server.workers.dev**

- 로그인 없음 — 닉네임과 눈사람 외형만 고르면 바로 입장
- 컴퓨터·휴대폰 모두 지원 (폰은 가상 조이스틱)
- 한국어 / 日本語 / English

---

## 📷 화면

<table>
  <tr>
    <td align="center" width="33%"><img src="./docs/screenshots/wish-tree.jpg" alt="소원 트리" width="260"><br>🎄 소원 트리</td>
    <td align="center" width="33%"><img src="./docs/screenshots/snowflake-npc.jpg" alt="NPC 눈꽃이" width="260"><br>NPC 눈꽃이</td>
    <td align="center" width="33%"><img src="./docs/screenshots/snowball.jpg" alt="눈덩이 게임" width="260"><br>눈덩이 게임</td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="./docs/screenshots/ferris-wheel.jpg" alt="대관람차" width="260"><br>🎡 대관람차</td>
    <td align="center" width="33%"><img src="./docs/screenshots/carousel.jpg" alt="회전목마" width="260"><br>🎠 회전목마</td>
    <td align="center" width="33%"><img src="./docs/screenshots/photo-studio.jpg" alt="사진관" width="260"><br>📸 사진관</td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="./docs/screenshots/campfire.jpg" alt="캠프파이어" width="260"><br>🔥 캠프파이어</td>
    <td align="center" width="33%"><img src="./docs/screenshots/mailbox.jpg" alt="미래의 나에게" width="260"><br>미래의 나에게</td>
    <td align="center" width="33%"><img src="./docs/screenshots/cookie.jpg" alt="쿠키 공방" width="260"><br>🍪 쿠키 공방</td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="./docs/screenshots/piano.jpg" alt="바닥 피아노" width="260"><br>🎹 바닥 피아노</td>
    <td align="center" width="33%"><img src="./docs/screenshots/vending.jpg" alt="자판기" width="260"><br>자판기</td>
    <td align="center" width="33%"><img src="./docs/screenshots/map.jpg" alt="지도" width="260"><br>🗺️ 지도</td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="./docs/screenshots/customize.jpg" alt="꾸미기" width="260"><br>🎨 꾸미기</td>
    <td align="center" width="33%"><img src="./docs/screenshots/music.jpg" alt="음악 플레이어" width="260"><br>🎵 음악 플레이어</td>
    <td align="center" width="33%"><img src="./docs/screenshots/season-closed.jpg" alt="시즌 종료 안내" width="260"><br>🌙 시즌 종료 안내</td>
  </tr>
</table>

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
├─ docs/screenshots/      # README 화면 사진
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

## 📊 2026 시즌 운영 결과

2026년 12월 1일부터 26일까지 열었고, 12월 27일 0시(한국 시간)에 문을 닫았습니다. 다음 시즌은 2027년 12월 1일에 열립니다.

> 시즌 종료 후 백업한 D1 운영 지표로 집계했습니다. 지표는 데이터를 비우고 새로 시작한 **12/1 17:15 이후**의 값입니다.
> 방문자는 로그인이 없어 기기·브라우저 단위로 셌고, 운영자가 점검하며 접속한 것도 들어 있습니다.

### 한눈에 보기

| 방문자 | 접속 | 최대 동시 접속 | 걸린 소원 | 업타임 점검 |
|:---:|:---:|:---:|:---:|:---:|
| **78명** | **285회** | **21명** | **61개** | **7,279회 모두 정상** |

### 방문

- 기기: 폰 49명, 컴퓨터 30명 (둘 다 쓴 1명 포함)
- 이틀 이상 찾아온 사람: 9명 (11.5%)
- 머문 시간: 접속당 평균 3.9분, 중앙값 1분, 모두 합쳐 18.4시간
- 가장 붐빈 때: **12/24 13:17**, 광장 하나에 21명

| 기간 | 접속 | 새 방문자 | 소원 | 최대 동시 접속 |
|---|---:|---:|---:|---:|
| 12/1 ~ 12/6 | 90 | 14 | 9 | 3 |
| 12/7 ~ 12/13 | 101 | 30 | 23 | 3 |
| 12/14 ~ 12/23 | 11 | 4 | 0 | 2 |
| 12/24 ~ 12/26 | 83 | 30 | 29 | 21 |

### 많이 쓴 기능

| 기능 | 기록 |
|---|---|
| 🎄 소원 트리 | 61개 (공개 53, 비공개 8), 신고 0건 |
| ❄️ 눈덩이 게임 | 기록 105개, 43명 참여, 최고 115점 |
| 🎁 숨은 선물 | 110번 발견 |
| 📋 소원 게시판 | 72번 열람 |
| 📸 사진 찍기 | 52번 |
| 🎡 대관람차 / 🎠 회전목마 | 33번 / 29번 탑승 |
| 🍪 쿠키 꾸미기 | 31개 완성 |
| ☕ 자판기 | 15잔 |
| ✉️ 미래의 나에게 | 편지 6통 |
| 🎹 바닥 피아노 | 건반 음 3,404번 |

### 성능과 안정성

| 항목 | 결과 |
|---|---|
| 서버 오류(5xx) | 0건 (API 요청 1,835건) |
| API 응답 시간 | 평균 93ms, p95 약 373ms |
| 광장 왕복 지연 | p50 약 99ms, p95 약 361ms |
| 첫 화면까지 | 중앙값 1.9초, p95 7.2초 |
| 평균 FPS | 폰 51.9, 컴퓨터 30.4 |
| 광장 메시지 | 받은 것 109,302건, 보낸 것 175,628건 |
| 브라우저 오류 | 33건 (폰 오디오 시작 실패 31, 네트워크 2) |

p50·p95는 첫 화면을 빼고 구간별 개수로 계산한 어림값입니다.

### 다음 시즌에 살펴볼 점

- **사람이 많을 때의 FPS**: 광장 평균 인원이 약 16명을 넘은 12/24에는 평균 22.9까지 떨어졌습니다. 서버는 버텼으니 화면 쪽을 먼저 봅니다.
- **컴퓨터 화질**: 컴퓨터가 폰보다 FPS가 낮았습니다. 컴퓨터는 거의 모두 높은 화질로 돌아서, 자동으로 낮추는 기준을 점검합니다.
- **폰 오디오 오류**: 브라우저 오류 대부분이 폰의 `Failed to start the audio device`였습니다.
- **짧은 방문**: 접속의 절반(142회)이 1분을 넘기지 못했습니다.

---

## 📄 참고

- 프로젝트 규칙·상세 정책: [`CLAUDE.md`](./CLAUDE.md)
