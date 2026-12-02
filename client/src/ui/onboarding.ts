import './onboarding.css';
import { ACCESSORIES, type Accessory } from '../character/accessories';
import { ACCESSORY_SLOT, parseAppearance, toggleAccessory } from '../../../shared/appearance';
import { huntProgress, isUnlocked, requiredGifts } from '../hunt/progress';
import { type Key, lang, LANG_NAMES, LANGS, setLang, t } from '../i18n';
import { I18N } from '../constants';
import { BODY_TIERS, type BodyTiers, type SnowmanAppearance } from '../character/snowman';
import { NICKNAME_MAX } from '../../../shared/wish';
import { checkNickname, getOwnerKey, setOwnerKey } from '../profile/owner';
import { normalizeNickname, validateNickname } from '../profile/profile';

export interface OnboardingDraft {
  nickname: string;
  appearance: SnowmanAppearance;
}

export interface OnboardingOptions {
  /** create = 첫 방문(취소 없음), edit = 꾸미기 버튼으로 다시 열기 */
  mode: 'create' | 'edit';
  initial: OnboardingDraft;
  /** 선택이 바뀔 때마다 호출 → 3D 미리보기 반영 */
  onPreview(draft: OnboardingDraft): void;
  /** 같은 광장의 다른 사람이 이미 쓰는 닉네임인지 */
  isTaken?(nickname: string): boolean;
  onConfirm(draft: OnboardingDraft): void;
  onCancel?(): void;
  /** 기기 옮기기: create면 '코드로 이어하기', edit면 '다른 기기로 옮기기' 링크 */
  onTransfer?(): void;
}

/** 장식 줄 맨 앞의 "없음" (누르면 다 벗기) */
type AccessoryChoice = Accessory | 'none';
const ACCESSORY_ICONS: Record<AccessoryChoice, string> = {
  none: '⛄',
  scarf: '🧣',
  santaHat: '🎅',
  tie: '👔',
  earmuffs: '🎧',
  antlers: '🦌',
  crown: '👑',
};
const accessoryLabel = (a: AccessoryChoice) => t(`acc.${a}` as Key);

/** 꾸미기 중에 언어를 바꿔 다시 불러왔는지 (그러면 꾸미기를 다시 연다) */
export function hasSavedDraft(): boolean {
  try {
    return sessionStorage.getItem(I18N.draftKey) !== null;
  } catch {
    return false;
  }
}

/** 언어를 바꿔 다시 불러오기 전에 꾸미던 내용을 담아 두고, 다시 열 때 꺼낸다 */
function takeSavedDraft(): OnboardingDraft | null {
  try {
    const raw = sessionStorage.getItem(I18N.draftKey);
    sessionStorage.removeItem(I18N.draftKey);
    return raw ? (JSON.parse(raw) as OnboardingDraft) : null;
  } catch {
    return null;
  }
}

