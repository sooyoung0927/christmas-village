// 폰에서 소리 켜기.
// 브라우저는 "진짜 사용자 입력" 안에서만 소리를 켜 준다. 그런데 터치의 pointerdown·touchstart는
// 그 입력으로 치지 않는다(손가락을 뗄 때 pointerup·touchend·click만 인정). 그래서 폰에서는
// 첫 터치에 소리를 켜려다 막히고, 다시 시도하지 않아 음악이 영영 안 나왔다.
// 여기서는 인정되는 입력마다 깨워 보고, 소리가 꺼져 있으면(다른 앱에서 돌아옴 등) 또 깨운다.

const GESTURES = ['pointerup', 'touchend', 'click', 'keydown'] as const;

/** 아이폰 무음 스위치를 켜 둬도 웹 소리가 나게 (Safari 16.4+, 없으면 그냥 넘어감) */
function preferPlayback(): void {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (!session) return;
  try {
    session.type = 'playback';
  } catch {
    /* 지원 안 함 */
  }
}

/** 사용자 입력이 있을 때마다 wake()를 부른다 (소리를 켤 수 있는 순간) */
export function onUserGesture(wake: () => void): void {
  const handler = () => {
    preferPlayback();
    wake();
  };
  for (const type of GESTURES) window.addEventListener(type, handler, { capture: true, passive: true });
}

/** 멈춰 있으면 다시 깨운다. iOS는 'interrupted' 상태도 있다 */
export function resumeIfNeeded(ctx: AudioContext): void {
  if (ctx.state !== 'running') void ctx.resume().catch(() => {});
}
