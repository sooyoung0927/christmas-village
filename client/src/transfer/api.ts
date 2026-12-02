import type { IssueTransferRequest, IssueTransferResponse, TransferData } from '../../../shared/transfer';
import { request } from '../core/http';

/** 원래 기기: 옮기기 코드 받기 (10분, 한 번만) */
export function issueTransfer(req: IssueTransferRequest): Promise<IssueTransferResponse> {
  return request<IssueTransferResponse>('/api/transfer', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(req),
  });
}

/** 새 기기: 코드를 넣고 캐릭터 받기 */
export function redeemTransfer(code: string): Promise<TransferData> {
  return request<TransferData>('/api/transfer/redeem', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code }),
  });
}
