import { MUSIC } from '../constants';
import { parseTrack, SONGS, type NoteEvent } from './songs';
import { INSTRUMENTS, playBass, playNote, type Instrument } from './synth';

export interface MusicSettings {
  enabled: boolean;
  instrument: Instrument;
  /** 0 ~ 1 */
  volume: number;
}

export interface CompiledSong {
  title: string;
  secondsPerBeat: number;
  melody: NoteEvent[];
  bass: NoteEvent[];
  /** 전체 길이 (박, 반복 포함) */
  length: number;
}

export function compile(): CompiledSong[] {
  return SONGS.map((s) => {
    const m = parseTrack(s.melody);
    const b = parseTrack(s.bass);
    const repeat = s.repeat ?? 1;
    const rep = (notes: NoteEvent[], len: number) => Array.from({ length: repeat }, (_, i) => notes.map((n) => ({ ...n, beat: n.beat + i * len }))).flat();
    return { title: s.title, secondsPerBeat: 60 / s.bpm, melody: rep(m.notes, m.length), bass: rep(b.notes, b.length), length: m.length * repeat };
  });
}

function loadSettings(): MusicSettings {
  const d = MUSIC.defaults;
  try {
    const raw = JSON.parse(localStorage.getItem(MUSIC.storageKey) ?? 'null') as Partial<MusicSettings> | null;
    if (!raw) return { ...d };
    return {
      enabled: typeof raw.enabled === 'boolean' ? raw.enabled : d.enabled,
      instrument: INSTRUMENTS.some((i) => i.id === raw.instrument) ? raw.instrument! : d.instrument,
      volume: typeof raw.volume === 'number' && raw.volume >= 0 && raw.volume <= 1 ? raw.volume : d.volume,
    };
  } catch {
    return { ...d };
  }
}

/**
 * 캐롤 배경음악. 곡을 차례로 돌며 연주한다.
 * 브라우저는 사용자가 한 번 누르기 전엔 소리를 막으므로 첫 입력 때 시작한다.
 */
export class MusicPlayer {
  readonly settings: MusicSettings = loadSettings();
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private readonly songs = compile();
  private songIndex = 0;
  /** 현재 곡 0박의 AudioContext 시각 */
  private songStart = 0;
  private nextMelody = 0;
  private nextBass = 0;
  private timer = 0;
  private readonly listeners = new Set<() => void>();
  /** 회전목마 오르골처럼 가까운 곳의 음악이 나는 동안 배경음악을 줄이는 배율 (1 = 그대로) */
  private duck = 1;

  constructor() {
    const unlock = () => {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      if (this.settings.enabled) this.start();
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    // 탭을 숨기면 쉬었다가 돌아오면 이어서
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else if (this.settings.enabled) void this.ctx.resume();
    });
  }

  get currentTitle(): string {
    return this.songs[this.songIndex].title;
  }

  get playing(): boolean {
    return this.timer !== 0;
  }

  onChange(fn: () => void): void {
    this.listeners.add(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  private save(): void {
    localStorage.setItem(MUSIC.storageKey, JSON.stringify(this.settings));
  }

  private ensureContext(): AudioContext {
    if (this.ctx) return this.ctx;
    const ctx = new AudioContext();
    const master = ctx.createGain();
    // 은은한 울림: 원음 + 딜레이 피드백
    const E = MUSIC.echo;
    const delay = ctx.createDelay(1);
    delay.delayTime.value = E.delay;
    const fb = ctx.createGain();
    fb.gain.value = E.feedback;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = E.lowpass;
    const wet = ctx.createGain();
    wet.gain.value = E.wet;
    master.connect(ctx.destination);
    master.connect(delay);
    delay.connect(lp).connect(fb).connect(delay);
    lp.connect(wet).connect(ctx.destination);
    this.ctx = ctx;
    this.master = master;
    this.applyVolume();
    return ctx;
  }

  private applyVolume(): void {
    if (!this.master || !this.ctx) return;
    const v = this.settings.volume;
    this.master.gain.setTargetAtTime(v * v * MUSIC.masterGain * this.duck, this.ctx.currentTime, 0.3);
  }

  start(): void {
    const ctx = this.ensureContext();
    void ctx.resume();
    if (this.timer) return;
    this.beginSong(this.songIndex, ctx.currentTime + 0.1);
    this.timer = window.setInterval(() => this.tick(), MUSIC.tickMs);
    this.emit();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = 0;
    // 이미 예약된 음은 볼륨을 내려 끊는다
    if (this.ctx && this.master) {
      const g = this.master.gain;
      g.cancelScheduledValues(this.ctx.currentTime);
      g.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      const ctx = this.ctx;
      setTimeout(() => {
        if (!this.timer) void ctx.suspend();
      }, 400);
    }
    this.emit();
  }

  setEnabled(on: boolean): void {
    this.settings.enabled = on;
    this.save();
    if (on) {
      this.start();
      this.applyVolume();
    } else this.stop();
  }

  setInstrument(i: Instrument): void {
    this.settings.instrument = i;
    this.save();
    this.emit();
  }

  /** 배경음악을 잠깐 줄인다 (1 = 원래대로) */
  setDuck(k: number): void {
    if (Math.abs(k - this.duck) < 0.02) return;
    this.duck = k;
    if (this.timer) this.applyVolume();
  }

  setVolume(v: number): void {
    this.settings.volume = Math.min(1, Math.max(0, v));
    this.save();
    this.applyVolume();
  }

  /** 다음 곡으로 바로 넘어간다 */
  next(): void {
    const idx = (this.songIndex + 1) % this.songs.length;
    if (!this.timer || !this.ctx) {
      this.songIndex = idx;
      this.emit();
      return;
    }
    this.stop();
    this.songIndex = idx;
    this.settings.enabled = true;
    // 끊는 페이드가 끝난 뒤 다시 시작
    setTimeout(() => {
      this.applyVolume();
      this.start();
    }, 450);
  }

  private beginSong(index: number, at: number): void {
    this.songIndex = index;
    this.songStart = at;
    this.nextMelody = 0;
    this.nextBass = 0;
    this.emit();
  }

  /** 앞으로 lookahead초 안에 시작할 음을 예약한다 */
  private tick(): void {
    const ctx = this.ctx!;
    const song = this.songs[this.songIndex];
    const spb = song.secondsPerBeat;
    const horizon = ctx.currentTime + MUSIC.lookahead;

    while (this.nextMelody < song.melody.length) {
      const n = song.melody[this.nextMelody];
      const t = this.songStart + n.beat * spb;
      if (t > horizon) break;
      if (t >= ctx.currentTime - 0.05) playNote(ctx, this.master!, this.settings.instrument, n.midi, t, n.beats * spb, MUSIC.melodyGain);
      this.nextMelody++;
    }
    while (this.nextBass < song.bass.length) {
      const n = song.bass[this.nextBass];
      const t = this.songStart + n.beat * spb;
      if (t > horizon) break;
      if (t >= ctx.currentTime - 0.05) playBass(ctx, this.master!, n.midi, t, n.beats * spb, MUSIC.bassGain);
      this.nextBass++;
    }

    const end = this.songStart + song.length * spb;
    if (this.nextMelody >= song.melody.length && this.nextBass >= song.bass.length && ctx.currentTime > end - MUSIC.lookahead) {
      this.beginSong((this.songIndex + 1) % this.songs.length, end + MUSIC.gapSeconds);
    }
  }
}
