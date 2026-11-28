import { SFX } from '../constants';

// 효과음용 오디오 (배경음악과 따로). 배경음악을 꺼 둬도 내가 직접 낸 소리는 들린다.
// 브라우저는 사용자 입력 안에서만 소리를 켜 주므로, 첫 입력 때 미리 만들어 깨워 둔다.

let ctx: AudioContext | null = null;
let out: GainNode | null = null;

function ensure(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext();
    out = ctx.createGain();
    out.connect(ctx.destination);
    // 은은한 메아리: 짧은 지연 + 되먹임, 높은 소리는 깎아 부드럽게 (마른 소리가 덜 딱딱하게)
    const E = SFX.echo;
    const delay = ctx.createDelay(1);
    delay.delayTime.value = E.time;
    const fb = ctx.createGain();
    fb.gain.value = E.feedback;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = E.lowpass;
    const wet = ctx.createGain();
    wet.gain.value = E.wet;
    out.connect(delay);
    delay.connect(lp).connect(fb).connect(delay);
    lp.connect(wet).connect(ctx.destination);
  }
  return ctx;
}

const unlock = () => {
  void ensure().resume();
};
for (const type of ['pointerdown', 'keydown', 'touchstart'] as const) window.addEventListener(type, unlock, { passive: true });

document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) void ctx.suspend();
  else void ctx.resume();
});

/** 지금 소리를 낼 수 있으면 { ctx, out }, 아직 첫 입력 전이면 null */
export function sfxOutput(): { ctx: AudioContext; out: AudioNode } | null {
  if (!ctx || !out || ctx.state !== 'running') return null;
  return { ctx, out };
}
