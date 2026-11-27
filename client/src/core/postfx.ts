import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { VignetteShader } from 'three/examples/jsm/shaders/VignetteShader.js';
import { POSTFX } from '../constants';

/**
 * 화면 후처리: 불빛 번짐(bloom) → 가장자리 어둡게(vignette) → 톤매핑·색공간(OutputPass).
 * 발광(emissive)이 threshold보다 밝은 것만 번지므로, 빛나야 할 것은 발광 세기를 1보다 크게 준다.
 * 화질 'low'에서는 번짐을 끄고 렌더러로 바로 그린다 (톤매핑은 렌더러 설정이라 그대로 적용).
 */
export class PostFx {
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly renderPass: RenderPass;
  private enabled = true;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    camera: THREE.Camera,
  ) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = POSTFX.exposure;

    this.composer = new EffectComposer(renderer);
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);
    const size = renderer.getSize(new THREE.Vector2());
    // 번짐은 절반 해상도로 계산해도 티가 안 나고 훨씬 가볍다
    this.bloom = new UnrealBloomPass(size.clone().multiplyScalar(0.5), POSTFX.bloomStrength, POSTFX.bloomRadius, POSTFX.bloomThreshold);
    this.composer.addPass(this.bloom);
    const vignette = new ShaderPass(VignetteShader);
    vignette.uniforms.offset.value = POSTFX.vignetteOffset;
    vignette.uniforms.darkness.value = POSTFX.vignetteDarkness;
    this.composer.addPass(vignette);
    this.composer.addPass(new OutputPass());
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
  }

  setCamera(camera: THREE.Camera): void {
    this.renderPass.camera = camera;
  }

  /** 렌더러 크기·픽셀 비율이 바뀐 뒤 호출 */
  resize(): void {
    const size = this.renderer.getSize(new THREE.Vector2());
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(size.x, size.y);
  }

  render(camera: THREE.Camera): void {
    if (!this.enabled) {
      this.renderer.render(this.scene, camera);
      return;
    }
    this.renderPass.camera = camera;
    this.composer.render();
  }
}
