import * as THREE from 'three';

export interface MatOptions {
  flat?: boolean;
  emissive?: number;
  emissiveIntensity?: number;
  roughness?: number;
  metalness?: number;
}

const cache = new Map<string, THREE.MeshStandardMaterial>();

/** 같은 색/옵션이면 머티리얼을 재사용한다. (애니메이션용 개별 머티리얼은 직접 new 할 것) */
export function stdMat(color: number, o: MatOptions = {}): THREE.MeshStandardMaterial {
  const key = [color, o.flat ? 1 : 0, o.emissive ?? 0, o.emissiveIntensity ?? 1, o.roughness ?? 0.85, o.metalness ?? 0].join('|');
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      flatShading: !!o.flat,
      emissive: o.emissive ?? 0x000000,
      emissiveIntensity: o.emissiveIntensity ?? 1,
      roughness: o.roughness ?? 0.85,
      metalness: o.metalness ?? 0,
    });
    cache.set(key, m);
  }
  return m;
}

export interface PlaceOptions {
  scale?: [number, number, number];
  rotation?: [number, number, number];
  cast?: boolean;
  receive?: boolean;
}

/** 메시를 만들어 parent에 붙이고 반환한다. */
export function addMesh(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material | THREE.Material[],
  position: [number, number, number] = [0, 0, 0],
  o: PlaceOptions = {},
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  if (o.scale) mesh.scale.set(...o.scale);
  if (o.rotation) mesh.rotation.set(...o.rotation);
  mesh.castShadow = o.cast ?? true;
  mesh.receiveShadow = o.receive ?? false;
  parent.add(mesh);
  return mesh;
}

/** 지오메트리 전체를 한 색으로 칠하는 vertex color 속성을 추가한다 (병합용). */
export function paintGeometry(geo: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

/** root 아래 메시를 "카메라를 가리는 물체" 레이어에도 올린다 (화면 렌더 레이어 0은 그대로) */
export function markOccluders(root: THREE.Object3D, layer: number): void {
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.layers.enable(layer);
  });
}
