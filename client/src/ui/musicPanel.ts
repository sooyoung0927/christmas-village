import './music.css';
import type { MusicPlayer } from '../audio/music';
import { INSTRUMENTS } from '../audio/synth';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** 🎵 버튼 아래 작은 설정 카드: 켜기/끄기, 지금 곡 + 다음 곡, 악기, 볼륨 */
export function attachMusicPanel(button: HTMLElement, music: MusicPlayer): void {
  const panel = el('div', 'card music-panel hidden');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', '배경음악 설정');

  const head = el('div', 'music-head');
  head.append(el('span', 'music-title', '🎵 배경음악'));
  const toggle = el('button', 'music-toggle');
  toggle.type = 'button';
  head.append(toggle);

  const now = el('div', 'music-now');
  const title = el('span', 'music-song');
  const next = el('button', 'music-next', '다음 곡 ⏭');
  next.type = 'button';
  now.append(title, next);

  const instruments = el('div', 'ob-options music-instruments');
  instruments.style.setProperty('--cols', String(INSTRUMENTS.length));
  const instButtons = INSTRUMENTS.map((inst) => {
    const b = el('button', 'ob-option');
    b.type = 'button';
    b.append(el('span', 'ob-option-icon', inst.icon), el('span', 'ob-option-text', inst.label));
    b.addEventListener('click', () => music.setInstrument(inst.id));
    instruments.append(b);
    return b;
  });

  const volRow = el('label', 'music-volume');
  volRow.append(el('span', undefined, '🔈'));
  const vol = el('input');
  vol.type = 'range';
  vol.min = '0';
  vol.max = '100';
  vol.value = String(Math.round(music.settings.volume * 100));
  vol.setAttribute('aria-label', '볼륨');
  vol.addEventListener('input', () => music.setVolume(Number(vol.value) / 100));
  volRow.append(vol, el('span', undefined, '🔊'));

  panel.append(head, now, instruments, volRow);
  document.body.append(panel);

  const refresh = () => {
    const on = music.settings.enabled;
    toggle.textContent = on ? '켜짐' : '꺼짐';
    toggle.classList.toggle('on', on);
    toggle.setAttribute('aria-pressed', String(on));
    title.textContent = `♪ ${music.currentTitle}`;
    instButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(INSTRUMENTS[i].id === music.settings.instrument)));
    button.textContent = on ? '🎵' : '🔇';
  };
  music.onChange(refresh);
  refresh();

  toggle.addEventListener('click', () => music.setEnabled(!music.settings.enabled));
  next.addEventListener('click', () => music.next());

  const close = () => panel.classList.add('hidden');
  button.addEventListener('click', (e) => {
    e.stopPropagation();
    panel.classList.toggle('hidden');
  });
  // 바깥을 누르면 닫힌다
  window.addEventListener('pointerdown', (e) => {
    if (!panel.classList.contains('hidden') && !panel.contains(e.target as Node) && e.target !== button) close();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
}
