// 프로젝트 전역 튜닝 수치. 매직 넘버는 여기에 모은다.
// 단위: 거리 = 미터(월드 단위), 시간 = 초, 각도 = 라디안

// ─────────────────────────────────────────── 색상
export const COLORS = {
  // 하늘/안개
  skyTop: 0x040824,
  skyMid: 0x101a52,
  skyHorizon: 0x3c4c94,
  fog: 0x34428a,
  star: 0xfff6e0,
  snowflake: 0xf2f6ff,

  // 지형
  ground: 0xc9d4f4,
  plaza: 0xb9c5ec,
  snowbank: 0xeef3ff,
  mountainFar: 0x2a3474,
  mountainNear: 0x34408a,
  mountainSnow: 0xdbe4ff,

  // 나무
  pine: 0x1d5a3c,
  pineSnow: 0xe8f0ff,
  trunk: 0x5b3a24,
  treeGreen: 0x1f6b3f,
  treeGreenDark: 0x175530,
  treeStar: 0xffd34d,
  treeLights: [0xff4d4d, 0xffd34d, 0x4dc3ff, 0x7dff7a, 0xff8ad8, 0xfff4d6],
  ornaments: [0xd8263a, 0xf2b630, 0x3a78d8],

  // 포토존
  stageTop: 0xb3192b,
  stageRim: 0x6b3b22,
  poleRed: 0xd8263a,
  poleWhite: 0xfaf5ec,
  archGreen: 0x1d5a34,
  archBulbs: [0xfff4d6, 0xffc0c8],
  signRed: 0x8c1020,
  signGold: 0xe8b84a,

  // 산타
  santaRed: 0xc8202f,
  fur: 0xfaf7f0,
  skin: 0xf5cfb0,
  santaNose: 0xf0a090,
  black: 0x1c1c1c,
  gold: 0xe8b84a,
  cheek: 0xff9aa8,

  // 루돌프
  deerBrown: 0x7a4a2a,
  deerDark: 0x4a2c18,
  deerCream: 0xf0dcc0,
  antler: 0xc9a77a,
  rudolphNose: 0xff2233,
  scarfGreen: 0x2f7a3c,

  // 선물
  gifts: [0xd8263a, 0x2f5fb8, 0x2f8a4c, 0xf2b630],
  ribbons: [0xf2d36b, 0xffffff, 0xd8263a],

  // 눈사람
  snowman: 0xf5f8ff,
  coal: 0x222222,
  carrot: 0xff8a2a,
  twig: 0x6b4a2e,

  // 눈사람 장식
  scarf: 0xd8263a,
  scarfStripe: 0xfaf5ec,
  tie: 0x2f5fb8,
  tieKnot: 0x244a91,

  // 이동 마커
  moveMarker: 0xffc56b,

  // 눈덩이 게임 부스
  boothWood: 0x8a5a34,
  boothWoodDark: 0x5e3a20,
  boothRoof: 0xc8202f,
  /** 과녁 링 (가운데 → 바깥) */
  targetRings: [0xd8263a, 0xfaf5ec, 0x2f8a4c] as const,
  snowball: 0xf8fbff,
} as const;

// ─────────────────────────────────────────── 렌더링 / 화질
export type QualityLevel = 'high' | 'low';

export interface QualityPreset {
  /** devicePixelRatio 상한. 실제 값 = min(devicePixelRatio, maxPixelRatio) */
  maxPixelRatio: number;
  shadows: boolean;
  /** 눈 파티클 중 실제로 그릴 비율(0~1) */
  snowFraction: number;
}

export const QUALITY = {
  storageKey: 'cv.quality',
  defaultLevel: 'high' as QualityLevel,
  presets: {
    high: { maxPixelRatio: 2, shadows: true, snowFraction: 1 },
    low: { maxPixelRatio: 1, shadows: false, snowFraction: 0.45 },
  } satisfies Record<QualityLevel, QualityPreset>,
};

export const RENDER = {
  fov: 50,
  near: 0.1,
  far: 1200,
  fogNear: 45,
  fogFar: 320,
};

// ─────────────────────────────────────────── 조명
export const LIGHTS = {
  hemiSky: 0x9fb0ff,
  hemiGround: 0x3a3f72,
  hemiIntensity: 1.05,
  moonColor: 0xcdd8ff,
  moonIntensity: 1.3,
  /** 플레이어 기준 달빛 방향 오프셋 */
  moonOffset: [25, 40, 18] as const,
  shadowMapSize: 2048,
  shadowExtent: 32,
  shadowBias: -0.0005,
  treeGlowColor: 0xffb060,
  treeGlowIntensity: 60,
  treeGlowDistance: 32,
  treeGlowDecay: 1.4,
  treeGlowHeight: 5,
  stageLightColor: 0xffd6a8,
  stageLightIntensity: 45,
  stageLightDistance: 22,
  stageLightDecay: 1.4,
};

