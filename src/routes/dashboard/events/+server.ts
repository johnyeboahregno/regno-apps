import { getStatuses } from '#lib/server/probe.ts';
import { sseStream } from '#lib/sse.ts';

// Server-Sent Events: the health of every app, now and every 20 seconds. Behind the same Traefik sign-in as the pages.
export const GET = ({ request }) =>
  new Response(sseStream('status', getStatuses, 20_000, request.signal), {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store',
      'x-accel-buffering': 'no'
    }
  });
