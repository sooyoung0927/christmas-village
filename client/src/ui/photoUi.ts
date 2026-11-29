import { t } from '../i18n';
import { track } from '../net/metrics';
import './photo.css';
import type { SnowmanPose } from '../character/snowman';
import { PHOTO, SNOW_TEXT } from '../constants';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

const POSES: { id: SnowmanPose; icon: string; label: string }[] = [
  { id: 'wave', icon: '👋', label: t('pose.wave') },
  { id: 'cheer', icon: '🙌', label: t('pose.cheer') },
  { id: 'heart', icon: '💗', label: t('pose.heart') },
  { id: 'jump', icon: '✨', label: t('pose.jump') },
];

export interface PhotoPanelOptions {
  pose: SnowmanPose;
  text: string;
  /** 배경 눈 글씨를 쓸 수 있는 장소인지 */
  allowText: boolean;
  /** false면 찰칵 버튼 없음 (같이 선 사람: 찍는 사람이 누른다) */
  canShoot?: boolean;
  /** 카드 아래 안내 한 줄 (같이 찍는 사람 목록 등) */
  note?: string;
  /** 있으면 "친구 초대" 버튼 (사진관에서 찍는 사람) */
  onInvite?(): void;
  onPose(p: SnowmanPose): void;
  /** 배경 눈 글씨 (빈 문자열 = 지우기) */
  onText(text: string): void;
  onShoot(): void;
  onClose(): void;
}

/** 포즈 고르기 + 배경 글씨 + 찰칵 */
export function openPhotoPanel(o: PhotoPanelOptions): { close(): void; setNote(text: string): void; setText(text: string): void } {
  const layer = el('div', 'ob-layer');
  const card = el('div', 'card ob-card photo-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', t('photo.aria'));
  card.append(el('h2', 'ob-title', t('photo.pickPose')));

  const row = el('div', 'ob-options');
  row.style.setProperty('--cols', String(POSES.length));
  let pose = o.pose;
  const buttons = POSES.map((p) => {
    const b = el('button', 'ob-option');
    b.type = 'button';
    b.append(el('span', 'ob-option-icon', p.icon), el('span', 'ob-option-text', p.label));
    b.addEventListener('click', () => {
      pose = p.id;
      refresh();
      o.onPose(p.id);
    });
    row.append(b);
    return b;
  });
  const refresh = () => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(POSES[i].id === pose)));
  refresh();
  card.append(row);

  // 배경 눈 글씨
  const textRow = el('div', 'photo-text-row');
  const input = el('input', 'photo-text');
  input.type = 'text';
  input.placeholder = t('photo.snowTextPh', { max: SNOW_TEXT.maxChars });
  input.value = o.text;
  input.setAttribute('aria-label', t('photo.snowTextAria'));
  const write = el('button', 'btn btn-secondary photo-write', t('photo.write'));
  write.type = 'button';
  const applyText = () => {
    const chars = [...input.value].slice(0, SNOW_TEXT.maxChars).join('');
    input.value = chars;
    o.onText(chars);
  };
  input.addEventListener('input', () => {
    const chars = [...input.value];
    if (chars.length > SNOW_TEXT.maxChars) input.value = chars.slice(0, SNOW_TEXT.maxChars).join('');
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') applyText();
  });
  write.addEventListener('click', applyText);
  textRow.append(input, write);
  if (o.allowText) card.append(textRow);

  const note = el('p', 'photo-note');
  note.setAttribute('aria-live', 'polite');
  note.textContent = o.note ?? '';
  card.append(note);

  // 아래 버튼 줄: 닫기 · (친구 초대) · 찰칵
  const actions = el('div', 'ob-actions');
  const canShoot = o.canShoot !== false;
  const close = el('button', 'btn btn-secondary', canShoot ? t('common.close') : t('common.leave'));
  const shoot = el('button', 'btn btn-primary', t('photo.shoot'));
  close.type = shoot.type = 'button';
  actions.append(close);
  if (o.onInvite) {
    const invite = el('button', 'btn btn-secondary photo-invite', t('photo.inviteFriend'));
    invite.type = 'button';
    invite.setAttribute('aria-label', t('photo.inviteFriendAria'));
    invite.addEventListener('click', () => o.onInvite?.());
    actions.append(invite);
  }
  if (canShoot) actions.append(shoot);
  card.append(actions);

  layer.append(card);
  document.body.append(layer);

  const remove = () => layer.remove();
  close.addEventListener('click', () => {
    remove();
    o.onClose();
  });
  shoot.addEventListener('click', () => {
    remove();
    o.onShoot();
  });
  return {
    close: remove,
    setNote: (text) => (note.textContent = text),
    setText: (text) => (input.value = text),
  };
}