// ─────────────────────────────────────────── 월드 배치
export const WORLD = {
  seed: 20261201,
  groundRadius: 400,
  /** 플레이어가 걸어다닐 수 있는 반경 */
  walkRadius: 44,
  plazaRadius: 14,
  playerSpawn: { x: 0, z: 22 },
};

export const SKY = {
  radius: 600,
  starCount: 1800,
  starRadius: 560,
  /** 별이 나타나는 최소 고도(sin 값) */
  starMinElevation: 0.06,
  starSizeMin: 1.2,
  starSizeMax: 3.2,
};

export const SNOW = {
  count: 5000,
  /** 플레이어 주변을 감싸는 눈 상자 크기 (x, y, z) */
  box: [70, 30, 70] as const,
  speedMin: 0.9,
  speedMax: 2.2,
  sizeMin: 0.07,
  sizeMax: 0.17,
  /** 원근 크기 배율(px) */
  sizeScale: 320,
  sway: 0.6,
};

export const SNOWBANKS = {
  count: 60,
  ringRadius: 48,
  ringJitter: 4,
  sizeMin: 1.2,
  sizeMax: 3.2,
};

export const MOUNTAINS = {
  far: { count: 22, radius: 260, radiusJitter: 30, heightMin: 50, heightMax: 95, baseMin: 45, baseMax: 75 },
  near: { count: 18, radius: 175, radiusJitter: 20, heightMin: 25, heightMax: 50, baseMin: 30, baseMax: 50 },
  radialSegments: 6,
  snowCapRatio: 0.32,
};

export const PINES = {
  count: 170,
  innerRadius: 52,
  outerRadius: 140,
  scaleMin: 1.4,
  scaleMax: 3.2,
  colliderRadius: 0.9,
  radialSegments: 7,
  trunk: { radiusTop: 0.22, radiusBottom: 0.3, height: 1.2 },
  /** 아래 → 위 순서 */
  tiers: [
    { radius: 2.0, height: 2.4, y: 1.0 },
    { radius: 1.55, height: 2.1, y: 2.3 },
    { radius: 1.1, height: 1.8, y: 3.5 },
  ],
  snowCapHeight: 0.75,
  /** 포토존 주변에서는 나무를 심지 않는다 */
  photoZoneClearance: 16,
};

// ─────────────────────────────────────────── 중앙 트리
export const TREE = {
  position: { x: 0, z: 0 },
  potRadius: 1.6,
  potHeight: 1.0,
  trunkHeight: 1.6,
  radialSegments: 10,
  tiers: [
    { radius: 5.0, height: 4.2, y: 1.6 },
    { radius: 4.2, height: 3.8, y: 3.8 },
    { radius: 3.4, height: 3.4, y: 5.8 },
    { radius: 2.5, height: 3.0, y: 7.6 },
    { radius: 1.6, height: 2.6, y: 9.2 },
  ],
  starOuter: 0.95,
  starInner: 0.42,
  starDepth: 0.25,
  starY: 12.2,
  starSpin: 0.6,
  lightRadius: 0.13,
  /** 단 반경 1m당 전구 개수 */
  lightsPerRadius: 9,
  lightTwinkleSpeedMin: 1.5,
  lightTwinkleSpeedMax: 4,
  ornamentRadius: 0.26,
  ornamentsPerRadius: 3,
  colliderRadius: 4.0,
  giftCount: 7,
};

// ─────────────────────────────────────────── 포토존
export const PHOTO_ZONE = {
  position: { x: -24, z: -8 },
  stageRadius: 6.5,
  stageHeight: 0.45,
  rimRadius: 6.9,
  rimHeight: 0.22,
  radialSegments: 40,
  arch: {
    z: -3.4,
    halfWidth: 5.2,
    poleRadius: 0.3,
    stripeHeight: 0.5,
    stripeCount: 12,
    tubeRadius: 0.3,
    /** 아치 곡선 세로 납작함 */
    arcScaleY: 0.45,
    bulbCount: 14,
    bulbRadius: 0.16,
    signWidth: 5.4,
    signHeight: 1.35,
    signDepth: 0.25,
  },
  santa: { x: -2.2, z: -1.4, rotY: 0.25, colliderRadius: 1.3 },
  reindeer: { x: 2.7, z: -1.2, rotY: -0.35, colliderRadius: 1.5 },
  gifts: [
    { x: -4.4, z: 0.6, size: 0.8 },
    { x: -3.6, z: 1.6, size: 0.6 },
    { x: 4.6, z: 1.2, size: 0.7 },
  ],
  flankPines: [
    { x: -8.6, z: -1.5, scale: 1.8 },
    { x: 8.6, z: -1.5, scale: 1.8 },
  ],
  waveSpeed: 4,
  waveAmplitude: 0.35,
};

