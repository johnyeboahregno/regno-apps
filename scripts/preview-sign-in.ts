// Development only (#26): signs the owner in to `npm run dev:preview` behind preview.regno.ai. That host is behind the same
// sign-in as code.regno.ai (the Mothership gate), and Caddy adds X-Regno-Preview-Key to every request that passed it. A request
// with the right key gets an app session added to its cookies, so the owner never sees the app's own sign-in in a preview
// (auth.regno.ai does not know preview.regno.ai). A wrong or missing key changes nothing. The header is removed before the app
// sees the request. This Vite plugin is added by scripts/dev-preview.ts and nowhere else: src/, vite.config.ts and the
// production build never contain it. Same approach as regno-chats (scripts/dev-sign-in.ts there).
import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

export const GATE_HEADER = 'x-regno-preview-key';
/** The app's session cookie over https (SESSION_COOKIE in src/lib/server/config.ts, which Node cannot load outside Vite). */
export const PREVIEW_COOKIE = '__Host-regno_apps';

const same = (given: string, want: string) => {
  const a = Buffer.from(given), b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
};

export interface PreviewSignInOptions {
  /** The preview key (/etc/regno/preview.env), the same one Caddy sends. */
  key: string;
  /** The app's session cookie name (SESSION_COOKIE in src/lib/server/config.ts). */
  cookieName: string;
  /** A fresh, signed app session for the owner. */
  session: () => string;
}

/** The request handler on its own, so tests can call it without a Vite server. */
export function previewSignInHandler(options: PreviewSignInOptions) {
  return (req: IncomingMessage, _res: ServerResponse, next: () => void) => {
    const given = req.headers[GATE_HEADER];
    delete req.headers[GATE_HEADER];
    if (typeof given === 'string' && options.key && same(given, options.key)) {
      const others = (req.headers.cookie ?? '').split(';').map((part) => part.trim())
        .filter((part) => part && !part.startsWith(`${options.cookieName}=`));
      req.headers.cookie = [...others, `${options.cookieName}=${options.session()}`].join('; ');
    }
    next();
  };
}

export function previewSignIn(options: PreviewSignInOptions): Plugin {
  return {
    name: 'regno-apps-preview-sign-in',
    apply: 'serve',
    // Registered directly, so it runs before SvelteKit's own handler (which would ask for a sign-in first).
    configureServer(server) {
      server.middlewares.use(previewSignInHandler(options));
    }
  };
}
