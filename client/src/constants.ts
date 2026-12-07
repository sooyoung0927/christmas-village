// 프로젝트 전역 튜닝 수치. 매직 넘버는 여기에 모은다.
// 단위: 거리 = 미터(월드 단위), 시간 = 초, 각도 = 라디안

// ─────────────────────────────────────────── 색상
export const COLORS = {
  // 하늘/안개
  skyTop: 0x050a26,
  skyMid: 0x1c2462,
  skyHorizon: 0x6a4f8e,
  /** 지평선 바로 위 노을빛 */
  skyGlow: 0xe39a86,
  fog: 0x3b3772,
  star: 0xfff6e0,
  /** 눈송이: 불빛 번짐 대상이 되지 않게 살짝 어둡게 */
  snowflake: 0xc9d2ee,

  // 지형
  ground: 0xc6cdec,
  plaza: 0xcfc6e0,
  snowbank: 0xeef3ff,
  mountainFar: 0x2a3474,
  mountainNear: 0x34408a,
  mountainSnow: 0xdbe4ff,

  // 나무
  pine: 0x1d5a3c,
  pineSnow: 0xe8f0ff,
  trunk: 0x5b3a24,
  treeGreen: 0x175a36,
  treeGreenDark: 0x0f3d24,
  treeStar: 0xffd34d,
  /** 따뜻한 전구색 위주 (가끔 빨강) */
  treeLights: [0xffd27a, 0xffe7b0, 0xffc45e, 0xfff1d0, 0xff8a5a],
  ornaments: [0xc8202f, 0xe8b84a, 0x9a1830, 0xf3d9a0],
  garland: 0xe8b84a,

  // 공용 장식 (산타모자, 볼, 트리 화분, 금테)
  treePot: 0xb3192b,
  santaRed: 0xc8202f,
  fur: 0xfaf7f0,
  gold: 0xe8b84a,
  cheek: 0xff9aa8,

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
  /** 불빛 번짐 후처리 */
  bloom: boolean;
}

export const QUALITY = {
  storageKey: 'cv.quality',
  defaultLevel: 'high' as QualityLevel,
  presets: {
    high: { maxPixelRatio: 2, shadows: true, snowFraction: 1, bloom: true },
    // 폰(자동으로 low)에서도 전구·창문이 반짝이도록 번짐은 켠다.
    // 1배로 그리면 고해상도 폰 화면에서 계단이 보여서 1.5배로 그리고, 느리면 adaptive가 1배로 내린다
    // 눈송이가 반짝임의 큰 몫이라 폰도 0.7까지 내린다 (0.45는 노트북보다 휑해 보였다)
    low: { maxPixelRatio: 1.5, shadows: false, snowFraction: 0.7, bloom: true },
  } satisfies Record<QualityLevel, QualityPreset>,
  /**
   * 느린 기기에서 픽셀 비율 자동 낮추기. 한 번에 1배로 떨어뜨리면 (줌아웃해 물체가 많이 보일 때 자주 걸렸다)
   * 화면이 확 흐려져서, 단계별로 조금씩 내린다. 내린 뒤에는 다시 올리지 않는다
   */
  adaptive: {
    /** 이 시간(초) 동안의 평균 FPS로 판단 */
    sampleSeconds: 5,
    /** 평균 FPS가 이보다 낮으면 한 단계 내린다 */
    lowFps: 28,
    /** 차례로 내려갈 픽셀 비율 (지금 값보다 낮은 것만 쓴다) */
    fallbackSteps: [1.25, 1],
    /** 처음 몇 초는 셰이더 준비로 느리니 건너뛴다 */
    warmupSeconds: 6,
  },
};

/** 화면 후처리 (불빛 번짐 → 비네트 → ACES 톤매핑) */
export const POSTFX = {
  exposure: 1.0,
  bloomStrength: 0.7,
  bloomRadius: 0.45,
  /** 이보다 밝은 것만 번진다. 조명 받은 눈·눈송이는 넘지 않고, 발광 전구·창문(GLOW > 1)만 넘도록 */
  bloomThreshold: 1.45,
  /** 후처리 화면의 계단 현상 줄이기 (픽셀 비율 2 미만일 때만, WebGL2 MSAA, 렌더러 antialias는 후처리를 거치면 적용되지 않는다) */
  msaaSamples: 4,
  vignetteOffset: 1.0,
  vignetteDarkness: 1.15,
};

/** 빛나야 하는 것의 밝기 배율 (1 초과 = 번짐 대상) */
export const GLOW = {
  bulb: 3.6,
  window: 2.5,
  lantern: 3.6,
  star: 4.0,
};

export const RENDER = {
  fov: 50,
  /**
   * 세로 화면(폰)은 세로 화각 50도면 가로로 25도밖에 안 보여서 답답하다.
   * 가로 화각이 minHorizontal은 되도록 세로 화각을 넓히되 maxVertical까지만 (더 넓으면 가장자리가 늘어나 보인다)
   */
  portraitFov: { minHorizontal: 40, maxVertical: 68 },
  near: 0.1,
  far: 1200,
  fogNear: 45,
  fogFar: 320,
};

// ─────────────────────────────────────────── 조명
export const LIGHTS = {
  hemiSky: 0x8f9cf0,
  hemiGround: 0x6a4a52,
  hemiIntensity: 0.62,
  moonColor: 0xb9c6ff,
  moonIntensity: 0.75,
  /** 플레이어 기준 달빛 방향 오프셋 */
  moonOffset: [25, 40, 18] as const,
  shadowMapSize: 2048,
  shadowExtent: 32,
  shadowBias: -0.0005,
  /** 그림자 가장자리 부드럽게 (PCF 샘플 반경, 텍셀 단위) */
  shadowRadius: 2,
  treeGlowColor: 0xffb45a,
  treeGlowIntensity: 55,
  treeGlowDistance: 30,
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
  /** 플레이어가 걸어다닐 수 있는 반경 (바깥은 집들이 둘러싼다) */
  walkRadius: 40,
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
  count: 70,
  ringRadius: 41.5,
  ringJitter: 0.8,
  sizeMin: 0.9,
  sizeMax: 2.0,
};

export const MOUNTAINS = {
  far: { count: 22, radius: 260, radiusJitter: 30, heightMin: 50, heightMax: 95, baseMin: 45, baseMax: 75 },
  near: { count: 18, radius: 175, radiusJitter: 20, heightMin: 25, heightMax: 50, baseMin: 30, baseMax: 50 },
  radialSegments: 6,
  snowCapRatio: 0.32,
};

export const PINES = {
  count: 150,
  /** 집들 뒤쪽 멀리만 */
  innerRadius: 64,
  outerRadius: 150,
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
  /** 사진관 주변에서는 나무를 심지 않는다 */
  studioClearance: 14,
  /** 전구를 감은 전나무: 감는 바퀴 수, 시작 높이, 꼭대기에서 남기는 높이 (배율 1 기준) */
  lightTurns: 3.4,
  lightStart: 0.9,
  lightTopGap: 1.4,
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
  /** 별 뒤 빛무리 크기 */
  starHalo: 3.2,
  /** 보이는 단의 둘레 분할 (가지 끝 들쭉날쭉). 소원 위치 계산용 TREE.radialSegments와는 별개 */
  tierSegments: 22,
  /** 가지 끝 사이 홈: 반지름을 이만큼 줄이고 위로 올린다 (단 높이 비율) */
  notchInset: 0.8,
  notchLift: 0.12,
  lightRadius: 0.075,
  /** 단 반경 1m당 전구 개수 */
  lightsPerRadius: 30,
  lightTwinkleSpeedMin: 1.5,
  lightTwinkleSpeedMax: 4,
  ornamentRadius: 0.17,
  ornamentsPerRadius: 4,
  /** 금색 장식줄: 아래→위로 감는 바퀴 수 */
  garlandTurns: 5.5,
  garlandRadius: 0.05,
  colliderRadius: 4.0,
  giftCount: 7,
};

// ─────────────────────────────────────────── 사진관 (포토 스튜디오 건물)
/**
 * 로컬 좌표: +Z가 광장 중앙(정면). 앞벽 z=0, 뒷벽 z=-depth, 가운데 x=0.
 * 정면에 네온 간판 + 줄무늬 차양 + 큰 출입구, 안에는 사진 기기(키오스크)와 촬영 배경.
 */