// ─────────────────────────────────────────── 플레이어(눈사람)
export const SNOWMAN = {
  /** 몸통 단수별 구 반지름 (아래 → 위) */
  tierRadii: {
    1: [0.62],
    2: [0.55, 0.42],
    3: [0.55, 0.44, 0.35],
  } as Record<1 | 2 | 3, number[]>,
  /** 위아래 구가 겹치는 정도 (1 = 딱 붙음) */
  stackFactor: 0.78,
  /** 맨 아래 구가 바닥에 파묻히는 정도 */
  sinkFactor: 0.92,
  sphereSegments: 24,
  walkFrequency: 11,
  walkBob: 0.06,
  walkTilt: 0.09,
  airStretch: 0.06,
};

export const PLAYER = {
  radius: 0.5,
  speed: 5.5,
  acceleration: 12,
  turnSpeed: 12,
  jumpSpeed: 6.5,
  gravity: 18,
  arriveDistance: 0.25,
  /** 클릭 이동 중 이 시간 동안 진전이 없으면 포기 */
  stuckTimeout: 0.4,
};

// ─────────────────────────────────────────── 카메라 / 입력
export const CAMERA = {
  initialYaw: 0,
  initialPitch: 0.3,
  minPitch: 0.05,
  maxPitch: 1.3,
  initialDistance: 10,
  minDistance: 3.5,
  maxDistance: 22,
  focusHeight: 1.1,
  rotateSpeed: 0.006,
  followSharpness: 10,
  zoomSharpness: 10,
  minHeightAboveGround: 0.4,
};

export const INPUT = {
  /** 이 거리(px) 이상 움직이면 탭이 아니라 드래그 */
  tapMaxMove: 6,
  tapMaxDuration: 400,
  wheelZoomSpeed: 0.0012,
};

export const MOVE_MARKER = {
  innerRadius: 0.28,
  outerRadius: 0.42,
  pulseSpeed: 6,
  pulseAmount: 0.15,
  lifetime: 2.5,
};

export const CAMERA_VIEW = {
  /** setView 전환 속도 */
  sharpness: 6,
};

// ─────────────────────────────────────────── 눈사람 장식 (머리 반지름 hr 기준 배율)
export const ACCESSORY = {
  scarf: {
    /** 머리 중심에서 목까지 내려가는 비율 (2·3단 / 1단) */
    neckDrop: 0.72,
    neckDropSingle: 0.5,
    tube: 0.17,
    tailWidth: 0.32,
    tailLength: 0.8,
    tailDepth: 0.1,
  },
  santaHat: {
    /** 머리 중심에서 챙까지 올라가는 비율 */
    brimRise: 0.6,
    brimTube: 0.17,
    coneHeight: 1.25,
    tilt: -0.35,
    tiltBack: -0.15,
    pompom: 0.2,
  },
  tie: {
    knotSize: 0.1,
    bladeTop: 0.07,
    bladeBottom: 0.12,
    bladeLength: 0.38,
    /** 몸통 구 위에서의 위치 (pitch) */
    knotPitch: 0.8,
    bladePitch: 0.45,
  },
};

// ─────────────────────────────────────────── 프로필 / 온보딩
export const PROFILE = {
  storageKey: 'cv.profile',
  playerIdKey: 'cv.playerId',
  defaultAppearance: { tiers: 2, accessory: 'none' } as const,
};

export const ONBOARDING_CAMERA = {
  /** 눈사람 정면에서 보되, 아래쪽 카드에 가리지 않게 화면 위쪽으로 올려 보여준다 */
  pitch: 0.15,
  /** 거리 = distanceBase + 키 × distancePerHeight (키 큰 눈사람도 화면에 들어오게) */
  distanceBase: 2.6,
  distancePerHeight: 1.3,
  /** 바라보는 높이 = 키 × focusRatio */
  focusRatio: 0.5,
  /** 화면 높이 대비 위로 올리는 비율 */
  screenOffsetY: 0.24,
};

