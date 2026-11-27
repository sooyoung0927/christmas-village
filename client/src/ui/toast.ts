import { TOAST } from '../constants';

let el: HTMLDivElement | null = null;
let timer = 0;

/** 화면 위쪽에 잠깐 뜨는 안내 */
export function showToast(message: string, duration: number = TOAST.duration): void {
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.append(el);
  }
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(timer);
  timer = window.setTimeout(() => el?.classList.remove('show'), duration);
}
