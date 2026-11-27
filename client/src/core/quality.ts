import * as THREE from 'three';
import { QUALITY, type QualityLevel, type QualityPreset } from '../constants';
import { globalUniforms } from './uniforms';

type Listener = (preset: QualityPreset, level: QualityLevel) => void;

/**
 * 화질 설정(선명하게 = high / 가볍게 = low).
 * pixelRatio·그림자·파티클 양을 한곳에서 관리하고, 나중에 설정 UI는 set()만 부르면 된다.
 */
export class QualityManager {
  private level: QualityLevel;
  private readonly listeners = new Set<Listener>();

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
  ) {
    this.level = QualityManager.load();
  }

  get current(): QualityLevel {
    return this.level;
  }

  get preset(): QualityPreset {
    return QUALITY.presets[this.level];
  }

  set(level: QualityLevel): void {
    if (!(level in QUALITY.presets)) return;
    this.level = level;
    try {
      localStorage.setItem(QUALITY.storageKey, level);
    } catch {
      /* 저장 불가 환경은 무시 */
    }
    this.apply();
  }

  onChange(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** 현재 설정을 렌더러에 반영. 창 크기/모니터(DPR)가 바뀔 때도 호출한다. */
  apply(): void {
    const p = this.preset;
    const ratio = Math.min(window.devicePixelRatio || 1, p.maxPixelRatio);
    if (this.renderer.getPixelRatio() !== ratio) this.renderer.setPixelRatio(ratio);
    globalUniforms.uPixelRatio.value = ratio;

    if (this.renderer.shadowMap.enabled !== p.shadows) {
      this.renderer.shadowMap.enabled = p.shadows;
      // 그림자 on/off는 셰이더 재컴파일이 필요
      this.scene.traverse((obj) => {
        const mat = (obj as THREE.Mesh).material;
        if (!mat) return;
        for (const m of Array.isArray(mat) ? mat : [mat]) m.needsUpdate = true;
      });
    }

    for (const fn of this.listeners) fn(p, this.level);
  }

  private static load(): QualityLevel {
    try {
      const saved = localStorage.getItem(QUALITY.storageKey);
      if (saved && saved in QUALITY.presets) return saved as QualityLevel;
    } catch {
      /* noop */
    }
    // 저장된 값이 없으면: 터치 기기(휴대폰·태블릿)는 가볍게, 나머지는 선명하게
    return matchMedia('(pointer: coarse)').matches ? 'low' : QUALITY.defaultLevel;
  }
}