export const NAME_TAG = {
  fontSize: 56,
  canvasHeight: 88,
  paddingX: 28,
  /** 월드 단위 높이 */
  worldHeight: 0.34,
  /** 머리 꼭대기 위 간격 */
  offset: 0.4,
  background: 'rgba(255, 248, 235, 0.92)',
  border: '#f3e2c4',
  text: '#5a3a22',
};

// ─────────────────────────────────────────── 소원 트리
/** 메모지 4색 (3D·UI 공용) */
export const WISH_PAPER = {
  yellow: { hex: 0xfff1a8, css: '#fff1a8', label: '노랑' },
  pink: { hex: 0xffc9d6, css: '#ffc9d6', label: '분홍' },
  sky: { hex: 0xc4e4ff, css: '#c4e4ff', label: '하늘' },
  mint: { hex: 0xc8f2d4, css: '#c8f2d4', label: '연두' },
} as const;

export const WISH_TREE = {
  /** 트리 중심에서 이 거리 안이면 "소원 걸기" 버튼 표시 (사다리에서 내려온 자리도 포함되게) */
  interactRadius: 8.5,
  /** 높이 선택별로 메모를 거는 트리 단(TREE.tiers 인덱스). 단 가장자리(가지 끝) 아래에 매단다 */
  heightTiers: { low: [0, 1], mid: [2], high: [3, 4] } as Record<'low' | 'mid' | 'high', number[]>,
  heightLabels: { low: '아래', mid: '중간', high: '꼭대기' },
  /** 가지 끝에서 메모 중심까지 내려오는 거리 */
  hangBelowEdge: 0.5,
  /** 가지 끝 반지름 대비 메모 위치 (1 = 끝) */
  edgeInset: 0.97,
  /** id 기반 흩뿌림 (같은 소원은 모든 사람에게 같은 자리) */
  jitterY: 0.12,
  jitterAngle: 0.18,
  refreshInterval: 90,
};

/** 소원 위치 고르기 (트리 표면에 직접 거는 메모) */
export const WISH_PLACE = {
  /** 원뿔 표면에서 메모 중심까지 띄우는 거리 */
  surfaceOffset: 0.07,
  /** 10각 원뿔 면 중심은 꼭짓점보다 안쪽이라 반지름을 살짝 줄인다 */
  surfaceInset: 0.96,
  /** 메모를 표면 기울기에 맞춰 눕히는 최대 각도 */
  maxTilt: 0.6,
  /** 윗단 밑면이 메모 중심보다 이 거리 안쪽 위에 있으면 그 가지 끝에 매단다 */
  overhangZone: 0.9,
  /** 다른 메모 중심과 이보다 가까우면 걸 수 없음 */
  minGap: 0.8,
  /** 처음 미리보기 높이 */
  startY: 3.4,
  /** 빈자리 찾기: 각도/높이 탐색 간격 */
  searchAngleStep: 0.25,
  searchYStep: 0.7,
  previewOpacity: 0.95,
  previewPulseSpeed: 4,
  /** 미리보기 뒤 주황 테두리 (메모보다 이만큼 크게) */
  frameMargin: 0.12,
  frameColor: 0xffa53a,
  frameBlockedColor: 0xff3a3a,
  blockedColor: 0xff7a7a,
  /** ◀ ▶ 한 번에 트리를 도는 각도 */
  rotateStep: Math.PI / 6,
  camera: { pitch: 0.12, distance: 12 },
  /** 카메라가 바라보는 높이 = 미리보기 높이를 이 범위로 */
  focusMin: 2.5,
  focusMax: 8,
};

export const MEMO = {
  width: 0.9,
  height: 0.68,
  /** 밤에도 읽히도록 메모지 자체 발광 */
  glow: 0.35,
  canvasWidth: 240,
  canvasHeight: 180,
  fontSize: 22,
  lineHeight: 28,
  maxLines: 4,
  padding: 18,
  tilt: 0.18,
  swaySpeed: 1.2,
  swayAmount: 0.05,
  popDuration: 0.35,
  pinColor: 0xd8263a,
};

export const LADDER = {
  /** 트리 중심에서 사다리 발까지 최소 거리 */
  baseRadius: 5.2,
  /** 기울기: 1m 오를 때 트리 쪽으로 다가가는 거리 (트리 가지 끝 라인과 비슷하게) */
  slope: 0.45,
  railSpacing: 0.62,
  railRadius: 0.05,
  rungRadius: 0.035,
  rungSpacing: 0.38,
  /** 메모를 건 가지 끝 바로 아래에 기댄다 */
  topBelowEdge: 0.15,
  /** 아래쪽 가지 끝과 사다리 사이 최소 간격 (눈사람 몸이 파묻히지 않게) */
  clearance: 0.55,
  /** 이보다 적게 오르면 사다리 없이 건다 */
  minClimb: 0.3,
  color: 0x9a6a3e,
  growDuration: 0.4,
};

