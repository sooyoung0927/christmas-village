/** 마지막 글자에 받침이 있는지 (한글이 아니면 받침 없음으로 본다) */
function hasBatchim(word: string): boolean {
  const ch = [...word.trim()].pop() ?? '';
  const code = ch.codePointAt(0) ?? 0;
  if (code < 0xac00 || code > 0xd7a3) return false;
  return (code - 0xac00) % 28 !== 0;
}

/** "왕관이" / "귀마개가" 처럼 이/가를 골라 붙인다 */
export function iGa(word: string): string {
  return `${word}${hasBatchim(word) ? '이' : '가'}`;
}
