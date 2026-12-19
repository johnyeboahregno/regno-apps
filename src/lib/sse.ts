// Server-Sent Events plumbing: one named event, JSON data.

/** One SSE message. JSON never contains a raw newline, so the data stays on a single line. */
export const sseMessage = (event: string, data: unknown): string => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

/** An SSE comment line, sent now and then so proxies do not close an idle stream. */
export const SSE_PING = ': ping\n\n';

/**
 * A stream that calls `produce` now and then every `every` ms and sends each result as `event`. It stops when the client
 * goes away (`signal`) or the stream is cancelled, so no timer outlives its reader.
 */
export function sseStream<T>(event: string, produce: () => Promise<T>, every: number, signal: AbortSignal): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  return new ReadableStream({
    start(controller) {
      const stop = () => {
        closed = true;
        clearTimeout(timer);
        try { controller.close(); } catch { /* already closed */ }
      };
      signal.addEventListener('abort', stop, { once: true });
      const tick = async () => {
        if (closed) return;
        try { controller.enqueue(enc.encode(sseMessage(event, await produce()))); }
        catch { if (!closed) controller.enqueue(enc.encode(SSE_PING)); }
        if (!closed) timer = setTimeout(tick, every);
      };
      void tick();
    },
    cancel() {
      closed = true;
      clearTimeout(timer);
    }
  });
}

/**
 * A stream that sends `current()` as `event` at once, then again every time `subscribe` reports a change, with a ping when
 * nothing has been sent for `pingEvery` ms. It unsubscribes when the client goes away (`signal`) or the stream is cancelled.
 */
export function ssePush<T>(
  event: string,
  current: () => T,
  subscribe: (listener: (value: T) => void) => () => void,
  signal: AbortSignal,
  pingEvery: number
): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let leave: (() => void) | undefined;
  let closed = false;
  const stop = () => {
    closed = true;
    clearTimeout(timer);
    leave?.();
  };
  return new ReadableStream({
    start(controller) {
      const send = (chunk: string) => {
        if (closed) return;
        clearTimeout(timer);
        try { controller.enqueue(enc.encode(chunk)); } catch { stop(); return; }
        timer = setTimeout(() => send(SSE_PING), pingEvery);
      };
      signal.addEventListener('abort', () => {
        stop();
        try { controller.close(); } catch { /* already closed */ }
      }, { once: true });
      leave = subscribe((value) => send(sseMessage(event, value)));
      send(sseMessage(event, current()));
    },
    cancel: stop
  });
}
