// 여러 셰이더가 공유하는 전역 uniform. 객체를 공유하므로 한 번만 갱신하면 된다.
export const globalUniforms = {
  uTime: { value: 0 },
  uPixelRatio: { value: 1 },
};
