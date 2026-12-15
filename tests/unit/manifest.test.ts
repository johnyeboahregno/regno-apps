// deploy/k8s/app.yaml has not been applied to a cluster from here, so these tests pin down what makes it safe: the gate is on
// the app's ingress, the one ungated path is the exchange, and the pods are locked down. (regno-apps #2, ADR 0002)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAllDocuments } from 'yaml';

type Doc = { kind: string; metadata: { name: string; namespace?: string; annotations?: Record<string, string> }; spec: any };
const docs = parseAllDocuments(readFileSync('deploy/k8s/app.yaml', 'utf8')).map((d) => {
  expect(d.errors).toEqual([]);
  return d.toJS() as Doc;
});
const of = (kind: string) => docs.filter((d) => d.kind === kind);
const named = (kind: string, name: string) => of(kind).find((d) => d.metadata.name === name)!;
const middlewares = (ingress: Doc) => (ingress.metadata.annotations?.['traefik.ingress.kubernetes.io/router.middlewares'] ?? '').split(',').filter(Boolean);

describe('deploy/k8s/app.yaml', () => {
  it('puts everything in the regno-apps namespace', () => {
    expect(of('Namespace').map((n) => n.metadata.name)).toEqual(['regno-apps']);
    for (const d of docs.filter((d) => d.kind !== 'Namespace')) expect(d.metadata.namespace, `${d.kind}/${d.metadata.name}`).toBe('regno-apps');
  });

  it('serves apps.regno.ai and only that host', () => {
    for (const ingress of of('Ingress')) {
      expect(ingress.spec.rules.map((r: any) => r.host)).toEqual(['apps.regno.ai']);
    }
  });

  it('gates the whole site: the headers are set first, then the Mothership is asked', () => {
    const main = of('Ingress').find((i) => i.spec.rules[0].http.paths[0].path === '/')!;
    const chain = middlewares(main);
    expect(chain.indexOf('regno-apps-gate-headers@kubernetescrd')).toBeGreaterThanOrEqual(0);
    expect(chain.indexOf('regno-apps-gate-headers@kubernetescrd')).toBeLessThan(chain.indexOf('regno-apps-gate@kubernetescrd'));
    expect(chain).toContain('regno-apps-gate@kubernetescrd');
  });

  it('leaves ungated only the sign-in exchange and the installable-app files, by exact path, all going to the app', () => {
    const ungated = of('Ingress').filter((i) => !middlewares(i).includes('regno-apps-gate@kubernetescrd'));
    const paths = ungated.flatMap((i) => i.spec.rules[0].http.paths.map((p: any) => [p.path, p.pathType, p.backend.service.name]));
    expect(paths.sort()).toEqual([
      ['/_regno/gate/exchange', 'Exact', 'regno-apps'],
      ['/icons/apple-touch-icon.png', 'Exact', 'regno-apps'],
      ['/icons/icon-192.png', 'Exact', 'regno-apps'],
      ['/icons/icon-512.png', 'Exact', 'regno-apps'],
      ['/icons/maskable-512.png', 'Exact', 'regno-apps'],
      ['/manifest.webmanifest', 'Exact', 'regno-apps']
    ]);
  });

  it('asks the Mothership\'s gate over https and passes on only the signed-in email', () => {
    const gate = named('Middleware', 'gate').spec.forwardAuth;
    expect(gate.address).toBe('https://mothership.regno.ai/api/auth/gate');
    expect(gate.authResponseHeaders).toEqual(['X-Regno-User']);
    // The gate reads the cookie, what the browser accepts, and the two names; nothing else is sent to the Mothership.
    expect(gate.authRequestHeaders).toEqual(['Accept', 'Cookie', 'Sec-Fetch-Mode', 'X-Regno-App', 'X-Regno-Web-Host']);
  });

  it('names the app and host itself, and clears any X-Regno-User a visitor sends', () => {
    const headers = named('Middleware', 'gate-headers').spec.headers.customRequestHeaders;
    expect(headers).toEqual({ 'X-Regno-App': 'apps', 'X-Regno-Web-Host': 'apps.regno.ai', 'X-Regno-User': '' });
  });

  it('runs the app and the holding page as an unprivileged user with a read-only filesystem and no capabilities', () => {
    for (const deployment of of('Deployment')) {
      expect(deployment.spec.template.spec.securityContext.runAsNonRoot).toBe(true);
      expect(deployment.spec.template.spec.automountServiceAccountToken).toBe(false);
      for (const c of [...(deployment.spec.template.spec.initContainers ?? []), ...deployment.spec.template.spec.containers]) {
        expect(c.securityContext, c.name).toMatchObject({ allowPrivilegeEscalation: false, readOnlyRootFilesystem: true, capabilities: { drop: ['ALL'] } });
        expect(c.resources?.limits, c.name).toBeTruthy();
      }
    }
  });

  it('gives the app the gate settings it needs and the probes it can pass without the gate', () => {
    const app = named('Deployment', 'regno-apps').spec.template.spec.containers[0];
    const env = Object.fromEntries(app.env.map((e: any) => [e.name, e.value]));
    expect(env).toMatchObject({ MOTHERSHIP_URL: 'https://mothership.regno.ai', APP_HOST: 'apps.regno.ai', APP_SLUG: 'apps', ORIGIN: 'https://apps.regno.ai' });
    expect(app.readinessProbe.httpGet.path).toBe('/healthz');
    expect(app.livenessProbe.httpGet.path).toBe('/healthz');
  });

  it('puts the security headers on every response of both ingresses, outermost', () => {
    const headers = named('Middleware', 'security-headers').spec.headers.customResponseHeaders;
    expect(headers).toMatchObject({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY' });
    expect(headers['Strict-Transport-Security']).toContain('max-age=');
    for (const ingress of of('Ingress')) expect(middlewares(ingress)[0]).toBe('regno-apps-security-headers@kubernetescrd');
  });

  it('shows the holding page instead of a bare error while the app restarts, on both ingresses', () => {
    const holding = named('Middleware', 'holding-page').spec.errors;
    expect(holding.status).toEqual(['502-504']);
    for (const ingress of of('Ingress')) expect(middlewares(ingress)).toContain('regno-apps-holding-page@kubernetescrd');
  });
});
