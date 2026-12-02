import { reloadWithLoading, t } from './i18n';
import './style.css';
import * as THREE from 'three';
import { MusicPlayer } from './audio/music';
import { ThirdPersonCamera } from './camera/thirdPersonCamera';
import { NameTag, setOthersHidden, updateNameTags } from './character/nameTag';
import { PlayerController } from './character/playerController';
import { Snowman } from './character/snowman';
import { FERRIS_RIDE, GUIDE, ONBOARDING_CAMERA, TOAST, WISH_TREE, WORLD } from './constants';
import type { QualityLevel } from './constants';
import { attachGestures } from './core/gestures';
import { KeyboardInput } from './core/keyboard';
import { PostFx } from './core/postfx';
import { QualityManager } from './core/quality';
import { createRenderer, isWebGLAvailable, showUnsupported } from './core/renderer';
import { globalUniforms } from './core/uniforms';
import { CookieFeature } from './cookie/cookieFeature';
import { PianoFeature } from './piano/pianoFeature';
import { VendingFeature } from './vending/vendingFeature';
import { CarouselMusic } from './audio/carouselMusic';
import { CarouselFeature } from './carousel/carouselFeature';
import { FerrisFeature } from './ferris/ferrisFeature';
import { takeInvite } from './invite';
import { GiftHunt } from './hunt/giftHunt';
import { GuideFeature } from './guide/guideFeature';
import { LetterFeature } from './letter/letterFeature';
import { MapFeature, type MapZone } from './map/mapFeature';
import { metrics } from './net/metrics';
import { PlazaClient } from './net/plazaClient';
import { RemotePlayers } from './net/remotePlayers';
import { NpcFeature } from './npc/npcFeature';
import { PhotoFeature } from './photo/photoFeature';
import { checkNickname, getOwnerKey } from './profile/owner';
import { PLAZA_CAPACITY } from '../../shared/plaza';
import { createPlazaAdmin } from './ui/plazaAdmin';
import { adoptPlayer, DEFAULT_APPEARANCE, getOrCreatePlayerId, loadProfile, saveProfile, type Profile } from './profile/profile';
import { huntProgress } from './hunt/progress';
import { issueTransfer, redeemTransfer } from './transfer/api';
import { openTransferIssue, openTransferRedeem } from './ui/transferUi';
import { parseAppearance } from '../../shared/appearance';
import { ApiError } from './core/http';
import { BurnFeature } from './rest/burnFeature';
import { RestFeature } from './rest/restFeature';
import { SnowballFeature } from './snowball/snowballFeature';
import { SNOWBALL_DURATION_MS } from '../../shared/snowball';
import { WaveFeature } from './social/waveFeature';
import { attachTouchControls, isTouchDevice } from './ui/joystick';
import { attachMusicPanel } from './ui/musicPanel';
import { hasSavedDraft, openOnboarding, type OnboardingDraft } from './ui/onboarding';
import { showToast } from './ui/toast';
import { serverMessage } from './core/http';
import { UiLock } from './ui/uiLock';
import { WishFeature } from './wish/wishFeature';
import { createWorld } from './world/world';

const container = document.getElementById('app')!;
const hint = document.getElementById('hud')!;
const customizeBtn = document.getElementById('btn-customize')!;
const mapBtn = document.getElementById('btn-map')!;
// index.html에 한국어로 적힌 위쪽 버튼 이름·조작 안내를 고른 언어로
for (const [btn, key] of [
  [document.getElementById('btn-music')!, 'hud.music'],
  [mapBtn, 'hud.map'],
  [customizeBtn, 'hud.customize'],
] as const) {
  btn.setAttribute('aria-label', t(key));
  btn.dataset.tip = t(key);
}
hint.textContent = t('hud.hint');

/** 로딩 화면(index.html)을 서서히 걷어 낸다 */
function hideLoading(): void {
  const el = document.getElementById('loading');
  if (!el) return;
  el.classList.add('done');
  // 지우지 않고 숨겨 둔다: 언어를 바꿔 다시 불러올 때 바로 다시 띄운다 (i18n setLang)
  setTimeout(() => {
    if (el.classList.contains('done')) el.style.display = 'none';
  }, 800);
}