export const PHOTO_STUDIO = {
  /** 광장 가운데 기준 방향 2.9, 거리 24 (지도 왼쪽. 문 앞길이 쿠키 공방과 겹치지 않고 회전목마와 넉넉히 떨어지게) */
  position: { x: -23.30, z: 5.74 },
  width: 9,
  depth: 7.5,
  wallHeight: 4.2,
  wallThickness: 0.25,
  door: { halfWidth: 2.6, height: 3.1 },
  roof: { overhang: 0.45, rise: 2.1, thickness: 0.22, snow: 0.16 },
  timber: 0.16,
  sign: { width: 6.8, height: 1.75, depth: 0.3, y: 5.0, canvasWidth: 1024, canvasHeight: 264, subtitle: 'SELF STUDIO' },
  awning: { width: 6.4, depth: 1.5, drop: 0.55, y: 3.55, valance: 0.3, stripes: 12 },
  window: { width: 1.0, height: 1.25, y: 1.55 },
  kiosk: { x: -1.95, z: -1.75, width: 0.85, height: 1.85, depth: 0.7 },
  /** 지도·초대 링크로 도착하는 곳: 출입구 앞 (정면에서 이만큼 밖) */
  entranceOut: 3.4,
  /** 기기에서 이 거리 안이면 "사진 찍기" 버튼, 이 거리 안에서 탭하면 바로 시작 */
  interactRadius: 3.4,
  tapRadius: 14,
  /** 서는 자리: 배경판(x=0) 정가운데 앞 */
  photoSpot: { x: 0, z: -4.9 },
  /**
   * 실내 조명: 눈사람 머리 바로 위에 두면 키 큰 눈사람(3단·모자)이 하얗게 날아가서
   * 출입구 쪽 천장(카메라와 눈사람 사이)에서 비춘다. z = 바깥 벽에서 방 안쪽으로 들어간 거리
   */
  roomLight: { intensity: 18, distance: 12, decay: 1.5, z: -2.0, belowCeiling: 0.3 },
  backdrop: { width: 6.4, height: 3.7, inset: 0.06 },
  flankPines: [
    { x: -5.6, z: 0.9, scale: 1.1 },
    { x: 5.6, z: 0.9, scale: 1.1 },
  ],
  blockerSpacing: 0.7,
  blockerRadius: 0.35,
  colors: {
    plaster: 0xf3e3c8,
    timber: 0x4e3122,
    roof: 0x6e2f28,
    /** 실내 벽지: 짙은 초록 두 줄무늬 + 금색 별 (decor.ts wallpaperTexture) */
    wallpaperA: '#1f4a35',
    wallpaperB: '#25573f',
    wallpaperStar: '#e8c46a',
    floorA: '#f3e6cc',
    floorB: '#a9323b',
    backdrop: 0x173f2d,
    kioskBody: 0xfdf6ee,
    kioskTrim: 0xc8303c,
    kioskScreenTop: '#a8dcc0',
    kioskScreenBottom: '#ffbcbc',
    windowGlow: 0xffc875,
    signLight: 0xff9ad8,
    roomLight: 0xffe2b8,
  },
  /** 실내 크리스마스 장식 (world/photoStudio/decor.ts). 좌표는 사진관 로컬 (앞벽 z=0, 뒷벽 z=-depth) */
  decor: {
    wallpaperRepeat: [5, 2.4] as [number, number],
    /** 벽 아래 판자 (붉은 징두리) + 금색 띠 */
    wainscot: { height: 1.1, depth: 0.05, color: 0x8a2230, rail: 0.07 },
    /** 배경판 둘레 솔가지 장식 */
    garland: { spacing: 0.11, tuft: 0.12, sideDown: 2.6, color: 0x2e6b3a, colorB: 0x3d8048 },
    ornaments: { every: 5, radius: 0.065, colors: [0xd8303a, 0xe8b84a, 0xf3efe4] },
    bow: { color: 0xd02a36, scale: 0.32 },
    /** 왼쪽 뒤 구석 선물 더미 */
    gifts: {
      x: -3.7,
      z: -6.6,
      colliderRadius: 0.75,
      boxes: [
        { x: 0, z: 0, w: 0.75, h: 0.6, d: 0.7, color: 0xc8303c, ribbon: 0xe8c46a, rot: 0.2 },
        { x: 0.05, z: 0.02, w: 0.5, h: 0.42, d: 0.48, color: 0x2e7a4a, ribbon: 0xf3efe4, rot: -0.35, stackOn: 0 },
        { x: 0.1, z: 0.6, w: 0.42, h: 0.36, d: 0.42, color: 0xf3efe4, ribbon: 0xc8303c, rot: 0.5 },
        { x: 0.55, z: -0.2, w: 0.36, h: 0.3, d: 0.36, color: 0xe8b84a, ribbon: 0x2e7a4a, rot: -0.1 },
      ],
    },
    /** 오른쪽 뒤 구석 작은 트리 (전나무 모양 재사용) */
    tree: { x: 3.55, z: -6.45, scale: 0.38, colliderRadius: 0.75, ornaments: 14, star: 0xffd65a },
    /** 배경판 양옆 커다란 지팡이 사탕 */
    candyCane: { x: 2.75, z: -6.95, height: 1.55, hook: 0.26, radius: 0.07, stripes: 9 },
    /** 옆벽 리스 */
    wreath: { y: 2.55, z: -3.9, radius: 0.42, tube: 0.13 },
  },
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
  /** 팔이 세로축에서 바깥으로 벌어진 기본 각도 */
  armRest: 1.0,
};

/** 포토존 포즈. 팔 각도는 세로축에서 바깥으로 벌린 각 (작을수록 위, 음수면 머리 위로 모음) */
export const SNOWMAN_POSE = {
  armRest: 1.0,
  waveArm: 0.2,
  waveAmount: 0.35,
  waveSpeed: 9,
  waveTilt: 0.08,
  cheerArm: 0.3,
  cheerSpeed: 6,
  cheerHop: 0.15,
  heartArm: -0.45,
  heartTilt: 0.2,
  heartSpeed: 2,
  heartSway: 0.05,
  jumpArm: 0.35,
  jumpSpeed: 4,
  jumpHeight: 0.75,
};

export const PLAYER = {
  radius: 0.5,
  speed: 5.5,
  acceleration: 12,
  turnSpeed: 12,
  jumpSpeed: 6.5,
  gravity: 18,
};

// ─────────────────────────────────────────── 카메라 / 입력
export const CAMERA = {
  initialYaw: 0,
  /** 기본 내려다보는 각도. 0.3은 바닥이 화면 절반 넘게 보여서 낮춤 */
  initialPitch: 0.18,
  /** 음수 = 카메라가 낮게 내려가 위를 올려다본다 (트리 꼭대기 소원 등) */
  minPitch: -0.75,
  maxPitch: 1.3,
  /** 위를 올려다볼수록(pitch<0) 초점을 이만큼까지 머리 위로 올린다 (내 눈사람이 시야를 덜 가리게) */
  lookUpLift: 1.3,
  /** 카메라가 내 머리(발밑 + headHeight)에 이보다 가까우면 내 눈사람을 숨긴다 (올려다볼 때만, 화면을 가리지 않게) */
  hidePlayerDistance: 3.0,
  headHeight: 1.6,
  /** 1인칭: 고개를 위아래로 돌릴 수 있는 한계 (아래로 +, 위로 -) */
  firstPersonPitch: { min: -1.2, max: 1.2 },
  initialDistance: 10,
  /** 터치 화면(폰)은 화면이 좁아서 기본으로 더 멀리서 본다 */
  touchInitialDistance: 12,
  minDistance: 3.5,
  maxDistance: 22,
  /** 머리 위 이 높이를 바라본다. 높을수록 내 눈사람이 화면 아래로 가고 앞쪽 풍경이 더 보인다 */
  focusHeight: 2.5,
  rotateSpeed: 0.006,
  followSharpness: 10,
  zoomSharpness: 10,
  minHeightAboveGround: 0.4,
  /** 건물에 가리면 그 앞으로 당겨 오는데, 벽에서 이만큼 띄운다 */
  occlusionPadding: 0.3,
  occlusionMinDistance: 0.8,
  /** 가림이 풀리면 이 속도로 원래 거리로 돌아간다 */
  occlusionReleaseSharpness: 4,
  /** 카메라를 가리는 물체만 이 레이어에 올린다 (눈송이·스프라이트 등은 검사 안 함) */
  occluderLayer: 1,
};