/** 사진에 담기는 범위 (화면 가운데 정사각형) 표시 */
export class PhotoFrame {
  private readonly node = el('div', 'photo-frame hidden');
  constructor() {
    for (const c of ['tl', 'tr', 'bl', 'br']) this.node.append(el('span', `photo-frame-corner ${c}`));
    document.body.append(this.node);
  }
  show(on: boolean): void {
    this.node.classList.toggle('hidden', !on);
  }
}

/** 화면 가운데 큰 숫자 (null = 숨김) */
export class PhotoCountdown {
  private readonly node = el('div', 'photo-count hidden');
  constructor() {
    document.body.append(this.node);
  }
  set(text: string | null): void {
    this.node.classList.toggle('hidden', text === null);
    if (text === null || this.node.textContent === text) return;
    this.node.textContent = text;
    this.node.classList.remove('pop');
    void this.node.offsetWidth;
    this.node.classList.add('pop');
  }
}

/** 찰칵 순간 하얀 번쩍임 */
export function flash(): void {
  const f = el('div', 'photo-flash');
  f.style.animationDuration = `${PHOTO.flashMs}ms`;
  document.body.append(f);
  window.setTimeout(() => f.remove(), PHOTO.flashMs);
}

export interface PhotoResultOptions {
  image: HTMLCanvasElement;
  /** 친구 초대 링크 (사진관에서 시작) */
  inviteUrl: string;
  inviteText: string;
  onRetake(): void;
  onClose(): void;
  /** 사진 말고 다른 결과(쿠키 카드 등)에 쓸 때 바꾸는 글자들 */
  labels?: { title?: string; retake?: string; saved?: string; shareTitle?: string; fileName?: string };
}

function toBlob(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error(t('photo.blobFail')))), 'image/png'));
}

/** 아이콘 위 / 글씨 아래인 작은 도구 버튼 */
function toolButton(icon: string, label: string, primary = false): HTMLButtonElement {
  const b = el('button', `photo-tool${primary ? ' primary' : ''}`);
  b.type = 'button';
  b.append(el('span', 'photo-tool-icon', icon), el('span', 'photo-tool-text', label));
  return b;
}

/** 완성된 폴라로이드: 저장 / 친구 초대 / 다시 찍기 / 닫기 (한 줄) */
export function openPhotoResult(o: PhotoResultOptions): void {
  const layer = el('div', 'photo-result-layer');
  const card = el('div', 'card photo-result');
  card.setAttribute('role', 'dialog');
  const L = o.labels ?? {};
  card.setAttribute('aria-label', L.title ?? t('photo.resultTitle'));
  const img = el('img', 'photo-img');
  img.src = o.image.toDataURL('image/png');
  img.alt = t('photo.polaroidAlt');
  const status = el('p', 'photo-status');
  status.setAttribute('aria-live', 'polite');

  const actions = el('div', 'photo-actions');
  const save = toolButton('💾', t('photo.save'), true);
  const invite = toolButton('💌', t('photo.invite'), true);
  const retake = toolButton('🔄', L.retake ?? t('photo.retake'));
  const close = toolButton('✕', t('common.close'));
  actions.append(save, invite, retake, close);
  card.append(img, status, actions);
  layer.append(card);
  document.body.append(layer);

  const fileName = `${L.fileName ?? PHOTO.fileName}-${Date.now()}.png`;

  save.addEventListener('click', async () => {
    const url = URL.createObjectURL(await toBlob(o.image));
    const a = el('a');
    a.href = url;
    a.download = fileName;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    status.textContent = L.saved ?? t('photo.saved');
  });

  // 공유 창이 있으면 사진 + 초대 링크를 함께, 없으면 링크를 복사
  invite.addEventListener('click', async () => {
    track('invite');
    const text = o.inviteText;
    if (navigator.share) {
      try {
        const file = new File([await toBlob(o.image)], fileName, { type: 'image/png' });
        const withFile = navigator.canShare?.({ files: [file] }) ?? false;
        await navigator.share({ title: L.shareTitle ?? t('photo.shareTitle'), text, url: o.inviteUrl, ...(withFile ? { files: [file] } : {}) });
        status.textContent = t('photo.inviteSent');
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return; // 사용자가 닫음
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${o.inviteUrl}`);
      status.textContent = t('photo.linkCopied');
    } catch {
      status.textContent = o.inviteUrl;
    }
  });
  retake.addEventListener('click', () => {
    layer.remove();
    o.onRetake();
  });
  close.addEventListener('click', () => {
    layer.remove();
    o.onClose();
  });
}
