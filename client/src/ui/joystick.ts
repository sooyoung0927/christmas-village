import { t } from '../i18n';
import './joystick.css';
import { JOYSTICK } from '../constants';
import type { KeyboardInput } from '../core/keyboard';

/** 터치 화면인지 (마우스가 없는 기기) */
export function isTouchDevice(): boolean {
  return matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
}

/**
 * 모바일 조작: 왼쪽 아래 가상 조이스틱 + 오른쪽 아래 점프 버튼.
 * 조이스틱은 밀어낸 방향·거리를 KeyboardInput에 넘기고, 놓으면 멈춘다. 반환값으로 보이기/숨기기.
 */
export function attachTouchControls(input: KeyboardInput): { setVisible(v: boolean): void } {
  // CSS도 같은 기준으로 (pointer: coarse 가 아닌 터치 노트북·키보드 붙인 태블릿에서도 버튼이 조이스틱에 가리지 않게)
  document.documentElement.classList.add('touch-ui');
  const root = document.createElement('div');
  root.className = 'touch-controls';
  const base = document.createElement('div');
  base.className = 'joy-base';
  base.setAttribute('aria-label', t('joy.aria'));
  const knob = document.createElement('div');
  knob.className = 'joy-knob';
  base.append(knob);
  const jump = document.createElement('button');
  jump.type = 'button';
  jump.className = 'joy-jump';
  jump.textContent = '⤒';
  jump.setAttribute('aria-label', t('joy.jump'));
  root.append(base, jump);
  document.body.append(root);

  const R = JOYSTICK.radius;
  let active: number | null = null;
  let cx = 0;
  let cy = 0;

  const move = (x: number, y: number) => {
    let dx = x - cx;
    let dy = y - cy;
    const len = Math.hypot(dx, dy);
    if (len > R) {
      dx = (dx / len) * R;
      dy = (dy / len) * R;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const k = Math.hypot(dx, dy) / R;
    // 가운데 조금은 무시 (손가락 떨림)
    if (k < JOYSTICK.deadZone) input.setStick(0, 0);
    else input.setStick(dx / R, -dy / R);
  };
  const end = () => {
    active = null;
    knob.style.transform = '';
    base.classList.remove('active');
    input.setStick(0, 0);
  };

  base.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    active = e.pointerId;
    base.setPointerCapture(e.pointerId);
    const r = base.getBoundingClientRect();
    cx = r.left + r.width / 2;
    cy = r.top + r.height / 2;
    base.classList.add('active');
    move(e.clientX, e.clientY);
  });
  base.addEventListener('pointermove', (e) => {
    if (e.pointerId === active) move(e.clientX, e.clientY);
  });
  base.addEventListener('pointerup', end);
  base.addEventListener('pointercancel', end);
  jump.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    input.queueJump();
  });

  return {
    setVisible(v: boolean) {
      root.classList.toggle('hidden', !v);
      if (!v) end();
    },
  };
}