/** 눈사람 단수 아이콘 (원 쌓기 SVG) */
function tierIcon(n: BodyTiers): string {
  const radii = n === 1 ? [11] : n === 2 ? [10, 7.5] : [9, 7, 5.5];
  let y = 40;
  const circles = radii
    .map((r, i) => {
      y -= i === 0 ? r : radii[i - 1] * 0.8 + r * 0.8;
      return `<circle cx="20" cy="${y}" r="${r}" />`;
    })
    .join('');
  return `<svg viewBox="0 0 40 42" class="ob-tier-svg" aria-hidden="true">${circles}</svg>`;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** 몸통/장식/닉네임을 고르는 하단 카드. 닫히면 DOM에서 제거된다. card는 미리보기 시점을 카드 위 빈자리에 맞추는 데 쓴다 */
export function openOnboarding(opts: OnboardingOptions): { close(): void; card: HTMLElement } {
  const saved = takeSavedDraft();
  const savedApp = saved ? parseAppearance(saved.appearance) : null;
  const start = saved && savedApp ? { ...saved, appearance: savedApp } : opts.initial;
  const draft: OnboardingDraft = { nickname: String(start.nickname ?? ''), appearance: { tiers: start.appearance.tiers, accessories: [...start.appearance.accessories] } };
  if (saved) queueMicrotask(() => opts.onPreview(draft));

  const root = el('div', 'ob-layer');
  const card = el('div', 'card ob-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', t('ob.title.edit'));
  root.append(card);

  card.append(el('h2', 'ob-title', opts.mode === 'create' ? t('ob.title.create') : t('ob.title.edit')));

  // ── 언어: 고르면 꾸미던 내용을 담아 두고 다시 불러온다 (이름은 각 언어로)
  const langRow = el('div', 'ob-lang');
  langRow.setAttribute('role', 'group');
  langRow.setAttribute('aria-label', t('lang.label'));
  langRow.append(el('span', 'ob-lang-label', t('lang.label')));
  for (const l of LANGS) {
    const b = el('button', 'ob-lang-btn', LANG_NAMES[l]);
    b.type = 'button';
    b.lang = l;
    b.setAttribute('aria-pressed', String(l === lang));
    b.addEventListener('click', () => {
      if (l === lang) return;
      try {
        sessionStorage.setItem(I18N.draftKey, JSON.stringify({ ...draft, nickname: input.value }));
      } catch {
        /* 못 담으면 처음부터 */
      }
      setLang(l);
    });
    langRow.append(b);
  }
  card.append(langRow);

  // ── 선택지 그룹 공통 (isOn: 눌린 것으로 보일지. 장식은 여러 개가 눌릴 수 있다)
  const makeGroup = <T>(title: string, values: readonly T[], render: (v: T, btn: HTMLButtonElement) => void, isOn: (v: T) => boolean, set: (v: T) => void, cls = '') => {
    const section = el('section', 'ob-section');
    section.append(el('h3', 'ob-label', title));
    const row = el('div', `ob-options ${cls}`.trim());
    row.style.setProperty('--cols', String(values.length));
    const buttons: HTMLButtonElement[] = [];
    const refresh = () => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(isOn(values[i]))));
    values.forEach((v) => {
      const b = el('button', 'ob-option');
      b.type = 'button';
      render(v, b);
      b.addEventListener('click', () => {
        set(v);
        refresh();
        opts.onPreview(draft);
      });
      buttons.push(b);
      row.append(b);
    });
    refresh();
    section.append(row);
    card.append(section);
  };

  makeGroup(
    t('ob.body'),
    BODY_TIERS,
    (n, b) => {
      b.innerHTML = tierIcon(n);
      b.append(el('span', 'ob-option-text', t('ob.tier', { n })));
    },
    (n) => draft.appearance.tiers === n,
    (n) => (draft.appearance.tiers = n),
  );

  // 장식: 여러 개를 함께 (자리마다 하나 — 머리 위 산타모자·뿔·왕관은 바꿔 낀다). "없음"은 다 벗기.
  // 숨은 선물을 찾아야 열리는 것은 🔒와 필요한 개수를 보여 주고, 누르면 힌트만
  const found = huntProgress.count;
  const lockHint = el('p', 'ob-lock-hint');
  lockHint.setAttribute('aria-live', 'polite');
  const choices: readonly AccessoryChoice[] = ['none', ...ACCESSORIES];
  makeGroup(
    t('ob.accessory', { found, total: huntProgress.total }),
    choices,
    (a, b) => {
      const locked = a !== 'none' && !isUnlocked(a, found);
      b.classList.toggle('locked', locked);
      b.append(el('span', 'ob-option-icon', locked ? '🔒' : ACCESSORY_ICONS[a]), el('span', 'ob-option-text', locked ? t('ob.locked', { n: requiredGifts(a) }) : accessoryLabel(a)));
      if (locked) b.title = t('ob.lockedTitle', { n: requiredGifts(a), item: accessoryLabel(a) });
    },
    (a) => (a === 'none' ? draft.appearance.accessories.length === 0 : draft.appearance.accessories.includes(a)),
    (a) => {
      lockHint.textContent = '';
      if (a === 'none') {
        draft.appearance.accessories = [];
        return;
      }
      if (!isUnlocked(a, found)) {
        lockHint.textContent = t('ob.lockHint', { n: requiredGifts(a), item: accessoryLabel(a), found });
        return;
      }
      const before = draft.appearance.accessories;
      const replaced = !before.includes(a) && before.some((x) => ACCESSORY_SLOT[x] === ACCESSORY_SLOT[a]);
      draft.appearance.accessories = toggleAccessory(before, a);
      if (replaced && ACCESSORY_SLOT[a] === 'head') lockHint.textContent = t('ob.headOne');
    },
    'ob-acc',
  );
  card.append(lockHint);

  // ── 닉네임
  const nickSection = el('section', 'ob-section');
  const nickLabel = el('label', 'ob-label', t('ob.nickname'));
  const input = el('input', 'ob-input');
  input.id = 'ob-nickname';
  nickLabel.htmlFor = input.id;
  input.type = 'text';
  input.maxLength = NICKNAME_MAX;
  input.placeholder = t('ob.nickPlaceholder', { max: NICKNAME_MAX });
  input.autocomplete = 'off';
  input.enterKeyHint = 'done';
  input.value = draft.nickname;
  const error = el('p', 'ob-error');
  error.setAttribute('aria-live', 'polite');
  // 주인장 전용 닉네임이면 비밀번호 칸이 열린다
  const ownerRow = el('div', 'ob-owner hidden');
  const ownerInput = el('input', 'ob-input');
  ownerInput.type = 'password';
  ownerInput.placeholder = t('ob.ownerPw');
  ownerInput.autocomplete = 'current-password';
  ownerInput.setAttribute('aria-label', t('ob.ownerPwAria'));
  ownerRow.append(ownerInput);
  nickSection.append(nickLabel, input, ownerRow, error);
  card.append(nickSection);
  ownerInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) void submit();
  });

  input.addEventListener('input', () => {
    draft.nickname = input.value;
    error.textContent = '';
    ownerRow.classList.add('hidden');
    opts.onPreview({ ...draft, nickname: normalizeNickname(draft.nickname) });
  });

  // ── 버튼
  const actions = el('div', 'ob-actions');
  if (opts.mode === 'edit') {
    const cancel = el('button', 'btn btn-secondary', t('ob.cancel'));
    cancel.type = 'button';
    cancel.addEventListener('click', () => {
      close();
      opts.onCancel?.();
    });
    actions.append(cancel);
  }
  const confirm = el('button', 'btn btn-primary', opts.mode === 'create' ? t('ob.start') : t('ob.save'));
  confirm.type = 'button';
  actions.append(confirm);
  card.append(actions);
  if (opts.onTransfer) {
    // 처음 온 사람도 볼 수 있게 첫 화면 맨 아래에 (카톡에서 열었다가 Safari로 다시 온 사람 등)
    // 첫 화면엔 '기기·브라우저마다 따로 저장'을 한 줄 먼저 (카톡에서 열었던 사람이 Safari로 오면 처음부터라서)
    if (opts.mode === 'create') card.append(el('p', 'ob-transfer-hint', t('tr.savedHint')));
    const link = el('button', 'ob-transfer', opts.mode === 'create' ? t('tr.redeemLink') : t('tr.issueBtn'));
    link.type = 'button';
    link.addEventListener('click', () => opts.onTransfer!());
    card.append(link);
  }

  let checking = false;
  const confirmLabel = confirm.textContent;
  /** 길이는 여기서, 금칙어·주인장 전용은 서버에 물어본 뒤 저장 */
  const submit = async () => {
    if (checking) return;
    const typedOwnerKey = ownerRow.classList.contains('hidden') ? '' : ownerInput.value.trim();
    const msg = validateNickname(input.value, !!getOwnerKey() || !!typedOwnerKey);
    if (msg) {
      error.textContent = msg;
      input.focus();
      return;
    }
    const nickname = normalizeNickname(input.value);
    if (opts.isTaken?.(nickname)) {
      error.textContent = t('ob.nickTaken', { name: nickname });
      input.focus();
      return;
    }
    const typedKey = ownerRow.classList.contains('hidden') ? undefined : ownerInput.value.trim();
    checking = true;
    confirm.disabled = true;
    confirm.textContent = t('ob.checking');
    const r = await checkNickname(nickname, typedKey || undefined);
    checking = false;
    confirm.disabled = false;
    confirm.textContent = confirmLabel;
    if (!r.ok) {
      if (r.code === 'RESERVED_NICKNAME' || r.code === 'WRONG_OWNER_KEY') {
        const wasOpen = !ownerRow.classList.contains('hidden');
        if (!wasOpen) setOwnerKey(null); // 저장된 비밀번호가 바뀌었으면 지운다
        ownerRow.classList.remove('hidden');
        error.textContent = r.code === 'WRONG_OWNER_KEY' && wasOpen ? t('ob.wrongPw') : t('ob.reserved', { name: nickname });
        ownerInput.focus();
        return;
      }
      error.textContent = r.message;
      input.focus();
      return;
    }
    if (typedKey && r.owner) setOwnerKey(typedKey);
    close();
    opts.onConfirm({ nickname, appearance: { ...draft.appearance } });
  };
  confirm.addEventListener('click', () => void submit());
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) void submit();
  });

  document.body.append(root);
  // 모바일에서 키보드가 바로 튀어나오지 않도록, 처음 만들 때 데스크톱에서만 포커스
  if (opts.mode === 'create' && matchMedia('(pointer: fine)').matches) input.focus();

  function close() {
    root.remove();
  }
  return { close, card };
}
