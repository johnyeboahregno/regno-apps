import { progress } from '#lib/server/progress-store.ts';
import { ssePush } from '#lib/sse.ts';

// Server-Sent Events (ANC-5): the whole progress snapshot now and on every change, a ping every 15 s. Behind sign-in.
export const GET = ({ request }) =>
  new Response(ssePush('progress', progress.get, progress.subscribe, request.signal, 15_000), {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store',
      'x-accel-buffering': 'no'
    }
  });