export const HANG = {
  walkDuration: 0.7,
  climbSpeed: 2.6,
  /** 사다리 앞쪽(바깥)으로 떨어져 서는 거리 */
  standOff: 0.55,
  /** 손이 메모에 닿도록 머리 꼭대기를 메모 높이보다 이만큼 위로 */
  reachAbove: 0.1,
  pauseAtTop: 0.9,
  camera: { pitch: 0.28, distance: 12, focusHeight: 1.2 },
};

// ─────────────────────────────────────────── 눈덩이 게임
/**
 * 부스 로컬 좌표: +Z가 광장 중앙 쪽. 플레이어는 +Z 쪽 던지는 자리에서 -Z 쪽 과녁을 향해 던진다.
 * 과녁마다 깊이(z)와 높이(y)가 달라 앞 과녁이 뒤 과녁을 가릴 수 있다.
 */
export const SNOWBALL_BOOTH = {
  position: { x: 24, z: -8 },
  /** 던지는 자리에서 이 거리 안이면 "눈덩이 게임" 버튼 표시 */
  interactRadius: 6,
  throwSpot: { x: 0, z: 5 },
  /** 과녁 구역을 두르는 낮은 울타리 (앞줄 z, 좌우 x) */
  fence: { z: 3.6, sideX: 6, height: 0.75, postSize: 0.14, postSpacing: 1.2, barHeight: 0.08 },
  counter: { width: 3.2, height: 1.0, depth: 0.6 },
  backWall: { width: 12, height: 5.2, depth: 0.3, z: -8.2 },
  sign: { width: 6.4, height: 1.3, y: 6, canvasWidth: 640, canvasHeight: 130, text: '☃️ 눈덩이 던지기' },
  post: { radius: 0.18, height: 6.6 },
  railHalfLength: 5.2,
  railHeight: 0.15,
  railWidth: 0.3,
  /** 과녁 줄: 깊이, 과녁 중심 높이, 왕복 반폭, 기본 속도(위상 rad/s), 시작 위상 */
  targets: [
    { z: -3.4, y: 1.1, range: 3.8, speed: 1.1, phase: 0 },
    { z: -5.2, y: 2.4, range: 4.2, speed: 0.85, phase: 2.1 },
    { z: -7.0, y: 3.7, range: 4.4, speed: 1.35, phase: 4.2 },
  ],
  /** 링 반지름 (가운데 → 바깥), SNOWBALL_RING_SCORES와 같은 순서 */
  ringRadii: [0.2, 0.42, 0.66],
  ringDepth: 0.08,
  standRadius: 0.06,
  /** 맞으면 흔들림 */
  wobbleAmount: 0.45,
  wobbleSpeed: 18,
  wobbleDecay: 5,
  /** 울타리·벽을 따라 놓는 원 충돌체 간격/반지름 */
  blockerSpacing: 0.8,
  blockerRadius: 0.45,
  /** 쉬는 동안 과녁 속도 배율 */
  idleSpeed: 0.6,
  snowPiles: [
    { x: -2.4, z: 4.4, r: 0.5 },
    { x: 2.5, z: 4.3, r: 0.42 },
  ],
};

export const SNOWBALL_GAME = {
  /** 끝날 때 과녁 속도 배율 (시작은 1) */
  maxSpeedMultiplier: 2.6,
  ballRadius: 0.13,
  gravity: 9.8,
  /** 조준점까지 수평 속도 → 비행 시간 = 거리 / throwSpeed */
  throwSpeed: 17,
  minFlightTime: 0.3,
  maxFlightTime: 1.1,
  /** 링 판정 여유 (공 반지름 대비) */
  hitTolerance: 0.5,
  ballLifetime: 3,
  poolSize: 24,
  /** 던지는 손 위치: 플레이어 기준 오른쪽, 머리 높이 비율 */
  handRight: 0.45,
  handHeightRatio: 0.75,
  splatDuration: 0.5,
  splatScale: 3.2,
  walkDuration: 0.6,
  camera: { pitch: 0.2, distance: 5.2, focusHeight: 2.4 },
  popupDuration: 900,
};

export const TOAST = {
  duration: 2600,
  /** 안내가 긴 토스트 */
  longDuration: 4200,
};
