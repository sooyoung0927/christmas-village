// Web Audio로 직접 만드는 악기 소리. 외부 음원 없이 오실레이터 + 엔벌로프만 쓴다.

export type Instrument = 'musicBox' | 'piano' | 'bell';

export const INSTRUMENTS: { id: Instrument; label: string; icon: string }[] = [
  { id: 'musicBox', label: '오르골', icon: '🎁' },
  { id: 'piano', label: '피아노', icon: '🎹' },
  { id: 'bell', label: '종소리', icon: '🔔' },
];

interface Voice {
  /** 멜로디를 몇 옥타브 올려 연주할지 */
  octave: number;
  /** [배음 배수, 세기] */
  partials: [number, number][];
  wave: OscillatorType;
  attack: number;
  /** 지수 감쇠 시간 상수 (클수록 길게 울림) */
  decay: number;
  /** 음 길이와 상관없이 최소로 울리는 시간 */
  minRing: number;
  /** 악기끼리 크기를 맞추는 배율 */
  level: number;
}

const VOICES: Record<Instrument, Voice> = {
  // 오르골: 맑고 짧게 톡 튀는 소리
  musicBox: { octave: 1, partials: [[1, 1], [2, 0.12], [4, 0.06]], wave: 'sine', attack: 0.004, decay: 0.45, minRing: 1.4, level: 0.9 },
  // 피아노: 세모파 + 배음, 음 길이만큼 이어지다 줄어든다
  piano: { octave: 0, partials: [[1, 0.8], [2, 0.25], [3, 0.08]], wave: 'triangle', attack: 0.006, decay: 0.7, minRing: 0.9, level: 1.25 },
  // 종: 정수배가 아닌 배음으로 금속성 울림
  bell: { octave: 1, partials: [[1, 1], [2, 0.45], [2.76, 0.35], [5.4, 0.15]], wave: 'sine', attack: 0.003, decay: 1.0, minRing: 2.4, level: 0.55 },
};

export const midiToFreq = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** 한 음을 time에 예약한다. 끝나면 노드는 스스로 정리된다. */
export function playNote(ctx: AudioContext, out: AudioNode, instrument: Instrument, midi: number, time: number, seconds: number, gain: number): void {
  const v = VOICES[instrument];
  const freq = midiToFreq(midi + 12 * v.octave);
  const ring = Math.max(v.minRing, seconds + v.decay * 2);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, time);
  env.gain.linearRampToValueAtTime(gain * v.level, time + v.attack);
  env.gain.setTargetAtTime(0, time + v.attack, v.decay);
  env.connect(out);

  for (const [mult, amp] of v.partials) {
    const f = freq * mult;
    if (f > 12000) continue; // 너무 높은 배음은 생략
    const osc = ctx.createOscillator();
    osc.type = v.wave;
    osc.frequency.value = f;
    const g = ctx.createGain();
    g.gain.value = amp;
    osc.connect(g).connect(env);
    osc.start(time);
    osc.stop(time + ring);
    osc.onended = () => g.disconnect();
  }
  setTimeout(() => env.disconnect(), (time - ctx.currentTime + ring) * 1000 + 100);
}

/** 베이스: 부드러운 사인파 */
export function playBass(ctx: AudioContext, out: AudioNode, midi: number, time: number, seconds: number, gain: number): void {
  const env = ctx.createGain();
  const len = Math.max(0.3, seconds * 0.95);
  env.gain.setValueAtTime(0, time);
  env.gain.linearRampToValueAtTime(gain, time + 0.03);
  env.gain.setTargetAtTime(gain * 0.5, time + 0.05, len * 0.4);
  env.gain.setTargetAtTime(0, time + len, 0.08);
  env.connect(out);
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = midiToFreq(midi);
  osc.connect(env);
  osc.start(time);
  osc.stop(time + len + 0.5);
  osc.onended = () => env.disconnect();
}
