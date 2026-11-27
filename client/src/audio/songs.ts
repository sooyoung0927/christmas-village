// 저작권이 끝난(퍼블릭 도메인) 캐롤 4곡. 멜로디 + 베이스(화음 밑음).
// 표기: "음이름옥타브:박자" (박자 생략 = 1박), R = 쉼표, | 는 읽기 편하게 넣은 마디 구분(무시).

export interface Song {
  title: string;
  /** 분당 4분음표 수 */
  bpm: number;
  /** 짧은 곡은 이 횟수만큼 이어서 반복 */
  repeat?: number;
  melody: string;
  bass: string;
}

export const SONGS: Song[] = [
  {
    title: '고요한 밤 거룩한 밤',
    bpm: 76,
    melody: `G4:1.5 A4:.5 G4 E4:3 | G4:1.5 A4:.5 G4 E4:3 | D5:2 D5 B4:3 | C5:2 C5 G4:3 |
      A4:2 A4 C5:1.5 B4:.5 A4 | G4:1.5 A4:.5 G4 E4:3 | A4:2 A4 C5:1.5 B4:.5 A4 | G4:1.5 A4:.5 G4 E4:3 |
      D5:2 D5 F5:1.5 D5:.5 B4 | C5:3 E5:3 | C5 G4 E4 G4:1.5 F4:.5 D4 | C4:6`,
    bass: `C3:3 C3:3 | C3:3 C3:3 | G2:3 G2:3 | C3:3 C3:3 | F2:3 F2:3 | C3:3 C3:3 | F2:3 F2:3 | C3:3 C3:3 |
      G2:3 G2:3 | C3:3 C3:3 | C3:3 G2:3 | C3:6`,
  },
  {
    title: '징글벨',
    bpm: 150,
    melody: `E4 E4 E4:2 | E4 E4 E4:2 | E4 G4 C4:1.5 D4:.5 | E4:4 | F4 F4 F4:1.5 F4:.5 | F4 E4 E4 E4:.5 E4:.5 |
      E4 D4 D4 E4 | D4:2 G4:2 | E4 E4 E4:2 | E4 E4 E4:2 | E4 G4 C4:1.5 D4:.5 | E4:4 |
      F4 F4 F4:1.5 F4:.5 | F4 E4 E4 E4:.5 E4:.5 | G4 G4 F4 D4 | C4:4`,
    bass: `C3:4 | C3:4 | C3:4 | C3:4 | F2:4 | C3:4 | D3:4 | G2:4 | C3:4 | C3:4 | C3:4 | C3:4 | F2:4 | C3:4 | G2:4 | C3:4`,
  },
  {
    title: 'We Wish You a Merry Christmas',
    bpm: 132,
    repeat: 2,
    melody: `G4 | C5 C5:.5 D5:.5 C5:.5 B4:.5 | A4 A4 A4 | D5 D5:.5 E5:.5 D5:.5 C5:.5 | B4 G4 G4 |
      E5 E5:.5 F5:.5 E5:.5 D5:.5 | C5 A4 G4:.5 G4:.5 | A4 D5 B4 | C5:2`,
    bass: `R | C3:3 | F2:3 | D3:3 | G2:3 | E3:3 | A2:3 | F2 G2:2 | C3:2`,
  },
  {
    title: '오 크리스마스 트리 (O Tannenbaum)',
    bpm: 92,
    repeat: 2,
    melody: `D4 | G4:.75 G4:.25 G4:1.5 A4:.5 | B4:.75 B4:.25 B4:1.5 B4:.5 | A4:.5 B4:.5 C5 F#4 | A4 G4 D4 |
      G4:.75 G4:.25 G4:1.5 A4:.5 | B4:.75 B4:.25 B4:1.5 B4:.5 | A4:.5 B4:.5 C5 F#4 | A4 G4:2`,
    bass: `R | G2:3 | G2:3 | D3:3 | D3 G2:2 | G2:3 | G2:3 | D3:3 | D3 G2:2`,
  },
];

export interface NoteEvent {
  /** 시작 박 */
  beat: number;
  /** 길이 (박) */
  beats: number;
  midi: number;
}

const NOTE_INDEX: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "F#4" → MIDI 번호 */
export function noteToMidi(name: string): number {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`음 이름 오류: ${name}`);
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return 12 * (Number(m[3]) + 1) + NOTE_INDEX[m[1]] + acc;
}

/** 악보 문자열 → 음표 목록 + 전체 길이(박) */
export function parseTrack(src: string): { notes: NoteEvent[]; length: number } {
  const notes: NoteEvent[] = [];
  let beat = 0;
  for (const tok of src.split(/[\s|]+/).filter(Boolean)) {
    const [name, len] = tok.split(':');
    const beats = len ? Number(len) : 1;
    if (name !== 'R') notes.push({ beat, beats, midi: noteToMidi(name) });
    beat += beats;
  }
  return { notes, length: beat };
}
