import type { FinishSessionRequest, FinishSessionResponse, Rankings, StartSessionRequest, StartSessionResponse } from '../../../shared/snowball';
import { request } from '../core/http';

const JSON_HEADERS = { 'content-type': 'application/json' };

export async function fetchRankings(playerId: string): Promise<Rankings> {
  const data = await request<{ rankings: Rankings }>(`/api/snowball/rankings?playerId=${encodeURIComponent(playerId)}`);
  return data.rankings;
}

export async function startSession(req: StartSessionRequest): Promise<string> {
  const data = await request<StartSessionResponse>('/api/snowball/sessions', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(req) });
  return data.sessionId;
}

export function finishSession(sessionId: string, req: FinishSessionRequest): Promise<FinishSessionResponse> {
  return request<FinishSessionResponse>(`/api/snowball/sessions/${encodeURIComponent(sessionId)}/finish`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(req),
  });
}
