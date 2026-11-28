import { CAROUSEL, MUSIC } from '../constants';
import { compile, type CompiledSong, type MusicPlayer } from './music';
import { sfxOutput } from './sfx';
import { playBass, playNote } from './synth';

const M = CAROUSEL.music;

/**
 * 회전목마 오르골: 회전목마 가까이 가면 왈츠 캐롤이 점점 크게 들리고, 그동안 배경음악은 줄어든다.
 * 배경음악을 꺼 두면(🔇) 이것도 나지 않는다. 볼륨은 배경음악 볼륨을 따른다.
 */
export class CarouselMusic {
  private readonly song: CompiledSong;
  private out: GainNode | null = null;
  private playing = false;
  /** 이번 반복 0박의 AudioContext 시각 */
  private start = 0;
  private nextMelody = 0;
  private nextBass = 0;

  constructor(private readonly music: MusicPlayer) {
    const songs = compile();
    this.song = songs.find((s) => s.title === M.song) ?? songs[0];
  }

  /** closeness: 0(멀다) ~ 1(바로 옆이나 타는 중) */
  update(closeness: number): void {
    const on = this.music.settings.enabled && closeness > 0;
    this.music.setDuck(on ? 1 - (1 - M.duck) * closeness : 1);
    const a = sfxOutput();
    if (!a) return;
    const { ctx } = a;
    if (!this.out) {
      this.out = ctx.createGain();
      this.out.gain.value = 0;
      this.out.connect(a.out);
    }
    const v = this.music.settings.volume;
    this.out.gain.setTargetAtTime(on ? closeness * closeness * v * v * M.gain : 0, ctx.currentTime, 0.25);
    if (!on) {
      this.playing = false;
      return;
    }
    if (!this.playing) {
      this.playing = true;
      this.start = ctx.currentTime + 0.1;
      this.nextMelody = this.nextBass = 0;
    }
    const spb = this.song.secondsPerBeat;
    const horizon = ctx.currentTime + M.lookahead;
    const mel = this.song.melody;
    while (this.nextMelody < mel.length && this.start + mel[this.nextMelody].beat * spb < horizon) {
      const n = mel[this.nextMelody++];
      playNote(ctx, this.out, 'musicBox', n.midi, this.start + n.beat * spb, n.beats * spb, MUSIC.melodyGain);
    }
    const bass = this.song.bass;
    while (this.nextBass < bass.length && this.start + bass[this.nextBass].beat * spb < horizon) {
      const n = bass[this.nextBass++];
      playBass(ctx, this.out, n.midi + 12, this.start + n.beat * spb, n.beats * spb, MUSIC.bassGain * 0.6);
    }
    // 한 곡이 끝나면 쉬었다가 처음부터
    const end = this.start + this.song.length * spb;
    if (this.nextMelody >= mel.length && this.nextBass >= bass.length && ctx.currentTime > end - M.lookahead) {
      this.start = end + MUSIC.gapSeconds;
      this.nextMelody = this.nextBass = 0;
    }
  }
}
