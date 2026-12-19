// The /anchor push token (ADR 0006): PROGRESS_TOKEN from the Secret regno-apps-progress. Shorter than 32 characters or unset means
// pushing is off and the endpoint answers 404, so a missing Secret can never leave an easy-to-guess token in place.
import { createHash, timingSafeEqual } from 'node:crypto';

export const TOKEN_MIN = 32;

export const progressToken = (value: string | undefined): string | null => (value && value.length >= TOKEN_MIN ? value : null);

const digest = (s: string) => createHash('sha256').update(s).digest();

/** `Authorization: Bearer <token>`, compared in constant time. */
export function bearerMatches(header: string | null, token: string): boolean {
  const m = /^Bearer (.+)$/i.exec(header ?? '');
  return m !== null && timingSafeEqual(digest(m[1]), digest(token));
}