if (!isWebGLAvailable()) {
  hideLoading();
  showUnsupported(container);
  throw new Error('WebGL을 쓸 수 없는 브라우저');
}
const renderer = createRenderer(container);
const scene = new THREE.Scene();
const world = createWorld(scene);

const quality = new QualityManager(renderer, scene);
quality.onChange((p) => world.setSnowDensity(p.snowFraction));
quality.apply();

const cam = new ThirdPersonCamera(window.innerWidth / window.innerHeight);
cam.addOccluders(...world.cameraOccluders);

// 불빛 번짐·톤매핑 후처리. 화질 'low'면 번짐을 끈다
const postfx = new PostFx(renderer, scene, cam.camera);
quality.onChange((p) => {
  postfx.setEnabled(p.bloom);
  postfx.resize();
});
quality.apply();
const input = new KeyboardInput(window);

// ── 프로필 / 캐릭터
const playerId = getOrCreatePlayerId();
let profile: Profile | null = loadProfile(playerId);

const snowman = new Snowman(profile?.appearance ?? DEFAULT_APPEARANCE);
const nameTag = new NameTag();
nameTag.markMine();
snowman.root.add(nameTag.anchor);
scene.add(snowman.root);

// 화면을 차지하는 UI는 한 번에 하나. 열려 있는 동안 이동 입력과 HUD를 끈다.
const touch = isTouchDevice() ? attachTouchControls(input) : null;
const ui = new UiLock((busy) => {
  input.enabled = !busy;
  touch?.setVisible(!busy);
  hint.classList.toggle('hidden', busy);
  customizeBtn.classList.toggle('hidden', busy || !profile);
  mapBtn.classList.toggle('hidden', busy || !profile);
});
let customizing = false;
/** 꾸미기 카드 (열려 있을 때만). 미리보기 눈사람을 이 카드 위 빈자리에 맞춘다 */
let customizerCard: HTMLElement | null = null;

function showOnCharacter(draft: OnboardingDraft): void {
  snowman.setAppearance(draft.appearance);
  nameTag.setText(draft.nickname);
  nameTag.setHeight(snowman.height);
  if (customizing) frontView();
}

/** 눈사람 정면 미리보기 시점 (키에 맞춰 거리/높이, 카드에 가리지 않게 카드 위 빈자리에) */
function frontView(): void {
  const C = ONBOARDING_CAMERA;
  const h = snowman.height;
  let offset: number = C.screenOffsetY;
  let scale = 1;
  const top = customizerCard?.getBoundingClientRect().top;
  if (top !== undefined && innerHeight > 0) {
    // 폰은 카드가 화면 대부분을 차지해서, 고정 비율로 올리면 눈사람이 카드 뒤에 숨었다
    const free = Math.min(Math.max(top / innerHeight, 0.15), 1);
    offset = 0.5 - free * C.centerInFree;
    scale = Math.min(Math.max(C.fitFreeRatio / free, 1), C.maxDistanceScale);
  }
  cam.setView({
    yaw: player.facingAngle,
    pitch: C.pitch,
    distance: (C.distanceBase + h * C.distancePerHeight) * scale,
    focusHeight: h * C.focusRatio,
    screenOffsetY: offset,
  });
}
if (profile) showOnCharacter(profile);

const player = new PlayerController(snowman, input, world.collision, WORLD.playerSpawn, cam.yaw);

// ── 친구 초대 링크로 들어오면 사진관 기기 앞에서 시작 (처음 온 사람은 온보딩 뒤)
const invite = takeInvite();

