import { PROGRESS_TOKEN } from '#lib/server/config.ts';
import { progress } from '#lib/server/progress-store.ts';
import { bearerMatches } from '#lib/server/progress-token.ts';

// Push progress to /anchor (ANC-6, ADR 0006). For a machine, not a person, so it is outside the session check (auth.ts PUBLIC_PATHS)
// and checks its own bearer token. Body: { "updates": [{ "id": "4.5", "state": "done" }], "note": "Recorder writes to Mongo" }.
const BODY_MAX = 64 * 1024;

const json = (status: number, body: unknown, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra } });

export async function POST({ request }) {
  if (!PROGRESS_TOKEN) return json(404, { error: 'Not found.' });
  if (!bearerMatches(request.headers.get('authorization'), PROGRESS_TOKEN)) {
    return json(401, { error: 'A valid bearer token is required.' }, { 'www-authenticate': 'Bearer' });
  }
  if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
    return json(415, { error: 'Send application/json.' });
  }
  const text = await request.text();
  if (text.length > BODY_MAX) return json(413, { error: 'Too large.' });
  let body: unknown;
  try { body = JSON.parse(text); } catch { return json(400, { error: 'Not valid JSON.' }); }
  const result = progress.apply(body);
  return result.ok ? json(200, { rev: result.snapshot.rev }) : json(400, { error: result.error });
}
