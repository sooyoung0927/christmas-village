/**
 * 캔버스 가운데에 글자를 "실제로 그려진 폭" 기준으로 맞춰 넣는다.
 * 아이폰 Safari는 measureText가 이모지·대체 글꼴 글자를 실제보다 좁게 재서, 가운데 맞춤이 오른쪽으로 밀리고
 * 끝 글자가 잘렸다 (fillText의 maxWidth도 같은 잘못된 폭을 쓴다). 그래서 넉넉한 임시 캔버스에 왼쪽부터 그린 뒤
 * 픽셀을 훑어 글자가 찍힌 범위를 찾고, 그 범위를 maxWidth 안에 줄여 가운데에 옮겨 그린다.
 */
export function drawTextCentered(
  g: CanvasRenderingContext2D,
  text: string,
  font: string,
  color: string,
  cx: number,
  cy: number,
  maxWidth: number,
  lineHeight: number,
): void {
  const pad = Math.ceil(lineHeight * 0.5);
  const tmp = document.createElement('canvas');
  // 잘못 재더라도 넉넉하게: 잰 폭의 2배 + 글자 높이 여러 개
  g.font = font;
  tmp.width = Math.ceil(g.measureText(text).width * 2 + lineHeight * 6);
  tmp.height = Math.ceil(lineHeight + pad * 2);
  const tg = tmp.getContext('2d', { willReadFrequently: true })!;
  tg.font = font;
  tg.fillStyle = color;
  tg.textAlign = 'left';
  tg.textBaseline = 'middle';
  tg.fillText(text, pad, tmp.height / 2);

  // 글자가 찍힌 가로 범위 찾기
  const { data, width, height } = tg.getImageData(0, 0, tmp.width, tmp.height);
  let minX = width;
  let maxX = -1;
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        maxX = x;
        break;
      }
    }
  }
  if (maxX < minX) return;
  const w = maxX - minX + 1;
  const scale = Math.min(1, maxWidth / w);
  const dw = w * scale;
  const dh = tmp.height * scale;
  g.drawImage(tmp, minX, 0, w, tmp.height, cx - dw / 2, cy - dh / 2, dw, dh);
}