// ── 멀티플레이: 광장(방) 접속 + 다른 사람 눈사람
const remotes = new RemotePlayers(scene);
const plazaPill = document.createElement('button');
plazaPill.type = 'button';
plazaPill.className = 'hud-btn plaza-pill';
plazaPill.setAttribute('aria-label', t('plaza.aria'));
document.querySelector('.hud-top')?.prepend(plazaPill);
/**
 * 주인장 기기(비밀번호를 맞혀 cv.ownerKey가 있는 기기)만 광장 번호를 보고 광장을 옮겨 다닌다.
 * 다른 사람은 광장 번호 없이 지금 함께 있는 사람 수만. 서버도 비밀번호를 다시 확인한다
 */
const isOwnerDevice = () => !!getOwnerKey();
const refreshPill = () => {
  const n = remotes.count + 1;
  if (!plaza.isOnline) plazaPill.textContent = plaza.currentRoom ? t('plaza.connecting') : t('plaza.alone');
  else plazaPill.textContent = isOwnerDevice() ? t('plaza.owner', { room: plaza.currentRoom ?? '', n }) : t('plaza.count', { n });
};
const plazaAdmin = createPlazaAdmin(plazaPill, {
  currentRoom: () => plaza.currentRoom,
  isBusy: () => ui.isBusy,
  switchTo: (room) => plaza.switchTo(room),
});
plazaPill.addEventListener('click', () => {
  if (isOwnerDevice()) {
    plazaAdmin.toggle();
    return;
  }
  showToast(
    plaza.isOnline
      ? [
          t('plaza.info1', { n: remotes.count + 1 }),
          t('plaza.info2', { cap: PLAZA_CAPACITY }),
          t('plaza.info3'),
        ].join(String.fromCharCode(10))
      : t('plaza.connectingToast'),
    TOAST.longDuration,
  );
});
const plaza = new PlazaClient(() => (profile ? { playerId: profile.playerId, nickname: profile.nickname, appearance: profile.appearance } : null), {
  onMessage: (msg) => {
    remotes.handle(msg);
    photo.handleNet(msg);
    if (msg.t === 'wave') wave.received(msg.from, msg.nickname);
    if (msg.t === 'error') showToast(serverMessage('WS_ERROR', msg.key, msg.vars, msg.message));
    refreshPill();
  },
  onDisconnect: () => remotes.clear(),
  onStatus: () => refreshPill(),
  onNicknameTaken: () => {
    showToast(t('plaza.nickTaken', { name: profile?.nickname ?? '' }), TOAST.longDuration);
    if (!ui.isBusy) openCustomizer('edit');
  },
});
refreshPill();
// 운영 지표: 왕복 지연·FPS·첫 화면 시간·기능 사용을 광장으로 보낸다 (주인장 대시보드 /admin)
metrics.attach(plaza, () => quality.current);
/** 초대받은 장소 앞으로. NPC 등 기능이 다 만들어진 뒤에 부른다 */
function arriveByInvite(): void {
  if (!invite) return;
  const s = world.photoStudio;
  const c = world.cookieStall;
  const at =
    invite.to === 'tree' ? npc.arrival : invite.to === 'cookie' ? { x: c.front.x, z: c.front.z, facing: c.facingStall } : { x: s.entrance.x, z: s.entrance.z, facing: s.entranceFacing };
  player.teleport(at.x, at.z, at.facing);
  cam.snap();
  cam.resetView(at.facing + Math.PI);
  const who = invite.from ? t('invite.fromName', { name: invite.from }) : t('invite.friend');
  showToast(
    invite.to === 'tree'
      ? t('invite.tree', { who, npc: t('npc.name') })
      : invite.to === 'cookie'
        ? t('invite.cookie', { who })
        : t('invite.studio', { who }),
    TOAST.longDuration,
  );
}

// ── 온보딩 / 꾸미기

