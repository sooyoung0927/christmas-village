import { INPUT } from '../constants';

export interface GestureHandlers {
  onDrag(dx: number, dy: number): void;
  onTap(clientX: number, clientY: number): void;
  /** factor > 1 이면 멀어짐 */
  onZoom(factor: number): void;
}

interface PointerState {
  x: number;
  y: number;
  startX: number;
  startY: number;
  startTime: number;
  dragging: boolean;
}

/** 드래그(카메라 회전) / 탭(물체 누르기) / 휠·핀치(줌)를 구분한다. */
export function attachGestures(el: HTMLElement, h: GestureHandlers): void {
  const pointers = new Map<number, PointerState>();
  let pinchDist = 0;

  const currentPinchDist = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  el.style.touchAction = 'none';

  el.addEventListener('pointerdown', (e) => {
    el.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      dragging: false,
    });
    if (pointers.size === 2) {
      pinchDist = currentPinchDist();
      for (const p of pointers.values()) p.dragging = true; // 핀치 중엔 탭 아님
    }
  });

  el.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;

    if (pointers.size === 1) {
      if (!p.dragging && Math.hypot(p.x - p.startX, p.y - p.startY) > INPUT.tapMaxMove) p.dragging = true;
      if (p.dragging) h.onDrag(dx, dy);
    } else if (pointers.size === 2) {
      const d = currentPinchDist();
      if (pinchDist > 0 && d > 0) h.onZoom(pinchDist / d);
      pinchDist = d;
    }
  });

  const end = (e: PointerEvent, cancelled: boolean) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchDist = 0;
    if (cancelled || p.dragging || e.button > 0) return;
    if (performance.now() - p.startTime <= INPUT.tapMaxDuration) h.onTap(e.clientX, e.clientY);
  };
  el.addEventListener('pointerup', (e) => end(e, false));
  el.addEventListener('pointercancel', (e) => end(e, true));

  el.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      h.onZoom(Math.exp(e.deltaY * INPUT.wheelZoomSpeed));
    },
    { passive: false },
  );
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
