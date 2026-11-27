import * as THREE from 'three';

/** 이 브라우저에서 3D(WebGL)를 쓸 수 있는지 */
export function isWebGLAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** 3D를 못 쓰는 기기에 띄우는 안내 */
export function showUnsupported(container: HTMLElement): void {
  container.innerHTML = '';
  const box = document.createElement('div');
  box.className = 'card unsupported';
  box.innerHTML = '<h2>☃️ 크리스마스 마을</h2><p>이 브라우저에서는 3D 화면을 볼 수 없어요.<br />최신 크롬·사파리·엣지로 다시 열어 주세요.</p>';
  container.append(box);
}

export function createRenderer(container: HTMLElement): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.appendChild(renderer.domElement);
  return renderer;
}