function openCustomizer(mode: 'create' | 'edit'): void {
  if (!ui.lock()) return;
  customizing = true;
  frontView();

  // 카드 크기가 바뀌거나(안내 문구·비밀번호 칸) 화면이 돌아가면 다시 맞춘다
  const refit = () => customizing && frontView();
  const resizeObs = new ResizeObserver(refit);
  addEventListener('resize', refit);
  const closeUi = () => {
    customizing = false;
    customizerCard = null;
    resizeObs.disconnect();
    removeEventListener('resize', refit);
    cam.resetView(player.facingAngle + Math.PI);
    ui.unlock();
  };

  const ob = openOnboarding({
    mode,
    initial: profile ?? { nickname: '', appearance: snowman.getAppearance() },
    onPreview: showOnCharacter,
    // 같은 광장에 같은 닉네임이 있으면 못 쓴다 (내 지금 닉네임은 그대로 써도 된다)
    isTaken: (name) => remotes.hasNickname(name),
    onConfirm: (draft) => {
      profile = { playerId, ...draft };
      saveProfile(profile);
      showOnCharacter(profile);
      closeUi();
      if (mode === 'create') {
        arriveByInvite();
        guide.start();
        plaza.start(invite?.room);
      } else {
        plaza.start(invite?.room); // 닉네임 확인 때문에 아직 접속 전이었으면
        plaza.sendLook();
      }
    },
    onCancel: () => {
      if (profile) showOnCharacter(profile);
      closeUi();
    },
    // 기기 옮기기: 처음 화면은 '코드로 이어하기', 꾸미기는 '다른 기기로 옮기기' (저장된 캐릭터를 보낸다)
    onTransfer: mode === 'create' ? openRedeem : profile ? () => openIssue(profile!) : undefined,
  });
  customizerCard = ob.card;
  resizeObs.observe(ob.card);
  // 올라오는 애니메이션(ob-up)이 끝난 자리로 맞춘다
  ob.card.addEventListener('animationend', refit, { once: true });
  frontView();
}

/** 원래 기기: 지금 캐릭터 + 찾은 숨은 선물로 옮기기 코드 받기 */
function openIssue(p: Profile): void {
  openTransferIssue({
    issue: async () => {
      try {
        return await issueTransfer({ playerId: p.playerId, nickname: p.nickname, appearance: p.appearance, gifts: huntProgress.ids });
      } catch (e) {
        throw new Error(e instanceof ApiError ? e.message : t('tr.issueFail'));
      }
    },
  });
}

/** 새 기기: 코드를 넣으면 그 캐릭터로 바꿔 저장하고 다시 불러온다 (안내는 이미 본 사람이라 끈다) */
function openRedeem(): void {
  openTransferRedeem({
    redeem: async (code) => {
      let d;
      try {
        d = await redeemTransfer(code);
      } catch (e) {
        throw new Error(e instanceof ApiError ? e.message : t('tr.redeemFail'));
      }
      adoptPlayer(d.playerId, d.nickname, parseAppearance(d.appearance) ?? DEFAULT_APPEARANCE);
      huntProgress.merge(d.gifts);
      try {
        localStorage.setItem(GUIDE.storageKey, 'done');
      } catch {
        /* 저장 불가 */
      }
      showToast(t('tr.done', { name: d.nickname }), TOAST.longDuration);
      setTimeout(() => reloadWithLoading(), 1200);
    },
  });
}

customizeBtn.addEventListener('click', () => openCustomizer('edit'));
if (profile) {
  customizeBtn.classList.remove('hidden');
  mapBtn.classList.remove('hidden');
  if (hasSavedDraft()) openCustomizer('edit'); // 꾸미기에서 언어를 바꿔 다시 불러온 경우
} else openCustomizer('create');

// ── 소원 트리
const wishes = new WishFeature({ scene, player, snowman, cam, ui, canvas: renderer.domElement, board: world.wishBoard, getProfile: () => profile, onHung: () => guide.wishHung() });

// ── 눈덩이 게임
const snowball = new SnowballFeature({ booth: world.snowballBooth, player, snowman, nameTag, cam, ui, getProfile: () => profile });

