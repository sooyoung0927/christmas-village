import './onboarding.css';
import { ACCESSORIES, type Accessory } from '../character/accessories';
import { huntProgress, isUnlocked, requiredGifts } from '../hunt/progress';
import { iGa } from '../utils/korean';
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
}

const ACCESSORY_LABELS: Record<Accessory, { icon: string; label: string }> = {
  none: { icon: '⛄', label: '없음' },
  scarf: { icon: '🧣', label: '목도리' },
  santaHat: { icon: '🎅', label: '산타모자' },
  tie: { icon: '👔', label: '넥타이' },
  earmuffs: { icon: '🎧', label: '귀마개' },
  antlers: { icon: '🦌', label: '루돌프 뿔' },
  crown: { icon: '👑', label: '왕관' },
};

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

/** 몸통/장식/닉네임을 고르는 하단 카드. 닫히면 DOM에서 제거된다. */
export function openOnboarding(opts: OnboardingOptions): { close(): void } {
  const draft: OnboardingDraft = { nickname: opts.initial.nickname, appearance: { ...opts.initial.appearance } };

  const root = el('div', 'ob-layer');
  const card = el('div', 'card ob-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', '눈사람 꾸미기');
  root.append(card);

  card.append(el('h2', 'ob-title', opts.mode === 'create' ? '나만의 눈사람을 만들어요' : '눈사람 꾸미기'));

  // ── 선택지 그룹 공통
  const makeGroup = <T>(title: string, values: readonly T[], render: (v: T, btn: HTMLButtonElement) => void, get: () => T, set: (v: T) => void, cols = values.length) => {
    const section = el('section', 'ob-section');
    section.append(el('h3', 'ob-label', title));
    const row = el('div', 'ob-options');
    row.style.setProperty('--cols', String(cols));
    const buttons: HTMLButtonElement[] = [];
    const refresh = () => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(values[i] === get())));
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
    '몸통',
    BODY_TIERS,
    (n, b) => {
      b.innerHTML = tierIcon(n);
      b.append(el('span', 'ob-option-text', `${n}단`));
    },
    () => draft.appearance.tiers,
    (n) => (draft.appearance.tiers = n),
  );

  // 장식: 숨은 선물을 찾아야 열리는 것은 🔒와 필요한 개수를 보여 주고, 누르면 힌트만
  const found = huntProgress.count;
  const lockHint = el('p', 'ob-lock-hint');
  lockHint.setAttribute('aria-live', 'polite');
  makeGroup(
    `장식 · 🎁 숨은 선물 ${found}/${huntProgress.total}`,
    ACCESSORIES,
    (a, b) => {
      const locked = !isUnlocked(a, found);
      b.classList.toggle('locked', locked);
      b.append(el('span', 'ob-option-icon', locked ? '🔒' : ACCESSORY_LABELS[a].icon), el('span', 'ob-option-text', locked ? `선물 ${requiredGifts(a)}개` : ACCESSORY_LABELS[a].label));
      if (locked) b.title = `광장 곳곳에 숨은 선물을 ${requiredGifts(a)}개 찾으면 ${iGa(`'${ACCESSORY_LABELS[a].label}'`)} 열려요`;
    },
    () => draft.appearance.accessory,
    (a) => {
      if (!isUnlocked(a, found)) {
        lockHint.textContent = `🔒 광장을 돌아다니며 숨은 선물을 ${requiredGifts(a)}개 찾으면 ${iGa(ACCESSORY_LABELS[a].label)} 열려요 (지금 ${found}개)`;
        return;
      }
      lockHint.textContent = '';
      draft.appearance.accessory = a;
    },
    4,
  );
  card.append(lockHint);

  // ── 닉네임
  const nickSection = el('section', 'ob-section');
  const nickLabel = el('label', 'ob-label', '닉네임');
  const input = el('input', 'ob-input');
  input.id = 'ob-nickname';
  nickLabel.htmlFor = input.id;
  input.type = 'text';
  input.maxLength = NICKNAME_MAX;
  input.placeholder = `${NICKNAME_MAX}자까지`;
  input.autocomplete = 'off';
  input.enterKeyHint = 'done';
  input.value = draft.nickname;
  const error = el('p', 'ob-error');
  error.setAttribute('aria-live', 'polite');
  // 주인장 전용 닉네임이면 비밀번호 칸이 열린다
  const ownerRow = el('div', 'ob-owner hidden');
  const ownerInput = el('input', 'ob-input');
  ownerInput.type = 'password';
  ownerInput.placeholder = '🔑 주인장 비밀번호';
  ownerInput.autocomplete = 'current-password';
  ownerInput.setAttribute('aria-label', '주인장 비밀번호');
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
    const cancel = el('button', 'btn btn-secondary', '취소');
    cancel.type = 'button';
    cancel.addEventListener('click', () => {
      close();
      opts.onCancel?.();
    });
    actions.append(cancel);
  }
  const confirm = el('button', 'btn btn-primary', opts.mode === 'create' ? '시작하기' : '저장');
  confirm.type = 'button';
  actions.append(confirm);
  card.append(actions);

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
      error.textContent = `지금 광장에 '${nickname}'님이 이미 있어요. 다른 닉네임을 써 주세요`;
      input.focus();
      return;
    }
    const typedKey = ownerRow.classList.contains('hidden') ? undefined : ownerInput.value.trim();
    checking = true;
    confirm.disabled = true;
    confirm.textContent = '확인 중…';
    const r = await checkNickname(nickname, typedKey || undefined);
    checking = false;
    confirm.disabled = false;
    confirm.textContent = confirmLabel;
    if (!r.ok) {
      if (r.code === 'RESERVED_NICKNAME' || r.code === 'WRONG_OWNER_KEY') {
        const wasOpen = !ownerRow.classList.contains('hidden');
        if (!wasOpen) setOwnerKey(null); // 저장된 비밀번호가 바뀌었으면 지운다
        ownerRow.classList.remove('hidden');
        error.textContent = r.code === 'WRONG_OWNER_KEY' && wasOpen ? '비밀번호가 맞지 않아요' : `'${nickname}' 닉네임은 마을 주인만 쓸 수 있어요. 주인이라면 비밀번호를 입력해 주세요`;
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
  return { close };
}
