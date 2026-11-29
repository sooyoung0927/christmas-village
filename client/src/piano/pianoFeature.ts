import { track } from '../net/metrics';
import type * as THREE from 'three';
import { sfxOutput } from '../audio/sfx';
import { playChime } from '../audio/synth';
import { FLOOR_PIANO } from '../constants';
import type { FloorPiano } from '../world/floorPiano';

const P = FLOOR_PIANO;

export interface PianoFeatureDeps {
  piano: FloorPiano;
  /** 내 눈사람 발 위치 */
  me(): THREE.Vector3;
  /** 같은 광장 사람들 (id, 발 위치) */
  others(): { id: string; position: THREE.Vector3 }[];
}

/**
 * 바닥 피아노: 건반에 올라서면(새 건반으로 옮기거나 점프했다 내려오면) 그 음이 울리고 건반이 빛난다.
 * 다른 사람도 이미 받고 있는 위치로 각자 기기에서 판정하므로 서버 메시지는 없다.
 * 다른 사람 발소리는 나와 멀수록 작게.
 */
export class PianoFeature {
  /** 사람 id → 지금 밟고 있는 건반(-1 = 없음), 마지막으로 울린 건반과 시각 */
  private readonly feet = new Map<string, { key: number; played: number; at: number }>();
  private time = 0;

  constructor(private readonly d: PianoFeatureDeps) {}

  update(dt: number): void {
    this.time += dt;
    const me = this.d.me();
    const seen = new Set<string>(['me']);
    this.step('me', me, 1);
    for (const o of this.d.others()) {
      seen.add(o.id);
      const dist = Math.hypot(o.position.x - me.x, o.position.z - me.z);
      this.step(o.id, o.position, Math.max(0, 1 - dist / P.hearRadius));
    }
    for (const id of this.feet.keys()) if (!seen.has(id)) this.feet.delete(id);
    this.d.piano.update(dt);
  }

  private step(id: string, pos: THREE.Vector3, loudness: number): void {
    const key = pos.y > P.maxFootY ? -1 : this.d.piano.keyAt(pos.x, pos.z);
    let f = this.feet.get(id);
    if (!f) {
      f = { key: -1, played: -1, at: -Infinity };
      this.feet.set(id, f);
    }
    if (f.key === key) return;
    f.key = key;
    if (key < 0) return;
    // 건반 가장자리에서 발이 들락날락할 때 같은 음이 연달아 울리지 않게
    if (key === f.played && this.time - f.at < P.retrigger) return;
    f.played = key;
    f.at = this.time;
    this.press(key, loudness);
  }

  private press(key: number, loudness: number): void {
    track('piano');
    this.d.piano.light(key);
    const a = sfxOutput();
    if (!a || loudness <= 0) return;
    playChime(a.ctx, a.out, this.d.piano.midi(key), a.ctx.currentTime, P.gain * loudness);
  }
}