// ── 대관람차
const ferris = new FerrisFeature({
  wheel: world.ferrisWheel,
  player,
  cam,
  ui,
  canStart: () => !!profile,
  claims: () => remotes.rideClaims(),
  myId: () => plaza.myId,
});
const carousel = new CarouselFeature({
  carousel: world.carousel,
  player,
  cam,
  ui,
  canStart: () => !!profile,
  claims: () => remotes.merryClaims(),
  myId: () => plaza.myId,
});
remotes.setMerryAnchor((s, out) => world.carousel.seat(s, out));
remotes.setRideAnchor((g, out) => {
  world.ferrisWheel.floorPoint(g, out);
  out.y += FERRIS_RIDE.seatHeight;
});

// ── 쿠키 공방 (진저브레드 쿠키 꾸미기)
const piano = new PianoFeature({
  piano: world.floorPiano,
  me: () => player.position,
  others: () => remotes.list().flatMap(({ id }) => {
    const position = remotes.position(id);
    return position ? [{ id, position }] : [];
  }),
});
const cookie = new CookieFeature({ stall: world.cookieStall, player, cam, ui, getProfile: () => profile, getRoom: () => plaza.currentRoom });

// ── 캠프파이어 걱정 태우기 + 벤치 불멍·트리멍
const burn = new BurnFeature({ scene, fire: world.campfire, player, snowman, nameTag, cam, ui, canStart: () => !!profile });
const vending = new VendingFeature({
  machine: world.vendingMachine,
  player,
  snowman,
  cam,
  ui,
  canStart: () => !!profile,
  others: () => remotes.list().flatMap(({ id }) => remotes.position(id) ?? []),
});
const rest = new RestFeature({ spots: world.benchSpots, player, nameTag, cam, ui, canStart: () => !!profile });

// ── 미래의 나에게 편지 (우체통 + 게시판)
const letters = new LetterFeature({ scene, postbox: world.postbox, player, snowman, ui, getProfile: () => profile });

// ── 숨은 선물 찾기 (찾으면 잠긴 장식이 열린다)
const hunt = new GiftHunt({ scene, player, ui, canCollect: () => !!profile });

// ── 포토존 사진
const photo = new PhotoFeature({
  renderer,
  studio: world.photoStudio,
  player,
  snowman,
  nameTag,
  cam,
  ui,
  net: { isOnline: () => plaza.isOnline, myId: () => plaza.myId, send: (a) => plaza.sendStudio(a), nickname: (id) => remotes.nickname(id), players: () => remotes.list() },
  remotes,
  getProfile: () => profile,
  getRoom: () => plaza.currentRoom,
});

// ── 다른 사람 눈사람을 탭하면 손 흔들기
const wave = new WaveFeature({
  player,
  snowman,
  ui,
  canStart: () => !!profile,
  isOnline: () => plaza.isOnline,
  sendWave: (to) => plaza.sendWave(to),
  remotes,
});

// ── 트리 앞 NPC 눈사람 (대화하기 / 같이 사진 찍기)
const npc = new NpcFeature({ scene, player, photo, ui, canStart: () => !!profile, setOthersHidden: (h) => remotes.setAllHidden(h) });
world.collision.addCollider(npc.collider);
// 이미 프로필이 있으면 지금 초대 장소로 (처음 온 사람은 온보딩을 마친 뒤).
// 저장된 닉네임이 이제는 못 쓰는 것(주인장 전용·금칙어)이면 꾸미기부터
if (profile) {
  arriveByInvite();
  const saved = profile.nickname;
  void checkNickname(saved).then((r) => {
    if (r.ok || profile?.nickname !== saved) {
      plaza.start(invite?.room);
      return;
    }
    showToast(r.code === 'PROFANITY_NICKNAME' ? t('nick.savedProfanity') : t('nick.savedReserved', { name: saved }), TOAST.longDuration);
    openCustomizer('edit');
  });
}

