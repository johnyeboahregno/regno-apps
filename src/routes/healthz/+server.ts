// Kubernetes probes and the holding page ask here. The probes go straight to the pod, so this needs no sign-in.
export const GET = () => new Response('ok', { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
