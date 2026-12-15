import { endSessionUrl } from '#lib/server/auth.ts';
import { ORIGIN, oidcConfig } from '#lib/server/config.ts';

// After Sign out, or when a sign-in did not work. `reason` comes from the callback; anything unknown is treated as signed out.
const REASONS = ['denied', 'expired', 'failed'] as const;
export const load = ({ url, locals }) => {
  const raw = url.searchParams.get('reason');
  const reason = (REASONS as readonly string[]).includes(raw ?? '') ? (raw as (typeof REASONS)[number]) : null;
  return { reason, user: locals.user, switchAccount: oidcConfig ? endSessionUrl(oidcConfig.issuer, oidcConfig.clientId, ORIGIN) : null };
};