// ── 지도 (구역 아이콘 → 순간이동)
const zoneFacing = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z);
const spawn = WORLD.playerSpawn;
const booth = world.snowballBooth;
const studio = world.photoStudio;
const wheelSpot = world.ferrisWheel.waitSpot;
// 캠프파이어: 바깥쪽(두 벤치 사이)에서 불을 보며 도착 → 불 너머로 트리가 보인다
const fireSpot = world.campfire.center.clone().addScaledVector(world.campfire.center.clone().setY(0).normalize(), 5);
const zones = {
  plaza: { icon: '⛄', label: t('zone.plaza'), x: spawn.x, z: spawn.z, facing: zoneFacing(spawn.x, spawn.z, 0, 0) },
  tree: { icon: '🎄', label: t('zone.tree'), x: 0, z: WISH_TREE.interactRadius - 1.5, facing: Math.PI },
  studio: { icon: '📸', label: t('zone.studio'), x: studio.entrance.x, z: studio.entrance.z, facing: studio.entranceFacing },
  snowball: { icon: '☃️', label: t('zone.snowball'), x: booth.throwSpot.x, z: booth.throwSpot.z, facing: booth.facing },
  campfire: { icon: '🔥', label: t('zone.campfire'), x: fireSpot.x, z: fireSpot.z, facing: zoneFacing(fireSpot.x, fireSpot.z, world.campfire.center.x, world.campfire.center.z) },
  postbox: { icon: '📮', label: t('zone.postbox'), ...world.postbox.arrival },
  cookie: { icon: '🍪', label: t('zone.cookie'), x: world.cookieStall.front.x, z: world.cookieStall.front.z, facing: world.cookieStall.facingStall },
  piano: { icon: '🎹', label: t('zone.piano'), x: world.floorPiano.front.x, z: world.floorPiano.front.z, facing: world.floorPiano.facingKeys },
  carousel: { icon: '🎠', label: t('zone.carousel'), x: world.carousel.entrance.x, z: world.carousel.entrance.z, facing: world.carousel.facingCarousel },
  ferris: { icon: '🎡', label: t('zone.ferris'), x: wheelSpot.x, z: wheelSpot.z, facing: world.ferrisWheel.facingWheel },
} satisfies Record<string, MapZone>;
const map = new MapFeature({
  renderer,
  renderMain: () => postfx.render(cam.camera),
  scene,
  player,
  cam,
  ui,
  zones: Object.values(zones),
});
mapBtn.addEventListener('click', () => map.open());

// ── 처음 온 사람 안내: 트리에서 소원 걸기 → 소원을 걸면 마을에서 해 볼 것들 (누르면 순간이동)
const guide = new GuideFeature({
  scene,
  player,
  ui,
  teleport: (zone) => map.teleport(zone),
  explore: [
    { zone: zones.snowball, desc: t('guide.do.snowball', { sec: SNOWBALL_DURATION_MS / 1000 }) },
    { zone: zones.studio, desc: t('guide.do.studio') },
    { zone: zones.ferris, desc: t('guide.do.ferris') },
    { zone: zones.carousel, desc: t('guide.do.carousel') },
    { zone: zones.campfire, desc: t('guide.do.campfire') },
    { zone: zones.postbox, desc: t('guide.do.postbox') },
    { zone: zones.cookie, desc: t('guide.do.cookie') },
    { zone: zones.piano, desc: t('guide.do.piano') },
    { desc: t('guide.do.gifts') },
  ],
});

// ── 배경음악 (첫 입력 때 시작)
const music = new MusicPlayer();
const carouselMusic = new CarouselMusic(music);
attachMusicPanel(document.getElementById('btn-music')!, music);

