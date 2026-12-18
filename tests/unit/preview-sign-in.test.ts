// The preview sign-in (#26): only a request carrying the gate's key gets the owner's session; the key never reaches the app.
import { describe, it, expect } from 'vitest';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { previewSignInHandler, GATE_HEADER, PREVIEW_COOKIE } from '../../scripts/preview-sign-in.ts';
import { makeSession, readSession, sessionKey } from '../../src/lib/server/auth.ts';

const KEY = 'gate-key-0123456789abcdef0123456789';
const secret = sessionKey('preview-test-session-secret-0123456789');
const handler = previewSignInHandler({ key: KEY, cookieName: '__Host-regno_apps', session: () => makeSession(secret, { sub: 'preview-owner', email: 'owner@preview.invalid' }, 3600) });

function run(headers: Record<string, string>) {
  const req = { headers: { ...headers } } as unknown as IncomingMessage;
  let called = false;
  handler(req, {} as ServerResponse, () => { called = true; });
  expect(called).toBe(true);
  return req;
}
const session = (cookie: string | undefined) => readSession(secret, /__Host-regno_apps=([^;]+)/.exec(cookie ?? '')?.[1]);

describe('preview sign-in', () => {
  it('signs in a request with the right key, keeps other cookies, replaces an old session and hides the key', () => {
    const req = run({ [GATE_HEADER]: KEY, cookie: 'theme=dark; __Host-regno_apps=old' });
    expect(session(req.headers.cookie)?.email).toBe('owner@preview.invalid');
    expect(req.headers.cookie).toMatch(/^theme=dark; __Host-regno_apps=/);
    expect(req.headers.cookie).not.toContain('=old');
    expect(req.headers[GATE_HEADER]).toBeUndefined();
  });

  it('uses the app\'s own session cookie name over https', async () => {
    delete process.env.COOKIE_INSECURE;
    const { SESSION_COOKIE } = await import('../../src/lib/server/config.ts');
    expect(PREVIEW_COOKIE).toBe(SESSION_COOKIE);
  });

  it('changes nothing for a wrong, short or missing key', () => {
    const cases: Record<string, string>[] = [{ [GATE_HEADER]: 'wrong-key-0123456789abcdef012345678' }, { [GATE_HEADER]: 'gate' }, {}];
    for (const headers of cases) {
      const req = run({ ...headers, cookie: 'theme=dark' });
      expect(req.headers.cookie).toBe('theme=dark');
      expect(req.headers[GATE_HEADER]).toBeUndefined();
    }
  });
});
