// Pure display rules for the student exam UI (unit-tested). The server remains the authority.
export const clockSkew = (serverNowIso: string, clientNowMs = Date.now()) => new Date(serverNowIso).getTime() - clientNowMs;
/** Seconds left on the SERVER's clock; never negative. */
export const secondsLeft = (expiresIso: string, skewMs: number, clientNowMs = Date.now()) =>
  Math.max(0, Math.floor((new Date(expiresIso).getTime() - (clientNowMs + skewMs)) / 1000));
export const fmtClock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
export const bandLabel: Record<string, string> = { weak: 'Needs work', average: 'Getting there', strong: 'Strong', insufficient_data: 'Not enough data yet' };
export const bandTone: Record<string, string> = { weak: 'red', average: 'amber', strong: 'green', insufficient_data: 'grey' };
/** Improvement is only stated for comparable tests (the server returns comparable=true only with 2+ attempts). */
export function improvementText(r: { comparable: boolean; delta: number | null; attempts: number }): string {
  if (!r.comparable || r.delta === null) return `Only ${r.attempts} attempt so far: take it again to see how you are improving.`;
  if (r.delta > 0) return `Up ${r.delta} percentage points since your first attempt.`;
  if (r.delta < 0) return `Down ${Math.abs(r.delta)} percentage points since your first attempt. Revise the weak topics and try again.`;
  return 'Same score as your first attempt.';
}