// ── 탭(클릭) → 레이캐스트로 누른 물체 (눈꽃이·사진 기기·다른 눈사람·메모 등)
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
attachGestures(renderer.domElement, {
  // 눈덩이 게임 중에는 조준 시점을 고정하고, 소원 걸 곳 고르기에서는 드래그가 메모 옮기기
  onDrag: (dx, dy) => {
    if (!snowball.isActive && !wishes.isPlacing) cam.rotate(dx, dy);
  },
  onZoom: (f) => {
    if (!snowball.isActive) cam.zoom(f);
  },
  onTap: (x, y) => {
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, cam.camera);
    // 게임 중이면 던지기
    if (snowball.handleTap(raycaster)) return;
    if (ui.isBusy) return;
    // 다른 사람 눈사람이 앞에 서 있으면 그 뒤의 눈꽃이·우체통·사진 기기는 가려진 것으로 친다
    raycaster.far = wave.frontDistance(raycaster);
    // 트리 앞 눈꽃이, 우체통·게시판
    const tappedObject = npc.handleTap(raycaster) || letters.handleTap(raycaster) || wishes.handleBoardTap(raycaster) || photo.handleTap(raycaster); // 소원 게시판, 사진관 사진 기기
    raycaster.far = Infinity;
    if (tappedObject) return;
    // 다른 사람 눈사람 → 손 흔들기
    if (wave.handleTap(raycaster)) return;
    // 메모를 누르면 읽기 (바닥 클릭 이동은 없음: 키보드·조이스틱으로만 움직인다)
    wishes.handleTap(raycaster);
  },
});

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  cam.setAspect(window.innerWidth / window.innerHeight);
  quality.apply(); // 모니터 이동 시 DPR 변경 반영
});

// 개발 중 콘솔에서 화질 테스트: setQuality('low') / setQuality('high')
if (import.meta.env.DEV) {
  Object.assign(window, { setQuality: (l: QualityLevel) => quality.set(l), quality });
}

// 언어를 바꿔 다시 불러오기 직전: 3D 그리기를 멈춰서 로딩 화면이 바로 뜨고 페이지가 빨리 넘어가게
window.addEventListener('cv:reloading', () => renderer.setAnimationLoop(null));

let firstFrameDrawn = false;
const timer = new THREE.Timer();
timer.connect(document); // 탭이 숨겨지면 시간 정지
renderer.setAnimationLoop((now) => {
  timer.update(now);
  metrics.frame(now);
  const rawDt = timer.getDelta();
  quality.tick(rawDt);
  const dt = Math.min(rawDt, 0.05);
  const t = timer.getElapsed();
  globalUniforms.uTime.value = t;

  player.update(dt, cam.yaw);
  cam.update(dt, player.position);
  snowman.root.visible = !cam.hidesPlayer; // 1인칭·올려다보기에서 내 몸이 시야를 가리지 않게
  world.update(t, dt, cam.camera.position, player.position);
  wishes.update(t, dt);
  remotes.update(dt);
  plaza.sendState({ p: [player.position.x, player.position.y, player.position.z], f: player.facingAngle, m: player.moveAmount, g: player.isGrounded, pose: snowman.currentPose, ride: ferris.rideState, merry: carousel.merryState });
  snowball.update(dt);
  ferris.update(dt);
  // 대관람차 타는 동안은 다른 사람 이름표를 숨긴다
  setOthersHidden(ferris.rideState?.on === true);
  carousel.update(dt);
  carouselMusic.update(carousel.closeness);
  cookie.update();
  piano.update(dt);
  vending.update(dt);
  photo.update(dt);
  wave.update(dt);
  npc.update(dt);
  letters.update(dt);
  hunt.update(t, dt);
  burn.update(dt);
  rest.update(dt);
  guide.update(dt);

  postfx.render(cam.camera);
  updateNameTags(cam.camera, cam.occluderObjects, rawDt);
  photo.afterRender();
  map.afterRender();
  if (!firstFrameDrawn) {
    // 셰이더 준비로 첫 프레임이 오래 걸리므로, 그려진 다음 프레임에 로딩 화면을 걷는다
    firstFrameDrawn = true;
    metrics.firstFrame();
    requestAnimationFrame(hideLoading);
    // 아직 화면에 안 잡힌 물체(뒤쪽 집 등)의 셰이더를 쉬는 동안 미리 컴파일해 둔다.
    // 안 하면 지도(항공샷)를 처음 열 때나 처음 보는 쪽으로 돌 때 잠깐 멈춘다
    setTimeout(() => void renderer.compileAsync(scene, cam.camera).catch(() => {}), 1500);
  }
});
