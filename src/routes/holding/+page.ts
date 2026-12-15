// "Back in a moment": shown by Traefik while the app restarts (deploy/k8s/app.yaml). Built into build/prerendered/holding.html
// and served by a separate tiny server, so it has no JavaScript and needs nothing from /_app/. The page reloads itself.
export const prerender = true;
export const csr = false;