/** 모바일 가상 조이스틱 */
export const JOYSTICK = {
  /** 손잡이가 움직일 수 있는 반지름 (px) */
  radius: 36,
  /** 이 비율 안쪽은 멈춤으로 본다 */
  deadZone: 0.15,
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
  earmuffs: {
    /** 머리띠 굵기, 귀마개 털공 크기 (머리 반지름 배율) */
    band: 0.06,
    puff: 0.32,
    color: 0xf7a8c4,
    bandColor: 0xfaf5ec,
  },
  antlers: {
    length: 0.75,
    radius: 0.05,
    spread: 0.45,
    color: 0x9a6a3e,
    /** 루돌프 빨간 코 */
    nose: 0xff2a2a,
  },
  crown: {
    height: 0.42,
    radius: 0.62,
    points: 5,
    color: 0xf2c14e,
    gems: [0xd8263a, 0x2f8ad8, 0x2fb86a],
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
/** 화면 언어 (i18n/) */
export const I18N = {
  storageKey: 'cv.lang',
  /** 브라우저 언어가 한·일·영 어느 것도 아니면 (중국어 등) */
  fallback: 'en' as const,
  /** 언어를 바꿔 다시 불러올 때 꾸미던 내용을 잠깐 담아 두는 곳 (sessionStorage) */
  draftKey: 'cv.obDraft',
};

export const PROFILE = {
  storageKey: 'cv.profile',
  playerIdKey: 'cv.playerId',
  /** 주인장 비밀번호 (맞힌 기기에만 저장) */
  ownerKeyKey: 'cv.ownerKey',
  defaultAppearance: { tiers: 2, accessories: [] } as const,
};

export const ONBOARDING_CAMERA = {
  /** 눈사람 정면에서 보되, 아래쪽 카드에 가리지 않게 화면 위쪽으로 올려 보여준다 */
  pitch: 0.15,
  /** 거리 = distanceBase + 키 × distancePerHeight (키 큰 눈사람도 화면에 들어오게) */
  distanceBase: 2.6,
  distancePerHeight: 1.3,
  /** 바라보는 높이 = 키 × focusRatio */
  focusRatio: 0.5,
  /** 화면 높이 대비 위로 올리는 비율 (카드 크기를 아직 모를 때) */
  screenOffsetY: 0.24,
  /**
   * 카드 위 빈자리에 눈사람을 맞춘다: 빈자리(화면 높이 대비 비율)의 이 지점에 눈사람 가운데를 두고,
   * 빈자리가 fitFreeRatio보다 좁으면(폰) 그만큼 멀리서 찍어 다 보이게 (최대 maxDistanceScale배)
   */
  centerInFree: 0.5,
  fitFreeRatio: 0.6,
  maxDistanceScale: 2.4,
};

export const NAME_TAG = {
  /** 3D로 따졌을 때의 높이 (월드 단위). 이 크기로 멀어지면 작아진다 */
  worldHeight: 0.34,
  /** 이름표 HTML의 기본 높이(px, style.css .name-tag). scale = 화면 높이 / basePx */
  basePx: 26,
  /** 멀리서도 읽을 수 있게 이보다 작아지지 않는다 (폰에서 줌아웃해도 글자 10px) */
  minScale: 0.66,
  maxScale: 1.15,
  /** 이보다 멀면 숨김 */
  maxDistance: 70,
  /** 머리 꼭대기 위 간격 */
  offset: 0.4,
  /** 건물에 가렸는지 확인하는 간격(초) */
  occlusionInterval: 0.2,
  /** 이름표 바로 앞 이만큼은 가림 검사에서 뺀다 (자기 몸·바로 옆 벽에 걸리지 않게) */
  occlusionMargin: 0.5,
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

/** 트리 앞 오른쪽 작은 소원 게시판 (눈꽃이와 좌우 대칭). 누르면 소원 목록, 내 소원은 고치기 */
export const WISH_BOARD = {
  position: { x: 4.2, z: 7.6 },
  /** 로컬 +Z가 앞. 광장 입구 쪽을 보되 트리 앞 가운데로 살짝 (눈꽃이 facing 0.2와 대칭) */
  facing: -0.2,
  /** 판자 크기·높이, 다리 높이 */
  width: 1.5,
  height: 0.95,
  y: 1.2,
  postHeight: 1.75,
  wood: 0x7a4a2a,
  plank: '#a8743f',
  plankDark: '#7a4a2a',
  /** 판자에 그려 둔 작은 메모 (장식) */
  notes: 6,
  colliderRadius: 0.3,
  /** 이 거리 안이면 버튼, tapRadius 안에서 판자를 누르면 목록 */
  interactRadius: 2.8,
  tapRadius: 14,
};

/** 소원 위치 고르기 (트리 표면에 직접 거는 메모) */
export const WISH_PLACE = {
  /**
   * 원뿔 표면에서 메모 중심까지 띄우는 거리. 메모(MEMO 1.17×0.88)가 커서, 표면보다 덜 눕힌(maxTilt) 메모의
   * 아래 모서리가 잎에 파묻히지 않을 만큼
   */
  surfaceOffset: 0.2,
  /** 보이는 트리 잎은 단 중간 둘레가 4% 불룩하다(christmasTree.ts) → 그 바깥 기준으로 붙인다 */
  surfaceInset: 1.04,
  /** 메모를 표면 기울기에 맞춰 눕히는 최대 각도 */
  maxTilt: 0.7,
  /** 윗단 밑면이 메모 중심보다 이 거리 안쪽 위에 있으면 그 가지 끝에 매단다 */
  overhangZone: 0.9,
  /** 다른 메모 중심과 이보다 가까우면 걸 수 없음 (MEMO.width 를 키워서 같이 넓힘) */
  minGap: 1.05,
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
  /** 트리 전체가 한눈에 들어오게 멀리서 (걸 곳 고르기를 시작하면 자동으로 이 거리로) */
  camera: { pitch: 0.12, distance: 17 },
  /** 카메라가 바라보는 높이 = 미리보기 높이를 이 범위로 */
  focusMin: 4.5,
  focusMax: 7,
};

export const MEMO = {
  width: 1.17,
  height: 0.88,
  /** 밤에도 읽히도록 메모지 자체 발광 (번짐 문턱 POSTFX.bloomThreshold 아래로: 글씨가 뭉개지지 않게) */
  glow: 0.55,
  /** 캔버스 논리 크기 (아래 글자 크기 기준). 실제 픽셀은 canvasScale 배 → 글씨가 선명하게 */
  canvasWidth: 240,
  canvasHeight: 180,
  canvasScale: 2,
  fontSize: 25,
  lineHeight: 30,
  maxLines: 4,
  padding: 16,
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

/**
 * 소원을 걸고 사다리에서 내려오면 건 사람 화면에만 떨어지는 별똥별 (wish/shootingStar.ts, 서버 메시지 없음).
 * 내려오면 눈사람이 트리 옆쪽(트리를 오른쪽에 두고) 하늘을 향해 돌아서고 카메라가 살짝 올려다본 뒤,
 * 멀리 높은 하늘에 별똥별이 사선으로 긋고 지나간다. 다 보면 평소 시점으로 돌아온다
 */
export const SHOOTING_STAR = {
  /** 올려다보는 카메라 기울기 (음수 = 위로, CAMERA.minPitch까지) */
  lookPitch: -0.45,
  /** 올려다볼 때 카메라 거리 (가까울수록 돌아가는 길에 걸리는 물체가 적다. 올려다보면 땅에 닿지 않게 더 줄어듦) */
  lookDistance: 4,
  /**
   * 올려다볼 방향 후보: 트리 바깥 방향에서 이만큼(도) 돈 곳. 앞쪽이 먼저 고려된다.
   * 후보마다 카메라가 돌아가는 길과 하늘 쪽 시야에 광선을 쏴 가장 덜 막힌 방향을 고른다 (눈꽃이·게시판·가로등 등)
   */
  lookAngles: [90, -90, 75, -75, 105, -105, 60, -60, 120, -120, 45, -45, 135, -135],
  /** 카메라가 돌아가는 길을 몇 군데 나눠 확인할지, 하늘 쪽 시야 광선 길이 */
  sweepSamples: 6,
  skyCheckLength: 40,
  /** 눈사람이 돌아서는 시간 */
  turnDuration: 0.6,
  /** 올려다본 뒤 별똥별이 나오기까지 (카메라가 자리 잡을 시간) */
  delay: 1.0,
  duration: 0.9,
  /** 다 떨어지고 하늘을 조금 더 보는 시간 */
  linger: 1.1,
  /** 눈사람에서 별똥별까지 거리 (하늘 멀리, 안개는 받지 않음) */
  distance: 150,
  /** 바라보는 방향 기준 각도(도): side는 + 가 오른쪽(트리 쪽), elev는 지평선에서 올려다본 각 */
  start: { side: 12, elev: 44 },
  end: { side: -16, elev: 25 },
  /** 꼬리 길이 (머리가 간 거리 대비 비율) */
  trailRatio: 0.55,
  /** 꼬리 굵기·머리 빛 크기 (월드 단위, distance 기준) */
  trailWidth: 0.5,
  headSize: 4.5,
  /** 번짐 문턱(POSTFX.bloomThreshold)보다 밝게 해서 빛이 번지게 */
  color: 0xfff1c8,
  brightness: 2.6,
  fadeIn: 0.08,
  /** 끝나기 전 이 비율 동안 서서히 사라짐 */
  fadeOutRatio: 0.4,
  /** 반짝 소리: 높은 음부터 내려오는 사인파 (Hz) */
  chime: { notes: [2093, 1760, 1568, 1319], gap: 0.07, length: 0.9, volume: 0.06 },
};

// ─────────────────────────────────────────── 눈덩이 게임
/**
 * 부스 로컬 좌표: +Z가 광장 중앙 쪽. 플레이어는 +Z 쪽 던지는 자리에서 -Z 쪽 과녁을 향해 던진다.
 * 과녁마다 깊이(z)와 높이(y)가 달라 앞 과녁이 뒤 과녁을 가릴 수 있다.
 */
export const SNOWBALL_BOOTH = {
  position: { x: 24, z: -8 },
  /**
   * 부스 전체 배율 (다른 구조물보다 커 보여서 줄임). 아래 길이·눈덩이 물리는 모두 부스 로컬 단위라 같이 줄어든다.
   * 던지는 손 높이처럼 플레이어(월드) 크기는 이 값으로 나눠 로컬로 바꾼다
   */
  scale: 0.8,
  /** 던지는 자리에서 이 거리 안이면 "눈덩이 게임" 버튼 표시 */
  interactRadius: 6,
  throwSpot: { x: 0, z: 5 },
  /** 과녁 구역을 두르는 낮은 울타리 (앞줄 z, 좌우 x) */
  fence: { z: 3.6, sideX: 6, height: 0.75, postSize: 0.14, postSpacing: 1.2, barHeight: 0.08 },
  counter: { width: 3.2, height: 1.0, depth: 0.6 },
  backWall: { width: 12, height: 5.2, depth: 0.3, z: -8.2 },
  sign: { width: 6.4, height: 1.3, y: 6, canvasWidth: 640, canvasHeight: 130 },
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

// ─────────────────────────────────────────── 대관람차
/**
 * 트리 뒤 대관람차. 로컬 +Z가 광장 중앙 쪽(승강장), 바퀴 면은 로컬 XY, 축은 로컬 Z.
 * 곤돌라 각도 θ: θ=0 이 맨 아래, 바퀴는 θ가 늘어나는 쪽(맨 아래에서 +X)으로 돈다.
 * 회전은 Date.now() 기준이라 모든 기기에서 같은 자리에 보인다.
 */
export const FERRIS = {
  position: { x: 0, z: -30 },
  radius: 8.5,
  /** 축 높이 = radius + 곤돌라 매달린 길이(hang) + 맨 아래 곤돌라 바닥 높이(floorAtBottom) */
  hubHeight: 11.95,
  /** 한 바퀴 걸리는 시간(초) = 한 번 타는 시간 */
  period: 44,
  gondolaCount: 8,
  /** 앞뒤 바퀴 테 사이 간격의 절반 (곤돌라는 그 사이에 매달린다) */
  rimHalfGap: 0.95,
  rimTube: 0.13,
  innerRimRatio: 0.62,
  spokeRadius: 0.06,
  spokeCount: 16,
  hubRadius: 0.7,
  axleRadius: 0.22,
  /** A자 다리: 축에서 바닥까지, 바닥에서 좌우로 벌어진 거리 */
  leg: { spread: 5.6, halfDepth: 1.75, radius: 0.2 },
  gondola: {
    /** 피벗(테 사이 막대)에서 곤돌라 바닥까지 */
    hang: 3.3,
    floorAtBottom: 0.15,
    width: 1.8,
    depth: 1.45,
    height: 2.95,
    wallHeight: 0.75,
    postRadius: 0.05,
    roofHeight: 0.55,
    colors: [0xc8202f, 0x2f7a46, 0xe8b84a, 0x2f5fb8],
  },
  bulbs: { perRim: 56, radius: 0.09, spokeEvery: 2, color: 0xffd58a },
  /** 승강장 판 (로컬 z 범위) */
  deck: { halfWidth: 2.8, zFrom: 0.9, zTo: 4.4, height: 0.1, color: 0x8a5a34, snow: 0xeef3ff },
  colors: { frame: 0xf3efe6, hub: 0xd8263a, leg: 0x6e4a2e },
  /** 승강장 가운데 (버튼 기준점·지도 도착 지점, 로컬 z) */
  waitZ: 2.2,
  /**
   * 타는 줄과 내리는 줄을 좌우로 나눠 서로 부딪히지 않게 한다 (로컬 x, z).
   * 기다리는 사람은 왼쪽(-x)에 곤돌라 번호 % 4 자리, 내리는 사람은 오른쪽(+x)에 곤돌라 번호 % 2 자리.
   * 곤돌라 바닥 가운데(x=0)에서 오른쪽으로 뛰어 내리므로 왼쪽에서 기다리는 사람을 지나치지 않는다
   */
  waitSlots: [[-1.0, 2.0], [-2.2, 2.0], [-1.0, 3.5], [-2.2, 3.5]] as [number, number][],
  exitSlots: [[1.3, 2.2], [2.3, 3.6]] as [number, number][],
  /** 이 거리 안이면 "대관람차 타기" 버튼 (기다리는 곳 기준) */
  interactRadius: 3.6,
  /** 바퀴 아래 곤돌라가 지나가는 곳을 막는 충돌체 (로컬 z=0 줄) */
  lowCollider: { halfWidth: 4.6, spacing: 0.9, radius: 0.95 },
  legColliderRadius: 0.45,
};

// ─────────────────────────────────────────── 회전목마 (사진관과 대관람차 사이)
export const CAROUSEL = {
  /**
   * 광장 가운데에서 본 방향·거리: 사진관과 대관람차 사이 (지도 왼쪽 위).
   * 사진관과 가운데끼리 약 19m, 우체통과 약 12m
   */
  angle: 3.7,
  radius: 26,
  /** 한 바퀴 시간(초). Date.now() 기준이라 모든 기기에서 같은 자리. 위에서 보면 시계 반대 방향 */
  period: 26,
  platform: { radius: 4.6, height: 0.35, wood: 0x7a4a2a, top: 0xf3e3c4, stripe: 0xc8202f, trim: 0xe8b84a },
  /** 가운데 기둥: 거울판 밝기는 GLOW.lantern 배율 (너무 밝으면 하얗게 번진다) */
  column: { radius: 0.75, color: 0xf3efe6, mirror: 0xffe2a8, mirrorGlow: 0.22 },
  canopy: { y: 4.3, radius: 5.1, height: 1.7, segments: 16, colorA: 0xc8202f, colorB: 0xfaf3e6, valance: 0.38 },
  finial: { radius: 0.28, color: 0xe8b84a },
  bulbs: { count: 40, radius: 0.08, color: 0xffd58a },
  /** 금색 기둥: 감아 오르는 나선(1m에 몇 바퀴, 굵기)으로 꼬인 놋쇠처럼 */
  pole: { radius: 0.05, color: 0xe8b84a, twistPerMeter: 2.2, twistRadius: 0.022 },
  /** 탈 것 8개: 0~7 순서로 둘레에. 'sleigh'는 두 자리 */
  rides: ['horse', 'horse', 'sleigh', 'horse', 'horse', 'horse', 'sleigh', 'horse'] as const,
  rideRadius: 3.35,
  /** 말이 기둥을 따라 오르내리는 높이와 한 바퀴에 오르내리는 횟수 */
  bob: { amount: 0.32, cycles: 5 },
  /** 전통 회전목마 말 (하얀 몸, 금색 갈기·꼬리·발굽, 안장 깔개 색만 말마다 다르게) */
  horse: {
    colors: [0xfbf7ef, 0xf6efe2, 0xffffff, 0xf3ebdd],
    mane: 0xe2b452,
    saddles: [0xe58fa8, 0xc8202f, 0x5a8fd8, 0x4fa37a],
    nostril: 0xe58fa8,
    /** 몸통 가운데 높이 (판 위), 몸 좌우 폭 배율, 다리 마디 길이 */
    bodyY: 1.25,
    width: 0.82,
    legUpper: 0.4,
    legLower: 0.42,
  },
  sleigh: { color: 0xc8202f, trim: 0xe8b84a, seat: 0x7a1c22 },
  /** 앉는 자리 높이 (판 위, 말 안장 / 썰매 의자) 와 썰매 두 자리 사이 간격 */
  seatY: { horse: 1.66, sleigh: 0.95 },
  sleighSeatGap: 0.95,
  /** 타는 곳: 광장 쪽 판 가장자리에서 이만큼 밖. 이 거리 안이면 "회전목마 타기" 버튼 */
  entranceOut: 1.3,
  interactRadius: 3.4,
  hopDuration: 0.7,
  hopHeight: 0.6,
  colliderRadius: 4.9,
  camera: { pitch: 0.28, distance: 7.5, focusHeight: 1.6 },
  /** 1인칭 눈 높이 (앉은 자리 위) */
  eyeHeight: 1.35,
  firstPersonPitch: 0.08,
  viewStorageKey: 'cv.carouselView',
  /** 오르골 캐롤: 판 가장자리에서 이 거리까지 들리고, 가까울수록 크게. 가까우면 배경음악을 이만큼까지 줄인다 */
  music: { range: 16, gain: 0.55, song: 'We Wish You a Merry Christmas', duck: 0.2, lookahead: 0.3 },
};

export const FERRIS_RIDE = {
  walkSpeed: 3.2,
  /** 기다리는 중 곤돌라가 바뀌어 승강장 안에서 다른 자리로 옮겨 가는 데 드는 시간 어림 (초) */
  slotWalkTime: 1,
  /** 곤돌라가 맨 아래에 오기 이 시간 전에 뛰어 탄다 (곤돌라가 움직이므로 따라 붙는다) */
  hopDuration: 0.6,
  hopHeight: 0.4,
  /** 걷는 시간에 더해 이만큼 여유 있는 곤돌라만 고른다 */
  boardMargin: 0.4,
  /** 곤돌라 바닥 위 서는 높이 */
  seatHeight: 0.05,
  camera: { pitch: 0.22, distance: 8, focusHeight: 1.3 },
  /** 1인칭 눈 높이 (곤돌라 바닥 기준). 낮은 벽(wallHeight) 위, 지붕(height)보다 한참 아래라 앞이 탁 트인다 */
  eyeHeight: 1.9,
  /** 1인칭으로 처음 볼 때 살짝 내려다보는 각도 */
  firstPersonPitch: 0.12,
  /** 마지막으로 고른 시점 기억 ('first' | 'third'), 처음엔 1인칭 */
  viewStorageKey: 'cv.ferrisView',
};

// ─────────────────────────────────────────── 쿠키 공방 (진저브레드 쿠키 꾸미기)
/** 광장 서쪽 앞, 가로등 3·4번 사이 (LAMPS와 같은 각도 기준: x = cos·r, z = sin·r). 로컬 +Z가 광장 중앙 */
export const COOKIE_STALL = {
  /**
   * 광장에 들어오자마자 왼쪽에 보이는 가로등(LAMPS 3번, 방향 2.199, 반지름 21)과 같은 줄, 입구 쪽 바로 옆.
   * 앞면은 트리(광장 가운데)를 본다. 사진관과의 거리는 사진관↔회전목마 거리(약 19.6m)와 비슷하게
   */
  angle: 2.03,
  radius: 22.5,
  /** 가게 전체 배율 (광장에서 눈에 띄게) */
  scale: 1.3,
  counter: { width: 3.2, height: 1.0, depth: 0.9 },
  postHeight: 2.6,
  postRadius: 0.07,
  backWall: { height: 2.3, z: -0.8 },
  roof: { width: 3.8, depth: 2.1, tilt: 0.28, stripes: 7, thickness: 0.08 },
  sign: { width: 2.4, height: 0.55, canvasWidth: 512, canvasHeight: 118, textPadding: 30 },
  colors: {
    wood: 0x8a5a34,
    woodDark: 0x5e3a20,
    plank: 0xb07a4a,
    stripeA: 0xc8202f,
    stripeB: 0xfff3dc,
    snow: 0xeef3ff,
    cookie: 0xb8763e,
    icing: 0xfff6ea,
    jar: 0xcfe8ff,
    signBg: '#3b2414',
    signText: '#ffe1a8',
  },
  /** 카운터 앞 이 거리 안이면 "쿠키 꾸미기" 버튼 */
  interactRadius: 3.4,
  /** 버튼 기준점·지도 도착 지점 (카운터 앞, 로컬 z) */
  frontZ: 1.7,
  colliderRadius: 0.6,
};

/** 쿠키 꾸미기 화면 */
export const COOKIE = {
  /** 그림판 실제 픽셀 (화면에는 CSS로 줄여서 보인다) */
  canvasSize: 640,
  shapes: [
    { id: 'man', label: '사람', icon: '🧑' },
    { id: 'star', label: '별', icon: '⭐' },
    { id: 'tree', label: '트리', icon: '🎄' },
    { id: 'heart', label: '하트', icon: '💗' },
  ] as const,
  icing: [
    { css: '#fffaf2', label: '하양' },
    { css: '#e8344a', label: '빨강' },
    { css: '#2f9a58', label: '초록' },
    { css: '#ff9ec2', label: '분홍' },
    { css: '#ffd34d', label: '노랑' },
  ],
  candyColors: ['#e8344a', '#2f9a58', '#3a7ae0', '#ffd34d', '#ff9ec2', '#ffffff'],
  /** 아이싱 굵기 (그림판 픽셀). defaultWidth는 처음 골라져 있는 굵기 */
  icingWidths: [
    { width: 7, label: '얇게' },
    { width: 14, label: '보통' },
    { width: 24, label: '굵게' },
  ],
  defaultIcingWidth: 14,
  candyRadius: 17,
  dough: { light: '#cf8c4c', dark: '#9a5a2a', edge: '#7a4420' },
  /** 결과 카드 */
  card: {
    width: 720,
    height: 900,
    paper: '#fff8ec',
    title: '#5a3a22',
    meta: '#8a6a52',
    plate: '#ffffff',
    fileName: 'christmas-cookie',
    /** 위쪽 두 줄 제목 */
    // 위쪽 두 줄 문구는 i18n cookie.card.0·1
    titleFont: 44,
    titleTop: 66,
    titleLineGap: 58,
    /** 접시 가운데 높이 (제목 두 줄 아래) */
    plateY: 470,
  },
};

// ─────────────────────────────────────────── 사진 찍기
export const PHOTO = {
  /** 스튜디오 안, 출입구 쪽에서 배경판을 향해 */
  camera: { pitch: 0.05, distance: 4.2, focusHeight: 1.9 },
  /**
   * 사진(가운데 정사각형)에 담기는 화각. 배경판 눈 글씨 양끝·머리 위·발밑까지 들어가도록
   * 평소(RENDER.fov)보다 넓다. 화면 비율과 상관없이 같은 구도
   */
  fov: 64,
  /** 같이 찍기: 옆 사람과의 간격 (무리 가운데가 사진관 가운데에 오도록 좌우 대칭으로 선다) */
  groupGap: 1.15,
  /** 포즈 고르는 동안 아래 패널에 가리지 않게 눈사람을 화면 위로 (찰칵 누르면 가운데로) */
  posingScreenOffset: 0.2,
  countdown: 3,
  flashMs: 450,
  /** 점프 포즈는 가장 높이 뜬 순간에 찍는다 (sin(t·jumpSpeed) = 1) */
  jumpApexTime: Math.PI / 8,
  polaroid: {
    width: 1000,
    border: 50,
    bottom: 230,
    paper: '#fffdf7',
    title: 'Merry Christmas! 🎄',
    titleSize: 60,
    metaSize: 34,
    titleColor: '#5a3a22',
    metaColor: '#9a7a5a',
    maxPhotoPixels: 1024,
  },
  fileName: 'christmas-village',
};

/** 촬영 배경판에 눈으로 쓰는 글씨 (스튜디오 로컬, 배경판 바로 앞) */
export const SNOW_TEXT = {
  maxChars: 12,
  /** 배경판 앞면에서 띄우는 거리 */
  z: 0.12,
  /** 바닥에서 글씨 가운데까지 */
  y: 2.75,
  width: 4.6,
  height: 1.25,
  canvasWidth: 1024,
  canvasHeight: 268,
  fontSize: 200,
  /** 이 픽셀 간격으로 글자 모양을 눈송이로 샘플링 */
  sampleStep: 5,
  pointSize: 0.075,
  fallHeight: 2.2,
  /** 왼쪽 글자부터 차례로 내려앉는다 */
  sweepTime: 1.0,
  fallTime: 0.9,
  jitter: 0.25,
};

/** 하트 포즈 때 머리 위에 떠오르는 하트 */
export const HEART_FX = {
  count: 3,
  size: 0.42,
  spread: 0.55,
  rise: 0.35,
  bobSpeed: 3,
  above: 0.25,
};

// ─────────────────────────────────────────── 크리스마스 마켓 마을
/** 광장을 빙 둘러싼 반목조 집들. 정면(박공)이 광장 중앙을 본다. */
export const VILLAGE = {
  seed: 7,
  /** 집 정면이 놓이는 반지름 */
  frontRadius: 43.5,
  /** 집 사이 간격 (호 길이, m) */
  gap: 0.6,
  widthMin: 5.2,
  widthMax: 7.6,
  depthMin: 6,
  depthMax: 8,
  floorsMin: 2,
  floorsMax: 4,
  floorHeight: 2.6,
  roofPitch: 0.95,
  roofOverhang: 0.35,
  timber: 0.14,
  windowW: 0.85,
  windowH: 1.15,
  /** 창문에 불이 켜져 있을 확률 */
  litChance: 0.78,
  chimneyChance: 0.6,
  /** 집이 없는 방향 (광장 출입로처럼 보이게): 라디안 각도 ± 반폭 */
  gaps: [{ angle: Math.PI / 2, half: 0.12 }],
  walls: [0xf3e3c8, 0xe9c9a8, 0xd98c78, 0xc9d6e3, 0xf0d58a, 0xb86a54, 0xe7d3e6],
  timberColor: 0x4a2e20,
  roofColors: [0x6e2f28, 0x4a3a52, 0x5a3426, 0x3e4660],
  windowLit: 0xffbf62,
  windowDark: 0x1d2140,
  frameColor: 0xf6efe2,
  doorColor: 0x5a2a20,
  /** 처마 따라 전구줄 */
  eaveBulbSpacing: 0.55,
};

/** 광장 가로등: 둥글게 서 있고, 등끼리 전구줄로 잇는다 */
export const LAMPS = {
  radius: 21,
  count: 10,
  /** 이 방향(라디안) 근처는 비운다: 광장 입구, 사진관·눈덩이 부스·대관람차 앞 */
  skip: [Math.PI / 2, Math.atan2(PHOTO_STUDIO.position.z, PHOTO_STUDIO.position.x), -0.32, -Math.PI / 2, CAROUSEL.angle],
  poleHeight: 4.0,
  poleRadius: 0.07,
  headSize: 0.32,
  color: 0x24201c,
  lanternColor: 0xffc067,
  colliderRadius: 0.35,
  /** 이 번호 가로등과 다음 가로등 사이 전구줄은 걸지 않는다 (예전 쿠키 공방 자리. 지금은 4번이 사진관 자리라 비어 있어 영향 없음) */
  noStringAfter: [3],
};

/** 늘어진 전구줄 */
export const STRING_LIGHTS = {
  bulbRadius: 0.06,
  spacing: 0.5,
  /** 줄 길이 대비 처지는 정도 */
  sag: 0.12,
  colors: [0xffd27a, 0xffe9b8, 0xffbf5a, 0xfff2d6],
  wireColor: 0x1a1512,
  twinkleSpeed: 2.2,
};

/** 바닥에 번지는 따뜻한 빛 웅덩이 (실제 조명 대신 그린 원) */
export const LIGHT_POOL = {
  color: 0xffa94d,
  lampRadius: 4.2,
  lampStrength: 0.55,
  treeRadius: 13,
  treeStrength: 0.45,
};

// ─────────────────────────────────────────── 바닥 피아노 (눈덩이 부스와 대관람차 사이)
export const FLOOR_PIANO = {
  /** 광장 가운데에서 본 방향(라디안)과 거리. 건반 앞쪽이 광장 가운데를 본다 */
  angle: -1.01,
  radius: 27,
  /** 흰 건반: 왼쪽(낮은 도) → 오른쪽(높은 도) */
  white: { count: 8, width: 0.95, gap: 0.06, length: 3.2, height: 0.05, color: 0xfaf6ee },
  /** 검은 건반: 흰 건반 뒤쪽 절반에, 조금 더 높게 */
  black: { width: 0.56, length: 1.9, height: 0.09, color: 0x1f1b26 },
  /** 이 번호 흰 건반 오른쪽에 검은 건반이 있다 (도#·레#·파#·솔#·라#) */
  blackAfter: [0, 1, 3, 4, 5],
  /** 낮은 도 음 (MIDI). 가운데 도(60)는 낮고 무겁게 들려서 한 옥타브 위(C5)로 맑게 */
  baseMidi: 72,
  whiteSemitones: [0, 2, 4, 5, 7, 9, 11, 12],
  blackSemitones: [1, 3, 6, 8, 10],
  // 건반 이름(도레미…)은 i18n piano.key.0~7
  frame: { margin: 0.3, height: 0.035, color: 0x6e4a2e },
  /** 밟으면 건반이 빛나고 이 시간(초)에 걸쳐 꺼진다 */
  glow: { color: 0xffc46b, intensity: 1.8, fade: 0.55 },
  /** 발이 이 높이보다 위면(점프 중) 밟지 않은 것 → 내려오면 다시 소리 */
  maxFootY: 0.3,
  /** 같은 사람이 같은 건반을 너무 빨리 다시 울리지 않게 (초) */
  retrigger: 0.12,
  /** 소리(첼레스타 같은 맑은 종소리, audio/synth.ts playChime): 크기, 다른 사람 발소리가 들리는 거리(m) */
  gain: 0.3,
  hearRadius: 24,
  /** 왼쪽 끝 안내판 */
  sign: { width: 1.9, height: 0.62, y: 1.25, postHeight: 1.5, canvasWidth: 380, canvasHeight: 124 },
  /** 지도·도착 지점: 건반 앞 (앞 가장자리에서 이만큼 밖) */
  frontOut: 1.8,
};

/** 효과음 공통 (audio/sfx.ts) */
export const SFX = {
  /** 은은한 메아리: 지연(초), 되먹임, 메아리 크기, 메아리 높은 소리 깎기(Hz) */
  echo: { time: 0.17, feedback: 0.28, wet: 0.22, lowpass: 3200 },
};

// ─────────────────────────────────────────── 따뜻한 음료 자판기 (피아노 앞 가로등 옆)
export const VENDING = {
  /**
   * 광장 가운데에서 본 방향·거리. 우체통·게시판 묶음과 좌우(x) 대칭 자리 (바닥 피아노 정면 쪽).
   * 앞면이 광장 가운데를 보고, 가로등 하나(lampIndex)를 자판기 바로 뒤로 옮겨 세운다
   */
  angle: -1.012,
  radius: 14.5,
  lampIndex: 8,
  /** 자판기 가운데에서 가로등까지 (바깥쪽으로) */
  lampBehind: 1.25,
  /** 뽑는 자리: 앞면에서 standOut 앞, 좌우로 이만큼씩 (여럿이 마셔도 겹치지 않게 빈 자리부터) */
  standSlots: [0, -1.1, 1.1, -2.2, 2.2],
  /** 다른 사람이 이 거리 안에 있으면 그 자리는 찬 것 */
  slotTakenRadius: 0.9,
  body: { width: 1.15, height: 2.0, depth: 0.8, color: 0xc8202f, trim: 0xf3efe6 },
  /** 앞면 진열창 (음료 4칸) */
  window: { width: 0.9, height: 0.82, y: 1.35, glow: 0xfff0d0 },
  /** 위쪽 불 켜진 간판 */
  sign: { width: 1.0, height: 0.26, y: 1.86, canvasWidth: 320, canvasHeight: 84 },
  /** 컵 나오는 곳 */
  slot: { width: 0.5, height: 0.26, y: 0.42 },
  colliderRadius: 0.75,
  /** 앞면에서 이 거리 안이면 "자판기" 버튼 */
  interactRadius: 2.6,
  /** 버튼을 누르면 서는 곳 (앞면에서 이만큼 앞) */
  standOut: 1.1,
  drinks: [
    { id: 'choco', icon: '🍫', label: '핫초코', color: '#6b3a22', message: '달콤한 핫초코에 마음까지 사르르 녹았어요 🍫' },
    { id: 'coffee', icon: '☕', label: '따뜻한 커피', color: '#4a2c1c', message: '따뜻한 커피 한 모금에 몸이 노곤노곤 따뜻해졌어요 ☕' },
    { id: 'yulmu', icon: '🌾', label: '율무차', color: '#d9c29a', message: '고소한 율무차 덕분에 속까지 든든하고 따뜻해졌어요 🌾' },
    { id: 'milk', icon: '🥛', label: '따뜻한 우유', color: '#f6f1e6', message: '포근한 우유 한 잔에 마음이 몽글몽글 따뜻해졌어요 🥛' },
  ],
  /** 연출 시간(초): 컵이 떨어지는 동안 → 마시기 → 볼 발그레·미소 */
  dispenseTime: 1.0,
  drinkTime: 3.0,
  /** 다 마신 뒤 얼굴(볼 발그레·미소)을 가까이 보여 주는 시간 */
  glowTime: 2.5,
  /** 마신 뒤 볼 발그레·미소가 남아 있는 시간 (걸어 다녀도 유지) */
  warmTime: 12,
};

/** 마시기·따뜻해짐 표정 (눈사람) */
export const SNOWMAN_WARM = {
  /** 컵: 종이컵 크기와 위치 (side·down·front는 머리 반지름 배율, 컵 바닥 기준. 입가 바로 앞) */
  cup: { radiusTop: 0.11, radiusBottom: 0.085, height: 0.2, paper: 0xfdf8ef, band: 0xc8202f, side: 0.3, down: 0.72, front: 1.12 },
  /** 마시는 동안 컵 든 팔: 앞으로 드는 각도, 안쪽으로 모으는 각도 */
  drinkArmForward: 1.1,
  drinkArm: 0.75,
  sipSpeed: 2.4,
  sipTilt: 0.5,
  /** 김: 컵 위로 피어오르는 작은 구 */
  steam: { count: 3, size: 0.04, rise: 0.3, drift: 0.22, speed: 0.7, opacity: 0.4 },
  /** 볼: 이 색으로 물들고 이만큼 커진다 */
  blushColor: 0xff4d6d,
  blushScale: 1.45,
  /** 미소: 코 아래 석탄 점 (pitch는 양 끝 높이, 가운데는 curve만큼 더 아래. 목도리에 가리지 않을 만큼 위) */
  smile: { dots: 5, spread: 0.3, pitch: -0.15, curve: 0.11, size: 0.08 },
  /** 볼·미소가 생기고 사라지는 속도 (초) */
  fade: 0.8,
};

// ─────────────────────────────────────────── 캠프파이어 / 벤치 (불멍·트리멍)
export const CAMPFIRE = {
  position: { x: 12, z: 9.5 },
  stoneCount: 14,
  stoneRingRadius: 1.45,
  stoneSize: 0.34,
  logCount: 6,
  logLength: 1.9,
  logRadius: 0.15,
  /**
   * 불꽃: 셰이더로 그린 일렁이는 불꽃 판들 (항상 카메라를 향하되 세로는 곧게).
   * w·h = 크기, x·z = 불 중심에서 어긋남, seed = 무늬, glow = 밝기 (가운데일수록 밝게)
   */
  flames: [
    { w: 2.6, h: 2.5, x: 0, z: 0, seed: 0.0, glow: 0.7 },
    { w: 1.5, h: 1.9, x: 0.55, z: 0.25, seed: 3.7, glow: 0.56 },
    { w: 1.4, h: 1.7, x: -0.55, z: -0.2, seed: 7.3, glow: 0.56 },
    { w: 1.1, h: 1.2, x: 0.1, z: -0.45, seed: 13.9, glow: 0.52 },
    { w: 1.0, h: 1.1, x: 0.05, z: 0.05, seed: 11.1, glow: 0.95 },
  ],
  flameSpeed: 1.7,
  light: { color: 0xff8a3a, intensity: 22, distance: 16, height: 1.5, flicker: 0.25 },
  poolRadius: 8.5,
  poolStrength: 0.55,
  /** 불티: 번짐 문턱(POSTFX.bloomThreshold)보다 어둡게 해야 불 위가 하얀 연기처럼 뭉개지지 않는다 */
  embers: { count: 90, size: 0.06, rise: 2.4, spread: 0.6, life: 2.0, color: 0xffa040, glow: 1.2 },
  colliderRadius: 1.8,
  /** 불 중심에서 이 거리 안이면 "걱정 태우기" 버튼 */
  interactRadius: 5.8,
};

export const BURN = {
  maxChars: 60,
  /** 쪽지가 손에서 불까지 날아가는 시간, 타는 시간 */
  flyTime: 1.0,
  burnTime: 2.8,
  arcHeight: 1.4,
  paperWidth: 0.5,
  paperHeight: 0.36,
  /** 다 타면 불이 확 일어난다 */
  flareTime: 1.6,
  emberBurst: 3.5,
  camera: { pitch: 0.3, distance: 7.5, focusHeight: 1.1 },
  /** 플레이어 등 뒤에서 옆으로 돌아간 각도 (눈사람이 불을 가리지 않게) */
  cameraSide: 0.75,
  /** 쪽지가 타는 곳: 불꽃 한가운데가 아니라 조금 앞(던진 사람 쪽)·위라야 타 들어가는 모습이 보인다 */
  landHeight: 1.05,
  landTowardThrower: 0.55,
  /** 타는 동안 쪽지가 떠오르는 높이, 살짝 말리는 흔들림 */
  burnRise: 0.35,
  curl: 0.35,
  /** 불타는 가장자리: 빛 세기, 그을린 띠 너비, 빛나는 띠 너비 (쪽지 uv 기준) */
  edgeGlow: 3.2,
  charWidth: 0.2,
  glowWidth: 0.05,
  /** 타는 동안 1초에 떨어져 나오는 재 수 */
  ashPerSecond: 48,
};

/** 걱정 쪽지가 타며 날리는 재 */
export const ASH = {
  max: 120,
  /** 사는 시간 (초) 범위 */
  life: [1.8, 3.2],
  /** 처음 오르는 속도, 옆으로 퍼지는 속도 */
  rise: [0.5, 1.2],
  drift: 0.25,
  /** 오르는 속도가 줄어드는 정도 */
  drag: 0.45,
  flutter: 3.2,
  flutterAmount: 0.35,
  size: [0.035, 0.08],
  emberColor: 0xff7a1a,
  /** 불씨일 때 밝기 배율 (bloom에 걸리게) */
  emberGlow: 2.2,
  ashColor: 0x8a8580,
  darkColor: 0x2e2b29,
  /** 이 비율까지 불씨 → 재로 식고, 이 비율부터 작아진다 */
  coolAt: 0.3,
  shrinkAt: 0.65,
};

/** 벤치: 앉으면 바라보는 것(fire/tree)을 등 뒤 카메라로 멍하니 */
export const BENCHES = {
  seatHeight: 0.46,
  width: 1.8,
  depth: 0.5,
  backHeight: 0.5,
  wood: 0x8a5a34,
  iron: 0x2a2420,
  /** 불 주변 벤치: 불 중심에서 거리, 각도(라디안, 불 기준 바깥 방향 ± 오프셋) */
  fireDistance: 4.0,
  fireAngles: [-0.7, 0.7],
  /** 트리 앞 벤치: 트리 중심에서 거리, 각도 */
  treeDistance: 10,
  treeAngles: [2.35, 2.95],
  /** 벤치 앞 이 거리 안이면 "앉기" 버튼 */
  interactRadius: 1.9,
  colliderRadius: 0.75,
};

export const REST = {
  sitDuration: 0.6,
  /** 카메라: 앉은 사람 등 뒤에서 바라보는 대상까지 */
  /** 트리는 크니까 더 멀리서 (트리 꼭대기와 벤치에 앉은 눈사람이 함께 보이게) */
  backOffset: { fire: 4.8, tree: 10 },
  pitch: { fire: 0.34, tree: 0.0 },
  focusHeight: { fire: 0.9, tree: 4.0 },
  /** 앉은 사람이 대상을 가리지 않게 옆으로 돌아간 각도 */
  sideOffset: { fire: 0.55, tree: 0.3 },
  /** 천천히 좌우로 흔들리는 카메라 */
  swayAmount: 0.12,
  swaySpeed: 0.25,
};

// ─────────────────────────────────────────── 트리 앞 NPC 눈사람
export const NPC = {
  name: '눈꽃이',
  /** 트리 앞 왼쪽 (사다리·광장 입구 길을 피해서), 광장 입구 쪽을 본다 */
  position: { x: -3.6, z: 7.4 },
  facing: 0.2,
  appearance: { tiers: 3, accessories: ['scarf'] } as const,
  scale: 1.15,
  /** 이 거리 안에서 탭하면 말 걸기, 이 거리 안이면 버튼 */
  tapRadius: 14,
  interactRadius: 3.4,
  colliderRadius: 0.8,
  /** 가끔 손 흔들기 */
  waveEvery: 6,
  waveDuration: 2.2,
  /** 가까이 오면 플레이어 쪽으로 몸을 돌린다 */
  lookRadius: 7,
  turnSpeed: 3,
  typeSpeed: 32,
  /** 인사·대사는 i18n (npc.greeting, npc.line.0~19). 대화하기: 이 중 하나를 무작위로 (바로 전과 같은 건 피한다) */
  lineCount: 20,
  /** 같이 사진 찍기: 플레이어는 눈꽃이 옆(화면 오른쪽)에 서고, 트리가 둘 뒤 가운데 오도록 찍는다 */
  photo: { sideGap: 1.5, view: { pitch: -0.02, distance: 8, focusHeight: 3.2 } },
};

// ─────────────────────────────────────────── 미래의 나에게 편지 (우체통 + 게시판)
/** 광장 북서쪽. 로컬 +Z가 광장 중앙 쪽, 우체통 오른쪽에 나무 게시판 */
export const POSTBOX = {
  position: { x: -8.6, z: -11.6 },
  /** 우체통·게시판 중 가까운 쪽에서 이 거리 안이면 버튼 */
  interactRadius: 3.6,
  tapRadius: 14,
  box: { radius: 0.38, height: 1.25, color: 0xc8202f, capColor: 0x9a1828 },
  board: { x: 2.3, width: 2.6, height: 1.6, y: 1.45, postHeight: 2.6, wood: 0x7a4a2a, cork: 0xc9a06a },
  colliderRadius: 0.6,
  /** 편지가 우체통 투입구로 날아가는 시간 */
  flyTime: 0.8,
};

// ─────────────────────────────────────────── 숨은 선물 찾기
/**
 * 마을 곳곳에 숨긴 선물 7개 (월드 좌표, 걸을 수 있는 곳). 찾으면 잠긴 장식이 열린다.
 * 진행도는 이 기기(localStorage)에만 저장한다.
 */
export const HUNT = {
  storageKey: 'cv.gifts',
  spots: [
    { id: 'tree', x: 1.3, z: -4.85, hint: '트리 가지 밑' },
    { id: 'studio', x: -32.04, z: 7.90, hint: '사진관 뒤' },
    { id: 'booth', x: 31.43, z: -10.64, hint: '눈덩이 부스 뒤' },
    { id: 'slide', x: 6.5, z: -30.0, hint: '대관람차 다리 사이' },
    { id: 'gate', x: 0, z: 38.6, hint: '광장 입구 길 끝' },
    { id: 'post', x: -9.7, z: -13.1, hint: '우체통 뒤' },
    { id: 'lamp', x: 9.0, z: -13.57, hint: '자판기 뒤 가로등 아래' },
  ],
  size: 0.42,
  colors: [0xc8202f, 0x2f7a46, 0x2f5fb8, 0xe8b84a],
  ribbon: 0xfff3dc,
  /** 이 거리 안에 들어가면 줍는다 */
  pickRadius: 1.4,
  bobSpeed: 2.2,
  bobAmount: 0.08,
  spinSpeed: 0.8,
  /** 가끔 반짝 (찾기 힌트) */
  sparkleEvery: 2.6,
  sparkleSize: 0.9,
  collectTime: 0.9,
};

/** 숨은 선물을 이만큼 찾으면 열리는 장식 */
export const UNLOCKS = {
  earmuffs: 2,
  antlers: 4,
  crown: 7,
} as const;

// ─────────────────────────────────────────── 멀티플레이 (다른 사람 눈사람)
export const REMOTE = {
  /** 받은 위치를 따라가는 빠르기 (상태가 ~0.1초마다 오므로 그 사이를 메운다) */
  followSharpness: 12,
  turnSharpness: 10,
  /** 이보다 멀리 뛰면 따라가지 않고 바로 그 자리로 (지도 순간이동 등) */
  snapDistance: 6,
};

// ─────────────────────────────────────────── 손 흔들기 (다른 사람 눈사람을 탭)
export const WAVE = {
  /** 이 거리 안의 사람에게만 */
  tapRadius: 18,
  /** 손 흔드는 시간 (초) */
  duration: 2.2,
  /** 인사받으면 이 시간 동안 "같이 인사하기" 버튼 */
  replyWindow: 6,
};

// ─────────────────────────────────────────── 지도
export const MAP = {
  /** 항공샷 카메라 높이 */
  height: 150,
  /** 지도에 담을 반경 (걸을 수 있는 곳 + 둘레 집들) */
  radius: 46,
  /** 항공샷 찍는 동안 안개를 이 거리 밖으로 민다 (카메라 높이보다 한참 멀리) */
  noFogDistance: 100000,
};

// ─────────────────────────────────────────── 배경음악
export const MUSIC = {
  storageKey: 'cv.music',
  defaults: { enabled: true, volume: 0.5 },
  /** ⏮ 를 이 시간(초)보다 늦게 누르면 지금 곡 처음으로, 이르면 앞 곡으로 */
  restartThreshold: 3,
  /** 볼륨 1일 때 전체 게인 (볼륨은 제곱해서 귀에 자연스럽게) */
  masterGain: 0.32,
  melodyGain: 0.5,
  bassGain: 0.22,
  /** 곡 사이 쉬는 시간(초) */
  gapSeconds: 2.5,
  /** 스케줄러: 이만큼 앞서 예약, 이 간격으로 확인 */
  lookahead: 0.25,
  tickMs: 60,
  /** 은은한 울림 (딜레이 + 피드백) */
  echo: { delay: 0.27, feedback: 0.28, wet: 0.22, lowpass: 2200 },
};

/** 소원 신고 (자동 숨김 기준·횟수 제한은 shared/wish.ts) */
export const WISH_REPORT = {
  /** 이 기기에서 신고한 소원 id */
  storageKey: 'cv.reportedWishes',
  rememberMax: 200,
};

/** 처음 온 사람 안내: 트리에서 소원 걸기 → 마을 둘러보기 카드 */
export const GUIDE = {
  /** localStorage: 'wish'(트리로 가는 중) / 'done'. 없으면 안내 안 함 (예전부터 온 사람) */
  storageKey: 'cv.guide',
  /** 소원을 다 건 뒤 이만큼(초) 뒤에 둘러보기 카드 (걸었다는 안내를 먼저 보게) */
  exploreDelay: 2.2,
  /** 내 발밑에서 트리까지 바닥에 그리는 빛나는 꺾쇠 길 (트리 쪽으로 흘러간다) */
  path: {
    /** 꺾쇠 간격(m) */
    spacing: 1.5,
    /** 꺾쇠 폭(m) */
    size: 1.05,
    /** 흘러가는 속도(m/초) */
    speed: 1.4,
    /** 내 발밑에서 이만큼 떨어져서 시작 */
    startOffset: 1.0,
    /** 트리 둘레(WISH_TREE.interactRadius)보다 이만큼 안쪽에서 끝 */
    endInset: 0.8,
    /** 양 끝에서 이 거리 동안 서서히 나타나고 사라진다 */
    fade: 1.6,
    y: 0.05,
    color: 0xffb04a,
    /** 1보다 크면 불빛 번짐 (너무 크면 하얗게 날아가서 금색이 안 보인다) */
    glow: 1.5,
    maxCount: 80,
    /** 꺾쇠 밑에 깔리는 은은한 빛 띠 */
    band: { width: 1.7, color: 0xffa040, opacity: 0.45 },
  },
};

export const TOAST = {
  duration: 2600,
  /** 안내가 긴 토스트 */
  longDuration: 4200,
};
