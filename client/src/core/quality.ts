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
  /** 느려서 자동으로 낮춘 픽셀 비율 상한 (없으면 null) */
  private ratioCap: number | null = null;
  private sampleTime = 0;
  private sampleFrames = 0;
  private elapsed = 0;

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
    const ratio = Math.min(window.devicePixelRatio || 1, p.maxPixelRatio, this.ratioCap ?? Infinity);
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

  /**
   * 매 프레임 호출 (dt는 자르기 전 실제 프레임 시간, 초). 평균 FPS가 낮으면 픽셀 비율을 한 단계 낮춘다.
   * 숨긴 탭은 timer가 시간을 멈춰 주고, 그 밖의 한 번짜리 긴 멈춤(2초 넘는 프레임)은 세지 않는다.
   * (아주 느린 기기는 프레임마다 0.5초 넘게 걸리기도 해서, 그런 프레임은 세야 1배로 내려간다)
   */
  tick(dt: number): void {
    const A = QUALITY.adaptive;
    if (dt <= 0 || dt > 2) return;
    this.elapsed += dt;
    if (this.elapsed < A.warmupSeconds) return;
    const current = this.renderer.getPixelRatio();
    const next = A.fallbackSteps.find((r) => r < current - 0.01);
    if (next === undefined) return; // 이미 가장 낮음
    this.sampleTime += dt;
    this.sampleFrames++;
    if (this.sampleTime < A.sampleSeconds) return;
    const fps = this.sampleFrames / this.sampleTime;
    this.sampleTime = 0;
    this.sampleFrames = 0;
    if (fps < A.lowFps) {
      this.ratioCap = next;
      this.apply();
      // 바꾼 직후는 텍스처를 다시 만드느라 느리니 잠깐 쉬었다가 다시 잰다
      this.elapsed = A.warmupSeconds - 2;
    }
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
