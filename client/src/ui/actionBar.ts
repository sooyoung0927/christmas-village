/** 화면 아래 가운데 행동 버튼 줄. 여러 버튼이 동시에 뜨면 나란히 놓인다. */
let bar: HTMLDivElement | null = null;

export function actionBar(): HTMLDivElement {
  if (!bar) {
    bar = document.createElement('div');
    bar.className = 'action-bar';
    document.body.append(bar);
  }
  return bar;
}

/** 행동 버튼 하나 만들기 (처음엔 숨김) */
export function createActionButton(label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'action-btn hidden';
  b.textContent = label;
  b.addEventListener('click', onClick);
  actionBar().append(b);
  return b;
}
