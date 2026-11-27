import type { Letter, NewLetterRequest } from '../../../shared/letter';
import { request } from '../core/http';

/** 내 편지함 (열리기 전 편지는 content가 null) */
export async function fetchLetters(playerId: string): Promise<Letter[]> {
  const data = await request<{ letters: Letter[] }>(`/api/letters?playerId=${encodeURIComponent(playerId)}`);
  return data.letters;
}

export async function postLetter(req: NewLetterRequest): Promise<Letter> {
  const data = await request<{ letter: Letter }>('/api/letters', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(req),
  });
  return data.letter;
}
