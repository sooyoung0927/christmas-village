import { t } from '../i18n';
import './music.css';
import type { MusicPlayer } from '../audio/music';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** 음악 플레이어 아이콘 (글자색을 따라가는 단색 SVG) */
const ICONS = {
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="2.6" height="14" rx="1"/><path d="M19 5.6v12.8a.8.8 0 0 1-1.24.67L8.6 12.67a.8.8 0 0 1 0-1.34l9.16-6.4A.8.8 0 0 1 19 5.6z"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="16.4" y="5" width="2.6" height="14" rx="1"/><path d="M5 5.6v12.8a.8.8 0 0 0 1.24.67l9.16-6.4a.8.8 0 0 0 0-1.34L6.24 4.93A.8.8 0 0 0 5 5.6z"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6a.9.9 0 0 0 1.38.76l10.4-6.8a.9.9 0 0 0 0-1.52L9.38 4.44A.9.9 0 0 0 8 5.2z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="3.6" height="14" rx="1.2"/><rect x="13.9" y="5" width="3.6" height="14" rx="1.2"/></svg>',
};

const fmt = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** 🎵 버튼 아래 작은 음악 플레이어: 곡 이름, 진행 막대(끌어서 옮기기), ⏮ ⏯ ⏭, 볼륨. 악기는 오르골 하나 */
export function attachMusicPanel(button: HTMLElement, music: MusicPlayer): void {
  const panel = el('div', 'card music-panel hidden');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', t('music.aria'));

  const head = el('div', 'music-head');
  head.append(el('span', 'music-title', t('music.title')));
  const title = el('div', 'music-song');

  // 진행 막대: 채워진 부분은 --k 로 그린다
  const seek = el('input', 'music-seek');
  seek.type = 'range';
  seek.min = '0';
  seek.max = '1000';
  seek.value = '0';
  seek.setAttribute('aria-label', t('music.seek'));
  const times = el('div', 'music-times');
  const timeNow = el('span');
  const timeAll = el('span');
  times.append(timeNow, timeAll);
  let dragging = false;
  seek.addEventListener('input', () => {
    dragging = true;
    const k = Number(seek.value) / 1000;
    seek.style.setProperty('--k', String(k));
    timeNow.textContent = fmt(k * music.duration);
  });
  seek.addEventListener('change', () => {
    dragging = false;
    music.seek(Number(seek.value) / 1000);
  });

  const controls = el('div', 'music-controls');
  const iconButton = (cls: string, label: string, svg: string) => {
    const b = el('button', cls);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.innerHTML = svg;
    controls.append(b);
    return b;
  };
  const prev = iconButton('music-skip', t('music.prev'), ICONS.prev);
  const play = iconButton('music-play', t('music.play'), ICONS.play);
  const next = iconButton('music-skip', t('music.next'), ICONS.next);

  const volRow = el('label', 'music-volume');
  volRow.append(el('span', undefined, '🔈'));
  const vol = el('input');
  vol.type = 'range';
  vol.min = '0';
  vol.max = '100';
  vol.value = String(Math.round(music.settings.volume * 100));
  vol.setAttribute('aria-label', t('music.volume'));
  vol.addEventListener('input', () => music.setVolume(Number(vol.value) / 100));
  volRow.append(vol, el('span', undefined, '🔊'));

  panel.append(head, title, seek, times, controls, volRow);
  document.body.append(panel);

  /** 진행 막대·시간만 (열려 있는 동안 매 프레임) */
  const refreshProgress = () => {
    const dur = music.duration;
    timeAll.textContent = fmt(dur);
    if (dragging) return;
    const k = dur > 0 ? music.position / dur : 0;
    seek.value = String(Math.round(k * 1000));
    seek.style.setProperty('--k', String(k));
    timeNow.textContent = fmt(music.position);
  };

  const refresh = () => {
    const on = music.settings.enabled;
    title.textContent = `♪ ${music.currentTitle}`;
    play.innerHTML = on ? ICONS.pause : ICONS.play;
    play.setAttribute('aria-label', on ? t('music.pause') : t('music.play'));
    play.setAttribute('aria-pressed', String(on));
    button.textContent = on ? '🎵' : '🔇';
    refreshProgress();
  };
  music.onChange(refresh);
  refresh();

  play.addEventListener('click', () => music.setEnabled(!music.settings.enabled));
  prev.addEventListener('click', () => music.prev());
  next.addEventListener('click', () => music.next());

  let raf = 0;
  const loop = () => {
    refreshProgress();
    raf = requestAnimationFrame(loop);
  };
  const open = () => {
    panel.classList.remove('hidden');
    refresh();
    if (!raf) raf = requestAnimationFrame(loop);
  };
  const close = () => {
    panel.classList.add('hidden');
    cancelAnimationFrame(raf);
    raf = 0;
    dragging = false;
  };
  button.addEventListener('click', (e) => {
    e.stopPropagation();
    if (panel.classList.contains('hidden')) open();
    else close();
  });
  // 바깥을 누르면 닫힌다
  window.addEventListener('pointerdown', (e) => {
    if (!panel.classList.contains('hidden') && !panel.contains(e.target as Node) && e.target !== button) close();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
}
